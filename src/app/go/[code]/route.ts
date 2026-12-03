import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { appendTrackingParams, destinationAllowedForOffer, randomToken, stableVisitorHash } from "@/lib/urls";
import { num } from "@/lib/money";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function deviceFromUa(ua: string): string {
  if (/ipad|tablet|playbook|silk/i.test(ua)) return "tablet";
  if (/mobile|iphone|ipod|android/i.test(ua)) return "mobile";
  return "desktop";
}

function notFound() {
  return new NextResponse(
    "<!doctype html><html><body style=\"font-family:system-ui;padding:40px;text-align:center\"><h1>Link unavailable</h1><p>This tracking link is inactive or invalid.</p></body></html>",
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
}

export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const code = params.code;
  const [row] = await db
    .select({
      link: schema.shortLinks,
      offer: schema.offers,
      ownerStatus: schema.users.status,
    })
    .from(schema.shortLinks)
    .innerJoin(schema.offers, eq(schema.offers.id, schema.shortLinks.offerId))
    .innerJoin(schema.users, eq(schema.users.id, schema.shortLinks.userId))
    .where(eq(schema.shortLinks.code, code))
    .limit(1);

  if (!row || !row.link.active || row.ownerStatus !== "active") return notFound();
  if (row.offer.status !== "active") return notFound();
  if (!destinationAllowedForOffer(row.link.destination, [row.offer.originalUrl, row.offer.trackingUrl])) {
    return notFound();
  }

  const ua = req.headers.get("user-agent") ?? "";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const country = (req.headers.get("x-vercel-ip-country") ?? req.headers.get("cf-ipcountry") ?? "").toUpperCase().slice(0, 2) || null;
  const referrer = req.headers.get("referer") ?? null;
  const source = req.nextUrl.searchParams.get("source") ?? null;
  const campaign = req.nextUrl.searchParams.get("campaign") ?? null;
  const subId = req.nextUrl.searchParams.get("sub_id") ?? req.nextUrl.searchParams.get("subid") ?? null;

  const visitorHash = stableVisitorHash([ip, ua, row.offer.id, row.link.id]);
  const ipHash = stableVisitorHash([ip, process.env.JWT_SECRET ?? "tasksio"]);

  const [assignment] = await db
    .select()
    .from(schema.offerAssignments)
    .where(
      and(
        eq(schema.offerAssignments.offerId, row.offer.id),
        eq(schema.offerAssignments.userId, row.link.userId),
        eq(schema.offerAssignments.active, true)
      )
    )
    .limit(1);

  const clickPct = num(assignment?.cutbackClickPct);
  const invalidRoll = (parseInt(visitorHash.slice(0, 8), 16) % 10000) / 100;
  const isInvalid = clickPct > 0 && invalidRoll < clickPct;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [recent] = await db
    .select({ id: schema.clicks.id })
    .from(schema.clicks)
    .where(
      and(
        eq(schema.clicks.offerId, row.offer.id),
        eq(schema.clicks.visitorHash, visitorHash),
        gte(schema.clicks.createdAt, since)
      )
    )
    .limit(1);
  const isUnique = !recent;

  let clickId: string | null = null;
  try {
    const [click] = await db
      .insert(schema.clicks)
      .values({
        offerId: row.offer.id,
        userId: row.link.userId,
        shortLinkId: row.link.id,
        clickToken: randomToken(16),
        visitorHash,
        ipHash,
        userAgent: ua.slice(0, 2000),
        country,
        device: deviceFromUa(ua),
        referrer,
        source,
        campaign,
        subId,
        destinationSnapshot: row.link.destination,
        isUnique,
        isDuplicate: !isUnique,
        isInvalid,
      })
      .returning({ id: schema.clicks.id });
    clickId = click.id;

    const linkPatch: Record<string, unknown> = {
      clickCount: sql`${schema.shortLinks.clickCount} + 1`,
      lastClickAt: new Date(),
    };
    if (isUnique) linkPatch.uniqueClickCount = sql`${schema.shortLinks.uniqueClickCount} + 1`;
    await db.update(schema.shortLinks).set(linkPatch).where(eq(schema.shortLinks.id, row.link.id));
  } catch (e) {
    console.error("[click_log_fail]", e);
  }

  const destination = appendTrackingParams(row.link.destination, {
    click_id: clickId,
    offer_id: row.offer.id,
    user_id: row.link.userId,
    sub_id: subId,
  });

  return NextResponse.redirect(destination, {
    status: 302,
    headers: { "cache-control": "no-store, no-cache, must-revalidate", "x-robots-tag": "noindex" },
  });
}
