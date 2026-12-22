import { NextRequest, NextResponse } from "next/server";
import {
  deleteItem,
  getItem,
  isCollectionName,
  isOwnedCollection,
  updateItem,
  type OwnedCollection,
} from "@/lib/serverData";
import { getSessionUser, serverError, unauthorized } from "@/lib/session";
import { pickFields } from "@/lib/validate";

type RouteContext = {
  params: Promise<{ collection: string; id: string }>;
};

type Target = { collection: OwnedCollection; id: number; userId: number };

const notFound = () => NextResponse.json({ message: "Item not found." }, { status: 404 });

export async function GET(request: NextRequest, context: RouteContext) {
  return handle(request, context, async ({ collection, id, userId }) => {
    const item = await getItem(collection, userId, id);
    return item ? NextResponse.json(item) : notFound();
  });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return handle(request, context, async ({ collection, id, userId }) => {
    const data = pickFields(collection, await request.json().catch(() => null));
    if (!data) {
      return NextResponse.json({ message: "Invalid data." }, { status: 400 });
    }

    if (data.eventId !== undefined && !(await getItem("events", userId, data.eventId as number))) {
      return NextResponse.json({ message: "Event not found." }, { status: 404 });
    }

    const item = await updateItem(collection, userId, id, data);
    return item ? NextResponse.json(item) : notFound();
  });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return handle(request, context, async ({ collection, id, userId }) => {
    const item = await deleteItem(collection, userId, id);
    return item ? new NextResponse(null, { status: 204 }) : notFound();
  });
}

async function handle(
  request: NextRequest,
  context: RouteContext,
  run: (target: Target) => Promise<NextResponse>
) {
  const { collection, id } = await context.params;

  if (!isCollectionName(collection) || !isOwnedCollection(collection)) {
    return notFound();
  }

  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) {
    return NextResponse.json({ message: "Invalid item id." }, { status: 400 });
  }

  try {
    const user = await getSessionUser(request);
    if (!user) return unauthorized();

    return await run({ collection, id: numericId, userId: user.id });
  } catch (error) {
    return serverError(error);
  }
}
