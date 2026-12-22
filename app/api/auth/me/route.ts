import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, serverError, toSession, unauthorized } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    return user ? NextResponse.json(toSession(user)) : unauthorized();
  } catch (error) {
    return serverError(error);
  }
}
