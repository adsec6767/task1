export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { NotificationReadSchema } from "@/lib/validators/schemas";
import { errorResponse, json } from "@/lib/api/errors";

export async function GET() {
  try {
    const me = await requireAuth();
    const rows = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, me.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(50);
    const [{ unread }] = await db
      .select({ unread: sql<number>`count(*) filter (where ${schema.notifications.readAt} is null)::int` })
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, me.id));
    return json({ notifications: rows, unread });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await requireAuth();
    const body = NotificationReadSchema.parse(await req.json());
    if (body.all) {
      await db
        .update(schema.notifications)
        .set({ readAt: new Date() })
        .where(and(eq(schema.notifications.userId, me.id), isNull(schema.notifications.readAt)));
    } else if (body.id) {
      await db
        .update(schema.notifications)
        .set({ readAt: new Date() })
        .where(and(eq(schema.notifications.id, body.id), eq(schema.notifications.userId, me.id)));
    }
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
