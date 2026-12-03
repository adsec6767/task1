export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { assertCanAssignOffer, getOffer } from "@/lib/permissions/scope";
import { AssignOfferSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { money, num } from "@/lib/money";
import { getActiveAssignment } from "@/lib/permissions/scope";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const body = AssignOfferSchema.parse(await req.json());
    const [assignment] = await db
      .select()
      .from(schema.offerAssignments)
      .where(eq(schema.offerAssignments.id, params.id))
      .limit(1);
    if (!assignment) throw new HttpError(404, "Assignment not found");
    if (assignment.userId === me.id) throw new HttpError(403, "You cannot edit your own payout");

    const offer = await getOffer(assignment.offerId);
    if (!offer) throw new HttpError(404, "Offer not found");
    await assertCanAssignOffer(me, offer, assignment.userId);

    let cap = num(offer.originalPayout);
    if (me.role !== "owner") {
      const own = await getActiveAssignment(offer.id, me.id);
      if (!own) throw new HttpError(400, "You need an active assignment on this offer");
      cap = Math.min(num(own.payout), num(own.maxDownstreamPayout));
    }
    if (num(body.payout) > cap) {
      throw new HttpError(409, `Payout cannot exceed your available downstream cap of ${money(cap)}`);
    }
    if (num(body.maxDownstreamPayout) > num(body.payout)) {
      throw new HttpError(409, "Maximum downstream payout cannot exceed this account's payout");
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.offerAssignments)
        .set({
          payout: money(body.payout),
          maxDownstreamPayout: money(body.maxDownstreamPayout),
          cutbackClickPct: String(body.cutbackClickPct),
          cutbackConvPct: String(body.cutbackConvPct),
          cutbackClickFixed: money(body.cutbackClickFixed),
          cutbackConvFixed: money(body.cutbackConvFixed),
          updatedAt: new Date(),
        })
        .where(eq(schema.offerAssignments.id, assignment.id));

      await tx.insert(schema.payoutHistory).values({
        offerId: offer.id,
        userId: assignment.userId,
        oldPayout: assignment.payout,
        newPayout: money(body.payout),
        oldMaxDownstream: assignment.maxDownstreamPayout,
        newMaxDownstream: money(body.maxDownstreamPayout),
        actorId: me.id,
        reason: body.reason ?? null,
      });

      await tx.insert(schema.cutbackHistory).values({
        offerId: offer.id,
        userId: assignment.userId,
        clickPct: String(body.cutbackClickPct),
        convPct: String(body.cutbackConvPct),
        clickFixed: money(body.cutbackClickFixed),
        convFixed: money(body.cutbackConvFixed),
        actorId: me.id,
        reason: body.reason ?? null,
      });
    });

    await audit({
      actorId: me.id,
      action: "offer.assignment_update",
      targetType: "offer_assignment",
      targetId: assignment.id,
      context: { offerId: offer.id, userId: assignment.userId, payout: body.payout },
    });

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const [assignment] = await db
      .select()
      .from(schema.offerAssignments)
      .where(eq(schema.offerAssignments.id, params.id))
      .limit(1);
    if (!assignment) throw new HttpError(404, "Assignment not found");
    if (assignment.userId === me.id) throw new HttpError(403, "You cannot revoke your own assignment");

    const offer = await getOffer(assignment.offerId);
    if (!offer) throw new HttpError(404, "Offer not found");
    await assertCanAssignOffer(me, offer, assignment.userId);

    await db
      .update(schema.offerAssignments)
      .set({ active: false, updatedAt: new Date() })
      .where(eq(schema.offerAssignments.id, assignment.id));

    await audit({
      actorId: me.id,
      action: "offer.assignment_revoke",
      targetType: "offer_assignment",
      targetId: assignment.id,
      context: { offerId: offer.id, userId: assignment.userId },
    });

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
