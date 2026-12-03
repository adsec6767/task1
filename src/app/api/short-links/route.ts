export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { ShortLinkSchema } from "@/lib/validators/schemas";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { assertOfferUsable } from "@/lib/permissions/scope";
import { destinationAllowedForOffer, shortCode } from "@/lib/urls";

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    const ids = me.role === "owner"
      ? (await db.select({ id: schema.users.id }).from(schema.users)).map((u) => u.id)
      : await subtreeIds(me.id);
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const active = req.nextUrl.searchParams.get("active");

    const conditions = [inArray(schema.shortLinks.userId, ids)];
    if (q) {
      conditions.push(
        or(
          ilike(schema.shortLinks.code, `%${q}%`),
          ilike(schema.shortLinks.title, `%${q}%`),
          ilike(schema.offers.name, `%${q}%`)
        )!
      );
    }
    if (active === "true" || active === "false") {
      conditions.push(eq(schema.shortLinks.active, active === "true"));
    }

    const rows = await db
      .select({
        id: schema.shortLinks.id,
        code: schema.shortLinks.code,
        domain: schema.shortLinks.domain,
        title: schema.shortLinks.title,
        destination: schema.shortLinks.destination,
        active: schema.shortLinks.active,
        clickCount: schema.shortLinks.clickCount,
        uniqueClickCount: schema.shortLinks.uniqueClickCount,
        lastClickAt: schema.shortLinks.lastClickAt,
        createdAt: schema.shortLinks.createdAt,
        userId: schema.shortLinks.userId,
        ownerName: schema.users.fullName,
        offerId: schema.shortLinks.offerId,
        offerName: schema.offers.name,
      })
      .from(schema.shortLinks)
      .innerJoin(schema.users, eq(schema.users.id, schema.shortLinks.userId))
      .leftJoin(schema.offers, eq(schema.offers.id, schema.shortLinks.offerId))
      .where(and(...conditions))
      .orderBy(desc(schema.shortLinks.createdAt))
      .limit(200);

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.shortLinks)
      .where(inArray(schema.shortLinks.userId, ids));

    return json({ links: rows, total: count });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireAuth();
    const body = ShortLinkSchema.parse(await req.json());
    const offer = await assertOfferUsable(me, body.offerId);

    if (!destinationAllowedForOffer(body.destination, [offer.originalUrl, offer.trackingUrl])) {
      throw new HttpError(400, "Destination host must match this offer's approved advertiser domain");
    }

    const [domain] = await db
      .select()
      .from(schema.domains)
      .where(and(eq(schema.domains.id, body.domainId), eq(schema.domains.status, "verified")))
      .limit(1);
    if (!domain) throw new HttpError(400, "Choose a verified shortener domain");

    let code = body.code?.trim();
    if (code) {
      const [dupe] = await db
        .select({ id: schema.shortLinks.id })
        .from(schema.shortLinks)
        .where(eq(schema.shortLinks.code, code))
        .limit(1);
      if (dupe) throw new HttpError(409, "That short code is already in use");
    } else {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = shortCode();
        const [dupe] = await db
          .select({ id: schema.shortLinks.id })
          .from(schema.shortLinks)
          .where(eq(schema.shortLinks.code, candidate))
          .limit(1);
        if (!dupe) {
          code = candidate;
          break;
        }
      }
    }
    if (!code) throw new HttpError(500, "Could not allocate a short code");

    const [link] = await db
      .insert(schema.shortLinks)
      .values({
        code,
        domain: domain.host,
        userId: me.id,
        offerId: offer.id,
        title: body.title || offer.name,
        destination: body.destination,
      })
      .returning();

    await audit({
      actorId: me.id,
      action: "shortlink.create",
      targetType: "short_link",
      targetId: link.id,
      context: { code, offerId: offer.id, domain: domain.host },
    });

    return json({ ok: true, link, shortUrl: `${domain.baseUrl}/go/${code}` }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
