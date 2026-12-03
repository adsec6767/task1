export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError, type CurrentUser } from "@/lib/auth/require";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { UpdateShortLinkSchema } from "@/lib/validators/schemas";
import { assertLinkManageable, assertOfferUsable, getOffer } from "@/lib/permissions/scope";
import { destinationAllowedForOffer } from "@/lib/urls";
import { notify } from "@/lib/notifications";

async function ownerOf(link: { userId: string }): Promise<CurrentUser> {
  const [u] = await db
    .select({
      id: schema.users.id,
      role: schema.users.role,
      status: schema.users.status,
      parentId: schema.users.parentId,
    })
    .from(schema.users)
    .where(eq(schema.users.id, link.userId))
    .limit(1);
  if (!u) throw new HttpError(404, "Link owner not found");
  return { id: u.id, role: u.role, status: u.status, parentId: u.parentId };
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const link = await assertLinkManageable(me, params.id);
    const [owner] = await db
      .select({ fullName: schema.users.fullName, email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, link.userId))
      .limit(1);
    const history = await db
      .select()
      .from(schema.shortLinkDestinations)
      .where(eq(schema.shortLinkDestinations.shortLinkId, link.id))
      .orderBy(desc(schema.shortLinkDestinations.createdAt))
      .limit(50);
    return json({ link, owner, history });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const body = UpdateShortLinkSchema.parse(await req.json());
    const link = await assertLinkManageable(me, params.id);
    const owner = await ownerOf(link);

    const nextOfferId = body.offerId ?? link.offerId;
    let effectiveDestination = link.destination;

    if (body.offerId && body.offerId !== link.offerId) {
      await assertOfferUsable(owner, body.offerId);
    }

    if (body.destination !== undefined || body.offerId !== undefined) {
      if (!nextOfferId) throw new HttpError(400, "Select an offer for this link");
      await assertOfferUsable(owner, nextOfferId);
      const offer = await getOffer(nextOfferId);
      if (!offer) throw new HttpError(404, "Offer not found");
      const destination = body.destination ?? link.destination;
      if (!destinationAllowedForOffer(destination, [offer.originalUrl, offer.trackingUrl])) {
        throw new HttpError(400, "Destination host must match the offer's approved advertiser domain");
      }
      effectiveDestination = destination;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.shortLinks)
        .set({
          title: body.title === undefined ? link.title : body.title,
          destination: effectiveDestination,
          offerId: nextOfferId ?? null,
          active: body.active === undefined ? link.active : body.active,
          updatedAt: new Date(),
        })
        .where(eq(schema.shortLinks.id, link.id));

      if (effectiveDestination !== link.destination) {
        await tx.insert(schema.shortLinkDestinations).values({
          shortLinkId: link.id,
          oldDestination: link.destination,
          newDestination: effectiveDestination,
          actorId: me.id,
        });
      }
    });

    await audit({
      actorId: me.id,
      action: "shortlink.update",
      targetType: "short_link",
      targetId: link.id,
      context: {
        oldDestination: link.destination,
        newDestination: effectiveDestination,
        oldOfferId: link.offerId,
        newOfferId: nextOfferId,
        active: body.active,
      },
    });

    if (me.id !== link.userId) {
      await notify({
        userId: link.userId,
        type: "shortlink_update",
        title: "Short link updated",
        body: `Your link /go/${link.code} was updated by an administrator.`,
        link: "/shortener",
      });
    }

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const link = await assertLinkManageable(me, params.id);
    await db
      .update(schema.shortLinks)
      .set({ active: false, updatedAt: new Date() })
      .where(eq(schema.shortLinks.id, link.id));
    await audit({
      actorId: me.id,
      action: "shortlink.disable",
      targetType: "short_link",
      targetId: link.id,
      context: { code: link.code },
    });
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
