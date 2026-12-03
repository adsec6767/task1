import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { distributeConversion, reviewConversion } from "@/lib/tracking/earnings";
import { rateLimit, clientIp } from "@/lib/api/rate-limit";
import { notify } from "@/lib/notifications";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function validSignature(secret: string, payload: string, signature: string): boolean {
  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function readParams(req: NextRequest): Promise<Record<string, string>> {
  const params: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    params[key] = value;
  });
  if (req.method === "POST") {
    const type = req.headers.get("content-type") ?? "";
    try {
      if (type.includes("application/json")) {
        const body = await req.json();
        for (const [key, value] of Object.entries(body ?? {})) {
          if (value != null) params[key] = String(value);
        }
      } else if (type.includes("form")) {
        const form = await req.formData();
        form.forEach((value, key) => {
          params[key] = String(value);
        });
      }
    } catch {
      // Invalid body is handled by required-parameter validation below.
    }
  }
  return params;
}

async function logFailure(offerId: string | null, clickId: string | null, txId: string | null, ip: string, params: Record<string, string>, status: string, message: string) {
  try {
    await db.insert(schema.postbackLogs).values({
      offerId: offerId || null,
      clickId: clickId || null,
      txId: txId || null,
      ip,
      rawQuery: params,
      status,
      message,
    });
  } catch (e) {
    console.error("[postback_log_fail]", e);
  }
}

async function handle(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!rateLimit(`postback:${ip}`, 120, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const p = await readParams(req);
  const offerId = p.offer ?? p.offer_id ?? "";
  const clickId = p.click_id ?? p.clickid ?? "";
  const txId = p.tx_id ?? p.txid ?? p.transaction_id ?? "";
  const status = (p.status ?? "pending").toLowerCase();
  const ts = p.ts ?? p.timestamp ?? "";
  const signature = p.signature ?? p.sig ?? "";

  if (!offerId || !clickId || !txId) {
    await logFailure(offerId || null, clickId || null, txId || null, ip, p, "invalid", "Missing offer, click_id or tx_id");
    return NextResponse.json({ error: "offer, click_id and tx_id are required" }, { status: 400 });
  }
  if (!["pending", "approved"].includes(status)) {
    await logFailure(offerId, clickId, txId, ip, p, "invalid", "Unsupported status");
    return NextResponse.json({ error: "status must be pending or approved" }, { status: 400 });
  }
  if (!ts || !signature) {
    await logFailure(offerId, clickId, txId, ip, p, "invalid", "Missing ts or signature");
    return NextResponse.json({ error: "ts and signature are required" }, { status: 401 });
  }
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
    await logFailure(offerId, clickId, txId, ip, p, "invalid", "Expired timestamp");
    return NextResponse.json({ error: "Expired postback timestamp" }, { status: 401 });
  }

  const [offer] = await db.select().from(schema.offers).where(eq(schema.offers.id, offerId)).limit(1);
  if (!offer || !offer.postbackSecret) {
    await logFailure(offerId, clickId, txId, ip, p, "invalid", "Offer not found");
    return NextResponse.json({ error: "Offer not found" }, { status: 404 });
  }

  const payload = [ts, offerId, clickId, txId, status].join("|");
  if (!validSignature(offer.postbackSecret, payload, signature)) {
    await logFailure(offerId, clickId, txId, ip, p, "invalid", "Bad signature");
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const [click] = await db
    .select()
    .from(schema.clicks)
    .where(and(eq(schema.clicks.id, clickId), eq(schema.clicks.offerId, offerId)))
    .limit(1);
  if (!click) {
    await logFailure(offerId, clickId, txId, ip, p, "invalid", "Click not found for offer");
    return NextResponse.json({ error: "Click not found for this offer" }, { status: 404 });
  }
  if (click.isInvalid) {
    await logFailure(offerId, clickId, txId, ip, p, "invalid", "Click flagged as invalid");
    return NextResponse.json({ error: "Click is not eligible for conversion" }, { status: 422 });
  }

  const [duplicate] = await db
    .select({ id: schema.conversions.id })
    .from(schema.conversions)
    .where(
      and(
        eq(schema.conversions.offerId, offerId),
        eq(schema.conversions.txId, txId)
      )
    )
    .limit(1);
  if (duplicate) {
    await logFailure(offerId, clickId, txId, ip, p, "duplicate", "Duplicate transaction id");
    return NextResponse.json({ ok: true, duplicate: true });
  }
  const [clickDuplicate] = await db
    .select({ id: schema.conversions.id })
    .from(schema.conversions)
    .where(eq(schema.conversions.clickId, clickId))
    .limit(1);
  if (clickDuplicate) {
    await logFailure(offerId, clickId, txId, ip, p, "duplicate", "Click already converted");
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const shouldApprove = status === "approved" || offer.autoApprove;

  try {
    const conversionId = await db.transaction(async (tx) => {
      const [conversion] = await tx
        .insert(schema.conversions)
        .values({
          clickId: click.id,
          offerId: offer.id,
          userId: click.userId,
          txId,
          amount: offer.originalPayout,
          payoutAtTime: "0.00",
          currency: offer.currency,
          country: click.country,
          device: click.device,
          status: "pending",
          rawPayload: p,
        })
        .returning({ id: schema.conversions.id });

      await distributeConversion(tx, conversion.id);
      return conversion.id;
    });

    if (shouldApprove) {
      await reviewConversion(conversionId, "approve", offer.createdById);
    }

    await logFailure(offerId, clickId, txId, ip, p, "accepted", shouldApprove ? "Conversion accepted and approved" : "Conversion accepted as pending");
    await notify({
      userId: click.userId,
      type: "conversion",
      title: "New conversion received",
      body: `A conversion was recorded on ${offer.name}.`,
      link: "/reports",
    });

    return NextResponse.json({ ok: true, conversionId, status: shouldApprove ? "approved" : "pending" });
  } catch (e: any) {
    await logFailure(offerId, clickId, txId, ip, p, "error", e?.message ?? "Conversion failed");
    return NextResponse.json({ error: "Could not record conversion" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function POST(req: NextRequest) {
  return handle(req);
}
