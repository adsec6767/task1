import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { canManageOffer, getOffer } from "@/lib/permissions/scope";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { ROLE_RANK } from "@/lib/permissions/roles";
import { getPrimaryDomain } from "@/lib/settings";
import { formatMoney, formatNumber } from "@/lib/money";
import { StatusBadge, StatCard, EmptyState } from "@/components/ui/StatCard";
import { OfferDetailClient } from "@/components/offers/OfferDetailClient";
import { MousePointerClick, Receipt, Wallet } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function OfferDetailPage({ params }: { params: { id: string } }) {
  const me = await requireAuth();
  const offer = await getOffer(params.id);
  if (!offer) notFound();

  const ids = await subtreeIds(me.id);
  const inScope = me.role === "owner" || ids.includes(offer.createdById) || ids.includes(offer.ownerScopeId);

  let assignedToMe = false;
  const [myAssignment] = await db
    .select({ id: schema.offerAssignments.id })
    .from(schema.offerAssignments)
    .where(and(eq(schema.offerAssignments.offerId, offer.id), eq(schema.offerAssignments.userId, me.id)))
    .limit(1);
  assignedToMe = Boolean(myAssignment);
  if (!inScope && !assignedToMe) notFound();

  const canEdit = await canManageOffer(me, offer);
  const canApprove = can(me.role, "offers.approve");
  const canAssign = can(me.role, "offers.assign");
  const canArchive = can(me.role, "offers.archive");

  const assignmentRows = await db
    .select({
      id: schema.offerAssignments.id,
      userId: schema.users.id,
      userName: schema.users.fullName,
      userRole: schema.users.role,
      payout: schema.offerAssignments.payout,
      maxDownstreamPayout: schema.offerAssignments.maxDownstreamPayout,
      cutbackClickPct: schema.offerAssignments.cutbackClickPct,
      cutbackConvPct: schema.offerAssignments.cutbackConvPct,
      cutbackClickFixed: schema.offerAssignments.cutbackClickFixed,
      cutbackConvFixed: schema.offerAssignments.cutbackConvFixed,
      active: schema.offerAssignments.active,
    })
    .from(schema.offerAssignments)
    .innerJoin(schema.users, eq(schema.users.id, schema.offerAssignments.userId))
    .where(and(eq(schema.offerAssignments.offerId, offer.id), inArray(schema.offerAssignments.userId, ids)))
    .orderBy(schema.offerAssignments.createdAt);

  const accounts = (
    await db
      .select({ id: schema.users.id, fullName: schema.users.fullName, role: schema.users.role, status: schema.users.status })
      .from(schema.users)
      .where(inArray(schema.users.id, ids))
      .orderBy(schema.users.fullName)
  ).filter(
    (u) =>
      u.id !== me.id &&
      u.status === "active" &&
      ROLE_RANK[u.role] < ROLE_RANK[me.role]
  );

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

  const [earningStats] = await db
    .select({ total: sql<string>`coalesce(sum(${schema.earnings.amount}), 0)` })
    .from(schema.earnings)
    .where(and(eq(schema.earnings.status, "approved"), inArray(schema.earnings.userId, ids)));

  const payoutHistory = canAssign
    ? await db
        .select()
        .from(schema.payoutHistory)
        .where(eq(schema.payoutHistory.offerId, offer.id))
        .orderBy(desc(schema.payoutHistory.createdAt))
        .limit(20)
    : [];

  const cutbackHistory = canAssign
    ? await db
        .select()
        .from(schema.cutbackHistory)
        .where(eq(schema.cutbackHistory.offerId, offer.id))
        .orderBy(desc(schema.cutbackHistory.createdAt))
        .limit(20)
    : [];

  const domain = await getPrimaryDomain();
  const h = headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (process.env.NODE_ENV === "production" ? "https" : "http");
  const baseUrl = domain?.baseUrl ?? `${proto}://${host}`;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/offers" className="text-xs text-primary">
          ← Back to offers
        </Link>
        <div className="flex flex-wrap items-center gap-3 mt-1">
          <h1 className="text-2xl font-bold">
            #{offer.offerNumber} · {offer.name}
          </h1>
          <StatusBadge status={offer.status} />
          {offer.autoApprove && <span className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded-md font-semibold">Auto-approve</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Clicks" value={formatNumber(clickStats?.clicks ?? 0)} hint={`${formatNumber(clickStats?.uniqueClicks ?? 0)} unique`} icon={<MousePointerClick size={18} />} />
        <StatCard label="Conversions" value={formatNumber(convStats?.conversions ?? 0)} hint={`${formatNumber(convStats?.approved ?? 0)} approved`} icon={<Receipt size={18} />} />
        <StatCard label="Approved earnings" value={formatMoney(earningStats?.total, offer.currency)} hint="From approved conversions" icon={<Wallet size={18} />} />
      </div>

      <OfferDetailClient
        offer={{
          id: offer.id,
          offerNumber: offer.offerNumber,
          name: offer.name,
          advertiser: offer.advertiser,
          network: offer.network,
          originalUrl: offer.originalUrl,
          trackingUrl: offer.trackingUrl,
          postbackUrl: offer.postbackUrl,
          postbackSecret: canEdit ? offer.postbackSecret : undefined,
          originalPayout: offer.originalPayout,
          currency: offer.currency,
          countries: offer.countries ?? [],
          category: offer.category,
          description: offer.description,
          allowedTraffic: offer.allowedTraffic ?? [],
          restrictions: offer.restrictions,
          status: offer.status,
          autoApprove: offer.autoApprove,
        }}
        assignments={assignmentRows}
        accounts={accounts}
        permissions={{ canEdit, canApprove, canAssign, canArchive }}
        baseUrl={baseUrl}
      />

      {canAssign && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="card p-0 overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <h2 className="font-semibold">Payout history</h2>
            </div>
            {payoutHistory.length === 0 ? (
              <EmptyState title="No payout changes yet" />
            ) : (
              <div className="divide-y divide-border text-sm">
                {payoutHistory.map((h) => (
                  <div key={h.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium">
                        {formatMoney(h.oldPayout ?? 0, offer.currency)} → {formatMoney(h.newPayout, offer.currency)}
                      </div>
                      <div className="text-xs text-text-secondary mt-0.5">
                        Max downstream {formatMoney(h.newMaxDownstream, offer.currency)}
                      </div>
                    </div>
                    <div className="text-xs text-text-secondary text-right">
                      {new Date(h.createdAt).toLocaleString()}
                      {h.reason && <div className="max-w-[180px] truncate">{h.reason}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-0 overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <h2 className="font-semibold">Cutback history</h2>
            </div>
            {cutbackHistory.length === 0 ? (
              <EmptyState title="No cutbacks recorded yet" />
            ) : (
              <div className="divide-y divide-border text-sm">
                {cutbackHistory.map((h) => (
                  <div key={h.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium">
                        Click {h.clickPct}% / Conv {h.convPct}%
                      </div>
                      <div className="text-xs text-text-secondary mt-0.5">
                        Fixed: {formatMoney(h.clickFixed, offer.currency)} / {formatMoney(h.convFixed, offer.currency)}
                      </div>
                    </div>
                    <div className="text-xs text-text-secondary text-right">
                      {new Date(h.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
