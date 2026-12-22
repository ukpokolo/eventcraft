// Server-only: signed, httpOnly session cookie.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { findUserById } from "@/lib/serverData";
import type { AuthSession, User } from "@/types";

const COOKIE = "eventcraft_auth";
const MAX_AGE = 60 * 60 * 24 * 7;

// Without SESSION_SECRET (or a database key to derive one from) each server
// instance makes its own, so people are signed out when it restarts.
const secret =
  process.env.SESSION_SECRET ||
  (process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY).update("eventcraft-session").digest("hex")
    : randomBytes(32).toString("hex"));

const sign = (value: string) => createHmac("sha256", secret).update(value).digest("base64url");

// Ties a session to the password it was made with.
const fingerprint = (user: User) => sign(`password:${user.password}`).slice(0, 16);

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function toSession({ id, firstName, lastName, email, role }: User): AuthSession {
  return { id, firstName, lastName, email, role };
}

export function setSessionCookie(response: NextResponse, user: User) {
  const payload = Buffer.from(
    JSON.stringify({ id: user.id, key: fingerprint(user), exp: Math.floor(Date.now() / 1000) + MAX_AGE })
  ).toString("base64url");

  response.cookies.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.delete(COOKIE);
}

export async function getSessionUser(request: NextRequest): Promise<User | null> {
  const [payload, signature] = request.cookies.get(COOKIE)?.value.split(".") ?? [];
  if (!payload || !signature || !safeEqual(signature, sign(payload))) {
    return null;
  }

  const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { id: number; key: string; exp: number };
  if (data.exp < Date.now() / 1000) {
    return null;
  }

  const user = await findUserById(data.id);
  return user && safeEqual(data.key, fingerprint(user)) ? user : null;
}

export const unauthorized = () => NextResponse.json({ message: "Please sign in." }, { status: 401 });

export function serverError(error: unknown) {
  // Details stay in the server log: database errors can describe the schema.
  console.error(error);
  return NextResponse.json({ message: "Server error." }, { status: 500 });
}
