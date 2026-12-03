export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { TicketSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { notify } from "@/lib/notifications";

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    const isStaff = can(me.role, "support.viewAll");
    const ids = isStaff ? await subtreeIds(me.id) : [me.id];
    const status = req.nextUrl.searchParams.get("status");
    const priority = req.nextUrl.searchParams.get("priority");
    const q = req.nextUrl.searchParams.get("q")?.trim();

    const conditions = [inArray(schema.supportTickets.userId, ids)];
    if (status) conditions.push(eq(schema.supportTickets.status, status as any));
    if (priority) conditions.push(eq(schema.supportTickets.priority, priority));
    if (q) {
      conditions.push(
        or(
          ilike(schema.supportTickets.subject, `%${q}%`),
          ilike(schema.supportTickets.category, `%${q}%`)
        )!
      );
    }

    const rows = await db
      .select({
        id: schema.supportTickets.id,
        subject: schema.supportTickets.subject,
        category: schema.supportTickets.category,
        priority: schema.supportTickets.priority,
        status: schema.supportTickets.status,
        createdAt: schema.supportTickets.createdAt,
        updatedAt: schema.supportTickets.updatedAt,
        lastMessageAt: schema.supportTickets.lastMessageAt,
        assignedToId: schema.supportTickets.assignedToId,
        userId: schema.supportTickets.userId,
        userName: schema.users.fullName,
        userRole: schema.users.role,
      })
      .from(schema.supportTickets)
      .innerJoin(schema.users, eq(schema.users.id, schema.supportTickets.userId))
      .where(and(...conditions))
      .orderBy(desc(schema.supportTickets.updatedAt))
      .limit(200);

    const [{ open }] = await db
      .select({ open: sql<number>`count(*) filter (where ${schema.supportTickets.status} in ('open','pending','in_progress','waiting_user'))::int` })
      .from(schema.supportTickets)
      .where(inArray(schema.supportTickets.userId, ids));

    return json({ tickets: rows, isStaff, open });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireAuth();
    const body = TicketSchema.parse(await req.json());

    const ticket = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(schema.supportTickets)
        .values({
          userId: me.id,
          subject: body.subject,
          category: body.category,
          priority: body.priority,
          status: "open",
          lastMessageAt: new Date(),
        })
        .returning();

      await tx.insert(schema.supportMessages).values({
        ticketId: created.id,
        authorId: me.id,
        body: body.message,
      });
      return created;
    });

    await audit({
      actorId: me.id,
      action: "support.ticket_create",
      targetType: "ticket",
      targetId: ticket.id,
      context: { subject: body.subject },
    });

    if (me.parentId) {
      await notify({
        userId: me.parentId,
        type: "support",
        title: "New support ticket",
        body: `${body.subject} was opened by your account tree.`,
        link: `/support/${ticket.id}`,
      });
    }

    return json({ ok: true, ticket }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
