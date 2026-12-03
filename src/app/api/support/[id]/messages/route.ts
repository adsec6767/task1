export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { assertTicketAccess } from "@/lib/permissions/scope";
import { TicketMessageSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { notify } from "@/lib/notifications";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const ticket = await assertTicketAccess(me, params.id);
    const body = TicketMessageSchema.parse(await req.json());
    const isStaff = can(me.role, "support.manage");
    if (body.isInternal && !isStaff) throw new HttpError(403, "Only support staff can post internal notes");

    const message = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(schema.supportMessages)
        .values({
          ticketId: ticket.id,
          authorId: me.id,
          body: body.body,
          isInternal: body.isInternal,
        })
        .returning();

      const nextStatus = isStaff
        ? body.isInternal
          ? ticket.status
          : "in_progress"
        : "open";

      await tx
        .update(schema.supportTickets)
        .set({
          status: nextStatus,
          lastMessageAt: new Date(),
          updatedAt: new Date(),
          closedAt: nextStatus === "closed" ? ticket.closedAt : null,
        })
        .where(eq(schema.supportTickets.id, ticket.id));

      return created;
    });

    await audit({
      actorId: me.id,
      action: "support.message",
      targetType: "ticket",
      targetId: ticket.id,
      context: { internal: body.isInternal },
    });

    if (isStaff && !body.isInternal && ticket.userId !== me.id) {
      await notify({
        userId: ticket.userId,
        type: "support",
        title: "Support replied",
        body: `A support agent replied to "${ticket.subject}".`,
        link: `/support/${ticket.id}`,
      });
    } else if (!isStaff && ticket.assignedToId) {
      await notify({
        userId: ticket.assignedToId,
        type: "support",
        title: "New ticket reply",
        body: `The user replied to "${ticket.subject}".`,
        link: `/support/${ticket.id}`,
      });
    }

    return json({ ok: true, message }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
