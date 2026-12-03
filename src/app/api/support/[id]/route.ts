export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { assertTicketAccess } from "@/lib/permissions/scope";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { TicketUpdateSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { notify } from "@/lib/notifications";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const ticket = await assertTicketAccess(me, params.id);
    const isStaff = can(me.role, "support.manage");

    const messages = await db
      .select({
        id: schema.supportMessages.id,
        body: schema.supportMessages.body,
        isInternal: schema.supportMessages.isInternal,
        createdAt: schema.supportMessages.createdAt,
        authorId: schema.supportMessages.authorId,
        authorName: schema.users.fullName,
        authorRole: schema.users.role,
      })
      .from(schema.supportMessages)
      .innerJoin(schema.users, eq(schema.users.id, schema.supportMessages.authorId))
      .where(eq(schema.supportMessages.ticketId, ticket.id))
      .orderBy(asc(schema.supportMessages.createdAt));

    const visibleMessages = isStaff ? messages : messages.filter((m) => !m.isInternal);

    const attachments = await db
      .select()
      .from(schema.supportAttachments)
      .where(eq(schema.supportAttachments.ticketId, ticket.id))
      .orderBy(asc(schema.supportAttachments.createdAt));

    const owner = await db
      .select({ id: schema.users.id, fullName: schema.users.fullName, role: schema.users.role, email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, ticket.userId))
      .limit(1);

    return json({
      ticket,
      messages: visibleMessages,
      attachments,
      owner: owner[0] ?? null,
      isStaff,
      canManage: isStaff,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "support.manage")) throw new HttpError(403, "You cannot manage tickets");
    const ticket = await assertTicketAccess(me, params.id);
    const body = TicketUpdateSchema.parse(await req.json());

    if (body.assignedToId) {
      const ids = await subtreeIds(me.id);
      if (!ids.includes(body.assignedToId)) throw new HttpError(403, "Assignee outside your hierarchy");
      const [assignee] = await db
        .select({ id: schema.users.id, role: schema.users.role, status: schema.users.status })
        .from(schema.users)
        .where(eq(schema.users.id, body.assignedToId))
        .limit(1);
      if (!assignee || assignee.status !== "active") throw new HttpError(400, "Assignee is not active");
      if (!can(assignee.role, "support.manage")) throw new HttpError(400, "Assignee cannot manage support tickets");
    }

    await db
      .update(schema.supportTickets)
      .set({
        status: body.status ?? ticket.status,
        priority: body.priority ?? ticket.priority,
        assignedToId: body.assignedToId === undefined ? ticket.assignedToId : body.assignedToId,
        closedAt: body.status === "closed" ? new Date() : ticket.closedAt,
        updatedAt: new Date(),
      })
      .where(eq(schema.supportTickets.id, ticket.id));

    await audit({
      actorId: me.id,
      action: "support.ticket_update",
      targetType: "ticket",
      targetId: ticket.id,
      context: body,
    });

    if (body.status && body.status !== ticket.status) {
      await notify({
        userId: ticket.userId,
        type: "support",
        title: `Ticket ${body.status.replace("_", " ")}`,
        body: `Your ticket "${ticket.subject}" is now ${body.status.replace("_", " ")}.`,
        link: `/support/${ticket.id}`,
      });
    }

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
