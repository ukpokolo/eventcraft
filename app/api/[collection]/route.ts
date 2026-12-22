import { NextRequest, NextResponse } from "next/server";
import {
  createItem,
  getItem,
  isCollectionName,
  isOwnedCollection,
  listItems,
  listTemplates,
} from "@/lib/serverData";
import { getSessionUser, serverError, unauthorized } from "@/lib/session";
import { pickFields } from "@/lib/validate";

type RouteContext = {
  params: Promise<{ collection: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { collection } = await context.params;

  if (!isCollectionName(collection)) {
    return NextResponse.json({ message: "Unknown collection." }, { status: 404 });
  }

  try {
    const user = await getSessionUser(request);
    if (!user) return unauthorized();

    if (!isOwnedCollection(collection)) {
      return NextResponse.json(await listTemplates());
    }

    const eventId = Number(request.nextUrl.searchParams.get("eventId")) || null;
    return NextResponse.json(await listItems(collection, user.id, eventId));
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { collection } = await context.params;

  if (!isCollectionName(collection)) {
    return NextResponse.json({ message: "Unknown collection." }, { status: 404 });
  }

  try {
    const user = await getSessionUser(request);
    if (!user) return unauthorized();

    if (!isOwnedCollection(collection)) {
      return NextResponse.json({ message: "This collection is read-only." }, { status: 405 });
    }

    const data = pickFields(collection, await request.json().catch(() => null));
    if (!data) {
      return NextResponse.json({ message: "Invalid data." }, { status: 400 });
    }

    // Guests and reminders can only be attached to your own events.
    if (collection !== "events" && !(await getItem("events", user.id, data.eventId as number))) {
      return NextResponse.json({ message: "Event not found." }, { status: 404 });
    }

    return NextResponse.json(await createItem(collection, user.id, data), { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
