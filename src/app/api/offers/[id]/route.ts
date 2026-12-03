export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { UpdateOfferSchema } from "@/lib/validators/schemas";
import { assertOfferAccess, assertOfferManageable } from "@/lib/permissions/scope";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { money, num } from "@/lib/money";
import { notify } from "@/lib/notifications";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const offer = await assertOfferAccess(me, params.id);
    const ids = await subtreeIds(me.id);

    const assignments = await db
      .select({
        id: schema.offerAssignments.id,
        userId: schema.offerAssignments.userId,
        userName: schema.users.fullName,
        userRole: schema.users.role,
        userEmail: schema.users.email,
        payout: schema.offerAssignments.payout,
        maxDownstreamPayout: schema.offerAssignments.maxDownstreamPayout,
        cutbackClickPct: schema.offerAssignments.cutbackClickPct,
        cutbackConvPct: schema.offerAssignments.cutbackConvPct,
        cutbackClickFixed: schema.offerAssignments.cutbackClickFixed,
        cutbackConvFixed: schema.offerAssignments.cutbackConvFixed,
        active: schema.offerAssignments.active,
        createdAt: schema.offerAssignments.createdAt,
      })
      .from(schema.offerAssignments)
      .innerJoin(schema.users, eq(schema.users.id, schema.offerAssignments.userId))
      .where(
        and(
          eq(schema.offerAssignments.offerId, offer.id),
          inArray(schema.offerAssignments.userId, ids)
        )
      )
      .orderBy(schema.offerAssignments.createdAt);

    const [clickStats] = await db
      .select({
        clicks: sql<number>`count(*) filter (where ${schema.clicks.isInvalid} = false)::int`,
        uniqueClicks: sql<number>`count(*) filter (where ${schema.clicks.isInvalid} = false and ${schema.clicks.isUnique} = true)::int`,
      })
      .from(schema.clicks)
      .where(and(eq(schema.clicks.offerId, offer.id), inArray(schema.clicks.userId, ids)));

    const [convStats] = await db
      .select({
        conversions: sql<number>`count(*)::int`,
        approved: sql<number>`count(*) filter (where ${schema.conversions.status} = 'approved')::int`,
      })
      .from(schema.conversions)
      .where(and(eq(schema.conversions.offerId, offer.id), inArray(schema.conversions.userId, ids)));

    const payoutHistory = await db
      .select()
      .from(schema.payoutHistory)
      .where(eq(schema.payoutHistory.offerId, offer.id))
      .orderBy(desc(schema.payoutHistory.createdAt))
      .limit(30);

    const cutbackHistory = await db
      .select()
      .from(schema.cutbackHistory)
      .where(eq(schema.cutbackHistory.offerId, offer.id))
      .orderBy(desc(schema.cutbackHistory.createdAt))
      .limit(30);

    const canSeeSecret = me.role === "owner" || can(me.role, "offers.edit");
    return json({
      offer: {
        ...offer,
        postbackSecret: canSeeSecret ? offer.postbackSecret : undefined,
      },
      assignments,
      performance: { ...clickStats, ...convStats },
      payoutHistory,
      cutbackHistory,
      permissions: {
        canEdit: await assertOfferManageable(me, offer.id).then(() => true).catch(() => false),
        canApprove: can(me.role, "offers.approve"),
        canAssign: can(me.role, "offers.assign"),
        canArchive: can(me.role, "offers.archive"),
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const body = UpdateOfferSchema.parse(await req.json());
    const offer = await assertOfferManageable(me, params.id);

    if (body.originalPayout !== undefined) {
      const [maxAssignment] = await db
        .select({ max: sql<string>`coalesce(max(${schema.offerAssignments.payout}), 0)` })
        .from(schema.offerAssignments)
        .where(
          and(
            eq(schema.offerAssignments.offerId, offer.id),
            eq(schema.offerAssignments.active, true)
          )
        );
      if (num(body.originalPayout) < num(maxAssignment?.max)) {
        throw new HttpError(409, "Offer payout cannot be lower than an active assignment payout");
      }
    }

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    const fields = [
      "name", "advertiser", "network", "originalUrl", "trackingUrl", "postbackUrl",
      "countries", "category", "description", "allowedTraffic", "restrictions", "autoApprove",
    ] as const;
    for (const field of fields) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    if (body.originalPayout !== undefined) patch.originalPayout = money(body.originalPayout);

    if (body.status !== undefined) {
      const approvalStatuses = ["approved", "rejected", "archived", "active"];
      if (approvalStatuses.includes(body.status) && !can(me.role, "offers.approve") && !can(me.role, "offers.archive")) {
        throw new HttpError(403, "You cannot approve, reject, activate or archive offers");
      }
      if (body.status === "archived" && !can(me.role, "offers.archive")) {
        throw new HttpError(403, "You cannot archive offers");
      }
      patch.status = body.status;
      if (body.status === "active" || body.status === "approved") {
        patch.approvalStatus = "approved";
        patch.rejectionReason = null;
      }
      if (body.status === "rejected") {
        patch.approvalStatus = "rejected";
        patch.rejectionReason = body.rejectionReason || "Rejected";
      }
      if (body.status === "archived") patch.archivedAt = new Date();
    }

    await db.update(schema.offers).set(patch).where(eq(schema.offers.id, offer.id));

    await audit({
      actorId: me.id,
      action: "offer.update",
      targetType: "offer",
      targetId: offer.id,
      context: { status: body.status, payout: body.originalPayout },
    });

    if (body.status && offer.createdById !== me.id) {
      await notify({
        userId: offer.createdById,
        type: "offer_status",
        title: `Offer ${body.status}`,
        body: `${offer.name} is now ${body.status}.`,
        link: `/offers/${offer.id}`,
      });
    }

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Archive instead of hard-deleting so historical clicks/conversions stay intact. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "offers.archive")) throw new HttpError(403, "You cannot archive offers");
    const offer = await assertOfferManageable(me, params.id);

    await db
      .update(schema.offers)
      .set({ status: "archived", archivedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.offers.id, offer.id));

    await audit({
      actorId: me.id,
      action: "offer.archive",
      targetType: "offer",
      targetId: offer.id,
      context: { previousStatus: offer.status },
    });

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
