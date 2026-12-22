import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/password";
import { createUser, findUserByEmail } from "@/lib/serverData";
import { serverError, setSessionCookie, toSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const read = (name: string) => (typeof body?.[name] === "string" ? (body[name] as string).trim() : "");

  const firstName = read("firstName");
  const lastName = read("lastName");
  const email = read("email").toLowerCase();
  const role = read("role") || "Event Coordinator";
  const password = typeof body?.password === "string" ? (body.password as string) : "";

  if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ message: "Enter your name and a valid email." }, { status: 400 });
  }
  if (password.length < 6 || password.length > 200) {
    return NextResponse.json({ message: "Password must be 6 to 200 characters." }, { status: 400 });
  }
  if ([firstName, lastName, email, role].some((value) => value.length > 200)) {
    return NextResponse.json({ message: "One of those fields is too long." }, { status: 400 });
  }

  try {
    if (await findUserByEmail(email)) {
      return NextResponse.json({ message: "An account with this email already exists." }, { status: 409 });
    }

    const user = await createUser({
      firstName,
      lastName,
      email,
      role,
      password: await hashPassword(password),
      createdAt: new Date().toISOString().slice(0, 10),
    });
    const response = NextResponse.json(toSession(user), { status: 201 });
    setSessionCookie(response, user);
    return response;
  } catch (error) {
    return serverError(error);
  }
}
