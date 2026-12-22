import seed from "@/data/db.json";
import type { CardTemplate, Event, Guest, Reminder, User } from "@/types";

export type OwnedCollection = "events" | "guests" | "reminders";
// "users" is deliberately not here: accounts are only reachable through /api/auth.
export type CollectionName = OwnedCollection | "templates";
type TableName = CollectionName | "users";

type Entity = (Event | Guest | Reminder | CardTemplate | User) & { ownerId?: number };

type Database = {
  events: Event[];
  guests: Guest[];
  reminders: Reminder[];
  templates: CardTemplate[];
  users: User[];
};

const collections = new Set<CollectionName>([
  "events",
  "guests",
  "reminders",
  "templates",
]);

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasSupabase = Boolean(supabaseUrl && supabaseKey);

const memoryDb: Database = structuredClone(seed) as Database;

export function isCollectionName(value: string): value is CollectionName {
  return collections.has(value as CollectionName);
}

export function isOwnedCollection(collection: CollectionName): collection is OwnedCollection {
  return collection !== "templates";
}

// Every record except a template belongs to one user, and only that user can
// see or change it.

export async function listTemplates() {
  if (hasSupabase) {
    return supabaseRequest<Entity[]>("templates", { select: "*", order: "id.asc" });
  }

  return memoryDb.templates;
}

export async function listItems(collection: OwnedCollection, ownerId: number, eventId: number | null) {
  if (hasSupabase) {
    const query: Record<string, string> = { select: "*", order: "id.asc", ownerId: `eq.${ownerId}` };
    if (eventId !== null && collection !== "events") query.eventId = `eq.${eventId}`;
    return supabaseRequest<Entity[]>(collection, query);
  }

  return (memoryDb[collection] as Entity[]).filter(
    (item) => item.ownerId === ownerId && (eventId === null || !("eventId" in item) || item.eventId === eventId)
  );
}

export async function getItem(collection: OwnedCollection, ownerId: number, id: number) {
  if (hasSupabase) {
    const rows = await supabaseRequest<Entity[]>(collection, { ...owned(ownerId, id), select: "*" });
    return rows[0] ?? null;
  }

  return (memoryDb[collection] as Entity[]).find((item) => item.id === id && item.ownerId === ownerId) ?? null;
}

export async function createItem(collection: OwnedCollection, ownerId: number, data: Record<string, unknown>) {
  if (hasSupabase) {
    const rows = await supabaseRequest<Entity[]>(collection, {}, {
      method: "POST",
      body: JSON.stringify({ ...data, ownerId }),
    });
    return rows[0];
  }

  return insertInMemory(collection, { ...data, ownerId });
}

export async function updateItem(
  collection: OwnedCollection,
  ownerId: number,
  id: number,
  data: Record<string, unknown>
) {
  if (hasSupabase) {
    const rows = await supabaseRequest<Entity[]>(collection, owned(ownerId, id), {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return rows[0] ?? null;
  }

  const rows = memoryDb[collection] as Entity[];
  const index = rows.findIndex((item) => item.id === id && item.ownerId === ownerId);
  if (index === -1) {
    return null;
  }

  rows[index] = { ...rows[index], ...data } as Entity;
  return rows[index];
}

export async function deleteItem(collection: OwnedCollection, ownerId: number, id: number) {
  if (hasSupabase) {
    const rows = await supabaseRequest<Entity[]>(collection, owned(ownerId, id), {
      method: "DELETE",
    });
    return rows[0] ?? null;
  }

  const rows = memoryDb[collection] as Entity[];
  const index = rows.findIndex((item) => item.id === id && item.ownerId === ownerId);
  if (index === -1) {
    return null;
  }

  const [deleted] = rows.splice(index, 1);

  if (collection === "events") {
    memoryDb.guests = memoryDb.guests.filter((guest) => guest.eventId !== id);
    memoryDb.reminders = memoryDb.reminders.filter((reminder) => reminder.eventId !== id);
  }

  return deleted;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  if (hasSupabase) {
    const rows = await supabaseRequest<User[]>("users", { select: "*", email: `eq.${email}` });
    return rows[0] ?? null;
  }

  return memoryDb.users.find((user) => user.email === email) ?? null;
}

export async function findUserById(id: number): Promise<User | null> {
  if (hasSupabase) {
    const rows = await supabaseRequest<User[]>("users", { select: "*", id: `eq.${id}` });
    return rows[0] ?? null;
  }

  return memoryDb.users.find((user) => user.id === id) ?? null;
}

export async function createUser(data: Omit<User, "id">): Promise<User> {
  if (hasSupabase) {
    const rows = await supabaseRequest<User[]>("users", {}, { method: "POST", body: JSON.stringify(data) });
    return rows[0];
  }

  return insertInMemory("users", data) as User;
}

function owned(ownerId: number, id: number) {
  return { id: `eq.${id}`, ownerId: `eq.${ownerId}` };
}

function insertInMemory(table: TableName, data: object) {
  const rows = memoryDb[table] as Entity[];
  const nextId = rows.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const created = { ...data, id: nextId } as Entity;
  rows.push(created);
  return created;
}

async function supabaseRequest<T>(
  collection: TableName,
  query: Record<string, string>,
  init?: RequestInit
) {
  const params = new URLSearchParams(query);
  const response = await fetch(`${supabaseUrl}/rest/v1/${collection}?${params}`, {
    ...init,
    headers: {
      apikey: supabaseKey!,
      Authorization: `Bearer ${supabaseKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...init?.headers,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Supabase request failed with ${response.status}`);
  }

  return response.json() as Promise<T>;
}
