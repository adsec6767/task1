export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { CreateOfferSchema } from "@/lib/validators/schemas";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { can } from "@/lib/permissions/capabilities";
import { money } from "@/lib/money";
import { randomToken } from "@/lib/urls";
import { notify } from "@/lib/notifications";

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    const ids = await subtreeIds(me.id);
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const status = req.nextUrl.searchParams.get("status");
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.nextUrl.searchParams.get("pageSize") ?? 20)));

    const assignedIds = (
      await db
        .selectDistinct({ offerId: schema.offerAssignments.offerId })
        .from(schema.offerAssignments)
        .where(inArray(schema.offerAssignments.userId, ids))
    ).map((r) => r.offerId);

    const scopeParts = [
      inArray(schema.offers.createdById, ids),
      inArray(schema.offers.ownerScopeId, ids),
    ];
    if (assignedIds.length) scopeParts.push(inArray(schema.offers.id, assignedIds));
    const scope = or(...scopeParts)!;

    const conditions = [scope];
    if (status) conditions.push(eq(schema.offers.status, status as any));
    if (q) {
      conditions.push(
        or(
          ilike(schema.offers.name, `%${q}%`),
          ilike(schema.offers.advertiser, `%${q}%`)
        )!
      );
    }
    const where = and(...conditions);

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.offers)
      .where(where);

    const offers = await db
      .select()
      .from(schema.offers)
      .where(where)
      .orderBy(desc(schema.offers.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const myAssignments = await db
      .select()
      .from(schema.offerAssignments)
      .where(inArray(schema.offerAssignments.userId, [me.id]));

    return json({
      offers: offers.map((o) => ({
        ...o,
        myPayout: myAssignments.find((a) => a.offerId === o.id)?.payout ?? null,
      })),
      pagination: { page, pageSize, total: count, pages: Math.max(1, Math.ceil(count / pageSize)) },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "offers.create")) throw new HttpError(403, "You cannot create offers");

    const body = CreateOfferSchema.parse(await req.json());

    const [maxNum] = await db
      .select({ max: sql<number>`coalesce(MAX(${schema.offers.offerNumber}), 0)::int` })
      .from(schema.offers);
    const nextNumber = (maxNum?.max || 0) + 1;

    const isPrivileged = me.role === "owner" || me.role === "admin";
    const [newOffer] = await db
      .insert(schema.offers)
      .values({
        offerNumber: nextNumber,
        name: body.name,
        advertiser: body.advertiser || null,
        network: body.network || null,
        originalUrl: body.originalUrl,
        trackingUrl: body.trackingUrl,
        postbackUrl: body.postbackUrl || null,
        postbackSecret: randomToken(24),
        originalPayout: money(body.originalPayout),
        currency: body.currency || "INR",
        countries: body.countries,
        category: body.category || null,
        description: body.description || null,
        allowedTraffic: body.allowedTraffic,
        restrictions: body.restrictions || null,
        autoApprove: body.autoApprove,
        status: isPrivileged ? "active" : "pending",
        approvalStatus: isPrivileged ? "approved" : "pending",
        createdById: me.id,
        ownerScopeId: me.id,
      })
      .returning({ id: schema.offers.id, name: schema.offers.name, status: schema.offers.status });

    await audit({
      actorId: me.id,
      action: "offer.create",
      targetType: "offer",
      targetId: newOffer.id,
      context: { name: newOffer.name, status: newOffer.status },
    });

    if (!isPrivileged) {
      const [parent] = await db
        .select({ id: schema.users.parentId })
        .from(schema.users)
        .where(eq(schema.users.id, me.id))
        .limit(1);
      if (parent?.id) {
        await notify({
          userId: parent.id,
          type: "offer_approval",
          title: "Offer awaiting approval",
          body: `${newOffer.name} was submitted for approval.`,
          link: `/offers/${newOffer.id}`,
        });
      }
    }

    return json({ ok: true, offer: newOffer }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
