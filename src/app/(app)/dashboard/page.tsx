import Link from "next/link";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { dashboardStats, dailySeries, reportUserIds } from "@/lib/reports";
import { formatMoney, formatNumber } from "@/lib/money";
import { StatCard, StatusBadge, EmptyState } from "@/components/ui/StatCard";
import { TrendChart } from "@/components/ui/TrendChart";
import { MousePointerClick, Users2, Receipt, Wallet, ArrowRight, Tag } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const me = await requireAuth();
  const ids = await reportUserIds(me);

  const to = new Date();
  const from = new Date(to.getTime() - 13 * 86400000);
  const series = await dailySeries(ids, from, new Date(to.getTime() + 86400000));
  const stats = await dashboardStats(ids);

  const recentConversions = ids.length
    ? await db
        .select({
          id: schema.conversions.id,
          status: schema.conversions.status,
          amount: schema.conversions.amount,
          currency: schema.conversions.currency,
          createdAt: schema.conversions.createdAt,
          offerName: schema.offers.name,
          userName: schema.users.fullName,
        })
        .from(schema.conversions)
        .innerJoin(schema.offers, eq(schema.offers.id, schema.conversions.offerId))
        .innerJoin(schema.users, eq(schema.users.id, schema.conversions.userId))
        .where(inArray(schema.conversions.userId, ids))
        .orderBy(desc(schema.conversions.createdAt))
        .limit(8)
    : [];

  const [pendingReview] = ids.length
    ? await db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.conversions)
        .where(and(inArray(schema.conversions.userId, ids), eq(schema.conversions.status, "pending")))
    : [{ count: 0 }];

  const [pendingWithdrawals] = ids.length
    ? await db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.withdrawals)
        .where(and(inArray(schema.withdrawals.userId, ids), eq(schema.withdrawals.status, "pending")))
    : [{ count: 0 }];

  const currency = "INR";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Welcome back 👋</h1>
          <p className="text-sm text-text-secondary mt-1">
            Live performance across {me.role === "owner" ? "the entire platform" : "your account tree"}.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/reports" className="btn-secondary">
            View reports
          </Link>
          <Link href="/offers" className="btn-primary">
            <Tag size={16} /> Browse offers
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Clicks"
          value={formatNumber(stats.clicks)}
          hint={`${formatNumber(stats.uniqueClicks)} unique`}
          icon={<MousePointerClick size={18} />}
        />
        <StatCard
          label="Conversions"
          value={formatNumber(stats.conversions)}
          hint={`${stats.conversionRate.toFixed(2)}% conversion rate`}
          icon={<Receipt size={18} />}
        />
        <StatCard
          label="Approved earnings"
          value={formatMoney(stats.finance.approvedEarnings, currency)}
          hint={`${formatMoney(stats.finance.pendingEarnings, currency)} pending`}
          icon={<Wallet size={18} />}
        />
        <StatCard
          label="Active offers"
          value={formatNumber(stats.activeOffers)}
          hint={`${formatNumber(pendingReview?.count ?? 0)} conversions to review`}
          icon={<Users2 size={18} />}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold">Clicks · last 14 days</h2>
              <p className="text-xs text-text-secondary mt-0.5">Invalid and duplicate traffic is excluded.</p>
            </div>
            <Link href="/reports" className="text-xs text-primary inline-flex items-center gap-1">
              Details <ArrowRight size={12} />
            </Link>
          </div>
          <TrendChart points={series} metric="clicks" kind="bar" />
        </div>

        <div className="card">
          <h2 className="font-semibold mb-4">Needs attention</h2>
          <div className="space-y-3 text-sm">
            <Link href="/conversions?status=pending" className="flex items-center justify-between rounded-xl bg-[#fafafa] px-4 py-3 hover:bg-white border border-transparent hover:border-border">
              <span>Pending conversions</span>
              <span className="font-bold">{formatNumber(pendingReview?.count ?? 0)}</span>
            </Link>
            <Link href="/withdrawals?status=pending" className="flex items-center justify-between rounded-xl bg-[#fafafa] px-4 py-3 hover:bg-white border border-transparent hover:border-border">
              <span>Pending withdrawals</span>
              <span className="font-bold">{formatNumber(pendingWithdrawals?.count ?? 0)}</span>
            </Link>
            <Link href="/notifications" className="flex items-center justify-between rounded-xl bg-[#fafafa] px-4 py-3 hover:bg-white border border-transparent hover:border-border">
              <span>Notifications</span>
              <span className="font-bold">Inbox</span>
            </Link>
            {can(me.role, "accounts.view") && (
              <Link href="/accounts" className="flex items-center justify-between rounded-xl bg-[#fafafa] px-4 py-3 hover:bg-white border border-transparent hover:border-border">
                <span>Manage accounts</span>
                <span className="font-bold">Open</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card xl:col-span-2 p-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="font-semibold">Recent conversions</h2>
            <Link href="/conversions" className="text-xs text-primary inline-flex items-center gap-1">
              View all <ArrowRight size={12} />
            </Link>
          </div>
          {recentConversions.length === 0 ? (
            <EmptyState title="No conversions yet" message="Conversions from your postback URL will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#fafafa] text-text-secondary">
                  <tr>
                    <th className="text-left px-5 py-2.5 font-medium">Offer</th>
                    <th className="text-left px-5 py-2.5 font-medium">Account</th>
                    <th className="text-left px-5 py-2.5 font-medium">Status</th>
                    <th className="text-right px-5 py-2.5 font-medium">Payout</th>
                  </tr>
                </thead>
                <tbody>
                  {recentConversions.map((c) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-5 py-3 font-medium max-w-[220px] truncate">{c.offerName}</td>
                      <td className="px-5 py-3 text-text-secondary">{c.userName}</td>
                      <td className="px-5 py-3">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="px-5 py-3 text-right font-semibold">
                        {formatMoney(c.amount, c.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="font-semibold mb-4">Conversions · last 14 days</h2>
          <TrendChart points={series} metric="conversions" kind="line" />
          <div className="mt-4 text-xs text-text-secondary">
            Approval rate and earnings are based on real, recorded data only.
          </div>
        </div>
      </div>
    </div>
  );
}
