export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { assertCanAssignOffer, assertOfferAccess, getActiveAssignment } from "@/lib/permissions/scope";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { ROLE_RANK } from "@/lib/permissions/roles";
import { AssignOfferSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { money, num } from "@/lib/money";
import { notify } from "@/lib/notifications";

async function parentCap(meId: string, meRole: string, offerId: string, originalPayout: string): Promise<number> {
  if (meRole === "owner") return num(originalPayout);
  const own = await getActiveAssignment(offerId, meId);
  if (!own) throw new HttpError(400, "You need an active assignment on this offer before distributing it");
  return Math.min(num(own.payout), num(own.maxDownstreamPayout));
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const offer = await assertOfferAccess(me, params.id);
    const ids = await subtreeIds(me.id);
    const rows = await db
      .select({
        id: schema.offerAssignments.id,
        userId: schema.offerAssignments.userId,
        fullName: schema.users.fullName,
        role: schema.users.role,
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
    return json({ assignments: rows });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const body = AssignOfferSchema.parse(await req.json());
    const offer = await assertOfferAccess(me, params.id);
    if (offer.status === "archived" || offer.status === "rejected") {
      throw new HttpError(400, "Cannot assign an archived or rejected offer");
    }
    await assertCanAssignOffer(me, offer, body.userId);

    const [target] = await db
      .select({ id: schema.users.id, role: schema.users.role, status: schema.users.status, fullName: schema.users.fullName })
      .from(schema.users)
      .where(eq(schema.users.id, body.userId))
      .limit(1);
    if (!target) throw new HttpError(404, "Account not found");
    if (target.status !== "active") throw new HttpError(400, "Target account is not active");
    if (ROLE_RANK[target.role] >= ROLE_RANK[me.role]) {
      throw new HttpError(403, "Target must be below your role level");
    }

    const cap = await parentCap(me.id, me.role, offer.id, offer.originalPayout);
    if (num(body.payout) > cap) {
      throw new HttpError(409, `Payout cannot exceed your available downstream cap of ${money(cap)}`);
    }
    if (num(body.maxDownstreamPayout) > num(body.payout)) {
      throw new HttpError(409, "Maximum downstream payout cannot exceed this account's payout");
    }
    if (num(body.maxDownstreamPayout) > cap) {
      throw new HttpError(409, `Maximum downstream payout cannot exceed ${money(cap)}`);
    }

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(schema.offerAssignments)
        .where(
          and(
            eq(schema.offerAssignments.offerId, offer.id),
            eq(schema.offerAssignments.userId, target.id)
          )
        )
        .limit(1);

      let assignmentId: string;
      if (existing) {
        assignmentId = existing.id;
        await tx
          .update(schema.offerAssignments)
          .set({
            payout: money(body.payout),
            maxDownstreamPayout: money(body.maxDownstreamPayout),
            cutbackClickPct: String(body.cutbackClickPct),
            cutbackConvPct: String(body.cutbackConvPct),
            cutbackClickFixed: money(body.cutbackClickFixed),
            cutbackConvFixed: money(body.cutbackConvFixed),
            active: true,
            assignedById: me.id,
            updatedAt: new Date(),
          })
          .where(eq(schema.offerAssignments.id, existing.id));
      } else {
        const [created] = await tx
          .insert(schema.offerAssignments)
          .values({
            offerId: offer.id,
            userId: target.id,
            assignedById: me.id,
            payout: money(body.payout),
            maxDownstreamPayout: money(body.maxDownstreamPayout),
            cutbackClickPct: String(body.cutbackClickPct),
            cutbackConvPct: String(body.cutbackConvPct),
            cutbackClickFixed: money(body.cutbackClickFixed),
            cutbackConvFixed: money(body.cutbackConvFixed),
          })
          .returning({ id: schema.offerAssignments.id });
        assignmentId = created.id;
      }

      await tx.insert(schema.payoutHistory).values({
        offerId: offer.id,
        userId: target.id,
        oldPayout: existing ? existing.payout : null,
        newPayout: money(body.payout),
        oldMaxDownstream: existing ? existing.maxDownstreamPayout : null,
        newMaxDownstream: money(body.maxDownstreamPayout),
        actorId: me.id,
        reason: body.reason ?? null,
      });

      await tx.insert(schema.cutbackHistory).values({
        offerId: offer.id,
        userId: target.id,
        clickPct: String(body.cutbackClickPct),
        convPct: String(body.cutbackConvPct),
        clickFixed: money(body.cutbackClickFixed),
        convFixed: money(body.cutbackConvFixed),
        actorId: me.id,
        reason: body.reason ?? null,
      });

      return { assignmentId, created: !existing };
    });

    await audit({
      actorId: me.id,
      action: result.created ? "offer.assign" : "offer.assignment_update",
      targetType: "offer_assignment",
      targetId: result.assignmentId,
      context: { offerId: offer.id, userId: target.id, payout: body.payout },
    });

    await notify({
      userId: target.id,
      type: "offer_assigned",
      title: "Offer assigned",
      body: `${offer.name} is now available with a payout of ${money(body.payout)} ${offer.currency}.`,
      link: `/offers/${offer.id}`,
    });

    return json({ ok: true, assignmentId: result.assignmentId }, result.created ? 201 : 200);
  } catch (e) {
    return errorResponse(e);
  }
}
