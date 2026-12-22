import { NextRequest, NextResponse } from "next/server";
import { hashPassword, verifyPassword } from "@/lib/password";
import { findUserByEmail } from "@/lib/serverData";
import { serverError, setSessionCookie, toSession } from "@/lib/session";

// Checked when no account matches, so both failures take about as long.
const decoy = hashPassword("no-such-account");

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";

  try {
    const user = email ? await findUserByEmail(email) : null;
    const matches = await verifyPassword(password, user?.password ?? (await decoy));

    if (!user || !matches) {
      return NextResponse.json({ message: "Invalid email or password." }, { status: 401 });
    }

    const response = NextResponse.json(toSession(user));
    setSessionCookie(response, user);
    return response;
  } catch (error) {
    return serverError(error);
  }
}
