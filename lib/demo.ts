// Demo mode: sample data that lives only in the visitor's browser.
// Nothing here calls the API, so it can't read or change real records.
import seed from "@/data/db.json";
import type { AuthSession } from "@/types";

const FLAG = "eventcraft_demo";
const DATA = "eventcraft_demo_data";

type Row = Record<string, unknown> & { id: number };
type DemoDb = Record<"events" | "guests" | "reminders" | "templates", Row[]>;

export const demoUser: AuthSession = {
  id: 0,
  firstName: "Demo",
  lastName: "Visitor",
  email: "demo@eventcraft.example",
  role: "Event Coordinator",
};

export function isDemo() {
  try {
    return localStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

export function startDemo() {
  localStorage.setItem(DATA, JSON.stringify(sampleData()));
  localStorage.setItem(FLAG, "1");
}

export function endDemo() {
  localStorage.removeItem(FLAG);
  localStorage.removeItem(DATA);
}

function daysFromNow(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function sampleData(): DemoDb {
  const { events, guests, reminders, templates } = structuredClone(seed);
  // Keep the sample events around today so the dashboard never looks stale.
  const offsets: Record<number, number> = { 1: 14, 2: 45, 3: -30 };
  events.forEach((event) => (event.date = daysFromNow(offsets[event.id] ?? 21)));
  return { events, guests, reminders, templates };
}

// Mirrors the /api/[collection] routes against the in-browser copy.
export function demoRequest<T>(path: string, init?: RequestInit): T {
  const url = new URL(path, "http://demo.local");
  const [, name, rawId] = url.pathname.split("/");
  const db: DemoDb = JSON.parse(localStorage.getItem(DATA) ?? "null") ?? sampleData();

  if (!(name in db)) {
    throw new Error("That isn't available in the demo.");
  }

  const table = name as keyof DemoDb;
  const rows = db[table];
  const method = init?.method ?? "GET";
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  const save = () => localStorage.setItem(DATA, JSON.stringify(db));

  if (!rawId) {
    if (method === "POST") {
      const id = rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
      const created = { ...body, id } as Row;
      rows.push(created);
      save();
      return created as T;
    }
    const eventId = url.searchParams.get("eventId");
    return (eventId ? rows.filter((row) => row.eventId === Number(eventId)) : rows) as T;
  }

  const index = rows.findIndex((row) => row.id === Number(rawId));
  if (index === -1) {
    throw new Error("Item not found.");
  }

  if (method === "PATCH") {
    rows[index] = { ...rows[index], ...body };
    save();
    return rows[index] as T;
  }

  if (method === "DELETE") {
    rows.splice(index, 1);
    if (table === "events") {
      db.guests = db.guests.filter((row) => row.eventId !== Number(rawId));
      db.reminders = db.reminders.filter((row) => row.eventId !== Number(rawId));
    }
    save();
    return undefined as T;
  }

  return rows[index] as T;
}
