export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { errorResponse, json } from "@/lib/api/errors";

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    const ids = await subtreeIds(me.id);
    const status = req.nextUrl.searchParams.get("status");
    const offerId = req.nextUrl.searchParams.get("offerId");
    const from = req.nextUrl.searchParams.get("from");
    const to = req.nextUrl.searchParams.get("to");
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.nextUrl.searchParams.get("pageSize") ?? 20)));

    const conditions = [inArray(schema.conversions.userId, ids)];
    if (status) conditions.push(eq(schema.conversions.status, status as any));
    if (offerId) conditions.push(eq(schema.conversions.offerId, offerId));
    if (from) conditions.push(gte(schema.conversions.createdAt, new Date(from)));
    if (to) conditions.push(lte(schema.conversions.createdAt, new Date(to)));

    const where = and(...conditions);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.conversions)
      .where(where);

    const rows = await db
      .select({
        id: schema.conversions.id,
        txId: schema.conversions.txId,
        status: schema.conversions.status,
        amount: schema.conversions.amount,
        payoutAtTime: schema.conversions.payoutAtTime,
        currency: schema.conversions.currency,
        country: schema.conversions.country,
        device: schema.conversions.device,
        createdAt: schema.conversions.createdAt,
        approvedAt: schema.conversions.approvedAt,
        userName: schema.users.fullName,
        userId: schema.users.id,
        offerName: schema.offers.name,
        offerId: schema.offers.id,
        clickId: schema.conversions.clickId,
      })
      .from(schema.conversions)
      .innerJoin(schema.users, eq(schema.users.id, schema.conversions.userId))
      .innerJoin(schema.offers, eq(schema.offers.id, schema.conversions.offerId))
      .where(where)
      .orderBy(desc(schema.conversions.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return json({
      conversions: rows,
      pagination: { page, pageSize, total: count, pages: Math.max(1, Math.ceil(count / pageSize)) },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
