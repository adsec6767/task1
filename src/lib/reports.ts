import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { financeSummary, type FinanceSummary } from "@/lib/finance";
import { num, round2 } from "@/lib/money";

export type DashboardStats = {
  clicks: number;
  uniqueClicks: number;
  conversions: number;
  conversionRate: number;
  activeOffers: number;
  finance: FinanceSummary;
};

export async function reportUserIds(me: { id: string; role: string }): Promise<string[]> {
  if (me.role === "owner") {
    const rows = await db.select({ id: schema.users.id }).from(schema.users);
    return rows.map((r) => r.id);
  }
  return (await import("@/lib/permissions/hierarchy")).subtreeIds(me.id);
}

export async function dashboardStats(ids: string[]): Promise<DashboardStats> {
  if (!ids.length) {
    return {
      clicks: 0,
      uniqueClicks: 0,
      conversions: 0,
      conversionRate: 0,
      activeOffers: 0,
      finance: await financeSummary([]),
    };
  }

  const [clicks] = await db
    .select({
      total: sql<number>`count(*) filter (where ${schema.clicks.isInvalid} = false)::int`,
      unique: sql<number>`count(*) filter (where ${schema.clicks.isInvalid} = false and ${schema.clicks.isUnique} = true)::int`,
    })
    .from(schema.clicks)
    .where(inArray(schema.clicks.userId, ids));

  const [conversions] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.conversions)
    .where(inArray(schema.conversions.userId, ids));

  const [active] = await db
    .select({ total: sql<number>`count(distinct ${schema.offerAssignments.offerId})::int` })
    .from(schema.offerAssignments)
    .innerJoin(schema.offers, eq(schema.offers.id, schema.offerAssignments.offerId))
    .where(
      and(
        inArray(schema.offerAssignments.userId, ids),
        eq(schema.offerAssignments.active, true),
        eq(schema.offers.status, "active")
      )
    );

  const clickCount = clicks?.total ?? 0;
  const conversionCount = conversions?.total ?? 0;

  return {
    clicks: clickCount,
    uniqueClicks: clicks?.unique ?? 0,
    conversions: conversionCount,
    conversionRate: clickCount > 0 ? round2((conversionCount / clickCount) * 100) : 0,
    activeOffers: active?.total ?? 0,
    finance: await financeSummary(ids),
  };
}

export type DailyPoint = {
  date: string;
  clicks: number;
  uniqueClicks: number;
  conversions: number;
  earnings: number;
};

