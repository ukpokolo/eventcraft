// Server-only: accept known fields with the right types, and nothing else.
import type { OwnedCollection } from "@/lib/serverData";

type Check = (value: unknown) => boolean;

const text: Check = (v) => typeof v === "string" && v.length <= 2000;
const id: Check = (v) => Number.isInteger(v) && (v as number) > 0;
const oneOf = (...options: string[]): Check => (v) => typeof v === "string" && options.includes(v);

const fields: Record<OwnedCollection, Record<string, Check>> = {
  events: {
    name: text,
    date: text,
    time: text,
    venue: text,
    description: text,
    status: oneOf("upcoming", "ongoing", "completed", "cancelled"),
    color: text,
  },
  guests: {
    firstName: text,
    lastName: text,
    email: text,
    phone: text,
    eventId: id,
    rsvp: oneOf("pending", "confirmed", "declined"),
  },
  reminders: {
    eventId: id,
    type: oneOf("email", "sms", "push"),
    triggerBefore: oneOf("15m", "1h", "3h", "24h", "48h", "1w"),
    message: text,
    status: oneOf("scheduled", "sent", "failed"),
    createdAt: text,
  },
};

// Returns the allowed fields, or null if the body or any of them is invalid.
export function pickFields(collection: OwnedCollection, body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return null;
  }

  const clean: Record<string, unknown> = {};
  for (const [name, check] of Object.entries(fields[collection])) {
    const value = (body as Record<string, unknown>)[name];
    if (value === undefined) continue;
    if (!check(value)) return null;
    clean[name] = value;
  }
  return clean;
}