export async function dailySeries(ids: string[], from: Date, to: Date): Promise<DailyPoint[]> {
  if (!ids.length) return [];
  const clickRows = await db
    .select({
      date: sql<string>`to_char(date_trunc('day', ${schema.clicks.createdAt}), 'YYYY-MM-DD')`,
      clicks: sql<number>`count(*)::int`,
      uniqueClicks: sql<number>`count(*) filter (where ${schema.clicks.isUnique} = true)::int`,
    })
    .from(schema.clicks)
    .where(
      and(
        inArray(schema.clicks.userId, ids),
        eq(schema.clicks.isInvalid, false),
        gte(schema.clicks.createdAt, from),
        lt(schema.clicks.createdAt, to)
      )
    )
    .groupBy(sql`1`);

  const conversionRows = await db
    .select({
      date: sql<string>`to_char(date_trunc('day', ${schema.conversions.createdAt}), 'YYYY-MM-DD')`,
      conversions: sql<number>`count(*)::int`,
    })
    .from(schema.conversions)
    .where(
      and(
        inArray(schema.conversions.userId, ids),
        gte(schema.conversions.createdAt, from),
        lt(schema.conversions.createdAt, to)
      )
    )
    .groupBy(sql`1`);

  const earningRows = await db
    .select({
      date: sql<string>`to_char(date_trunc('day', ${schema.earnings.createdAt}), 'YYYY-MM-DD')`,
      total: sql<string>`coalesce(sum(${schema.earnings.amount}), 0)`,
    })
    .from(schema.earnings)
    .where(
      and(
        inArray(schema.earnings.userId, ids),
        eq(schema.earnings.status, "approved"),
        gte(schema.earnings.createdAt, from),
        lt(schema.earnings.createdAt, to)
      )
    )
    .groupBy(sql`1`);

  const clickMap = new Map(clickRows.map((r) => [r.date, r]));
  const convMap = new Map(conversionRows.map((r) => [r.date, r]));
  const earnMap = new Map(earningRows.map((r) => [r.date, r]));

  const points: DailyPoint[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  while (cursor < end) {
    const key = cursor.toISOString().slice(0, 10);
    points.push({
      date: key,
      clicks: clickMap.get(key)?.clicks ?? 0,
      uniqueClicks: clickMap.get(key)?.uniqueClicks ?? 0,
      conversions: convMap.get(key)?.conversions ?? 0,
      earnings: round2(num(earnMap.get(key)?.total)),
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return points;
}

export type OfferReportRow = {
  offerId: string;
  offerName: string;
  currency: string;
  clicks: number;
  conversions: number;
  earnings: number;
};

export async function offerReport(ids: string[], from: Date, to: Date): Promise<OfferReportRow[]> {
  if (!ids.length) return [];
  const clickRows = await db
    .select({
      offerId: schema.clicks.offerId,
      clicks: sql<number>`count(*)::int`,
    })
    .from(schema.clicks)
    .where(
      and(
        inArray(schema.clicks.userId, ids),
        eq(schema.clicks.isInvalid, false),
        gte(schema.clicks.createdAt, from),
        lt(schema.clicks.createdAt, to)
      )
    )
    .groupBy(schema.clicks.offerId);

  const convRows = await db
    .select({
      offerId: schema.conversions.offerId,
      conversions: sql<number>`count(*)::int`,
    })
    .from(schema.conversions)
    .where(
      and(
        inArray(schema.conversions.userId, ids),
        gte(schema.conversions.createdAt, from),
        lt(schema.conversions.createdAt, to)
      )
    )
    .groupBy(schema.conversions.offerId);

  const earningRows = await db
    .select({
      offerId: schema.conversions.offerId,
      currency: schema.conversions.currency,
      total: sql<string>`coalesce(sum(${schema.earnings.amount}), 0)`,
    })
    .from(schema.earnings)
    .innerJoin(schema.conversions, eq(schema.conversions.id, schema.earnings.conversionId))
    .where(
      and(
        inArray(schema.earnings.userId, ids),
        eq(schema.earnings.status, "approved"),
        gte(schema.earnings.createdAt, from),
        lt(schema.earnings.createdAt, to)
      )
    )
    .groupBy(schema.conversions.offerId, schema.conversions.currency);

  const offerIds = Array.from(
    new Set([...clickRows.map((r) => r.offerId), ...convRows.map((r) => r.offerId), ...earningRows.map((r) => r.offerId)])
  );
  if (!offerIds.length) return [];
  const offers = await db
    .select({ id: schema.offers.id, name: schema.offers.name, currency: schema.offers.currency })
    .from(schema.offers)
    .where(inArray(schema.offers.id, offerIds));

  return offers.map((o) => ({
    offerId: o.id,
    offerName: o.name,
    currency: o.currency,
    clicks: clickRows.find((r) => r.offerId === o.id)?.clicks ?? 0,
    conversions: convRows.find((r) => r.offerId === o.id)?.conversions ?? 0,
    earnings: round2(num(earningRows.find((r) => r.offerId === o.id)?.total)),
  }));
}

export type AccountReportRow = {
  userId: string;
  name: string;
  role: string;
  clicks: number;
  conversions: number;
  earnings: number;
};

export async function accountReport(ids: string[], from: Date, to: Date): Promise<AccountReportRow[]> {
  if (!ids.length) return [];
  const clickRows = await db
    .select({ userId: schema.clicks.userId, clicks: sql<number>`count(*)::int` })
    .from(schema.clicks)
    .where(
      and(
        inArray(schema.clicks.userId, ids),
        eq(schema.clicks.isInvalid, false),
        gte(schema.clicks.createdAt, from),
        lt(schema.clicks.createdAt, to)
      )
    )
    .groupBy(schema.clicks.userId);
  const convRows = await db
    .select({ userId: schema.conversions.userId, conversions: sql<number>`count(*)::int` })
    .from(schema.conversions)
    .where(
      and(
        inArray(schema.conversions.userId, ids),
        gte(schema.conversions.createdAt, from),
        lt(schema.conversions.createdAt, to)
      )
    )
    .groupBy(schema.conversions.userId);
  const earnRows = await db
    .select({ userId: schema.earnings.userId, total: sql<string>`coalesce(sum(${schema.earnings.amount}), 0)` })
    .from(schema.earnings)
    .where(
      and(
        inArray(schema.earnings.userId, ids),
        eq(schema.earnings.status, "approved"),
        gte(schema.earnings.createdAt, from),
        lt(schema.earnings.createdAt, to)
      )
    )
    .groupBy(schema.earnings.userId);

  const users = await db
    .select({ id: schema.users.id, fullName: schema.users.fullName, role: schema.users.role })
    .from(schema.users)
    .where(inArray(schema.users.id, ids));

  return users
    .map((u) => ({
      userId: u.id,
      name: u.fullName,
      role: u.role,
      clicks: clickRows.find((r) => r.userId === u.id)?.clicks ?? 0,
      conversions: convRows.find((r) => r.userId === u.id)?.conversions ?? 0,
      earnings: round2(num(earnRows.find((r) => r.userId === u.id)?.total)),
    }))
    .sort((a, b) => b.earnings - a.earnings || b.clicks - a.clicks);
}

export type GeoReportRow = { country: string; clicks: number; conversions: number };

export async function geoReport(ids: string[], from: Date, to: Date): Promise<GeoReportRow[]> {
  if (!ids.length) return [];
  const clicks = await db
    .select({ country: schema.clicks.country, total: sql<number>`count(*)::int` })
    .from(schema.clicks)
    .where(
      and(
        inArray(schema.clicks.userId, ids),
        eq(schema.clicks.isInvalid, false),
        gte(schema.clicks.createdAt, from),
        lt(schema.clicks.createdAt, to)
      )
    )
    .groupBy(schema.clicks.country);
  const conversions = await db
    .select({ country: schema.conversions.country, total: sql<number>`count(*)::int` })
    .from(schema.conversions)
    .where(
      and(
        inArray(schema.conversions.userId, ids),
        gte(schema.conversions.createdAt, from),
        lt(schema.conversions.createdAt, to)
      )
    )
    .groupBy(schema.conversions.country);

  const keys = Array.from(new Set([...clicks.map((c) => c.country), ...conversions.map((c) => c.country)]));
  return keys
    .map((country) => ({
      country: country ?? "Unknown",
      clicks: clicks.find((c) => c.country === country)?.total ?? 0,
      conversions: conversions.find((c) => c.country === country)?.total ?? 0,
    }))
    .sort((a, b) => b.clicks - a.clicks);
}

export type DeviceReportRow = { device: string; clicks: number };

export async function deviceReport(ids: string[], from: Date, to: Date): Promise<DeviceReportRow[]> {
  if (!ids.length) return [];
  const rows = await db
    .select({ device: schema.clicks.device, total: sql<number>`count(*)::int` })
    .from(schema.clicks)
    .where(
      and(
        inArray(schema.clicks.userId, ids),
        eq(schema.clicks.isInvalid, false),
        gte(schema.clicks.createdAt, from),
        lt(schema.clicks.createdAt, to)
      )
    )
    .groupBy(schema.clicks.device);
  return rows.map((r) => ({ device: r.device ?? "unknown", clicks: r.total })).sort((a, b) => b.clicks - a.clicks);
}
