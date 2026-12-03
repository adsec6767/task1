import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { canAccessUser, subtreeIds } from "@/lib/permissions/hierarchy";
import { ROLE_RANK } from "@/lib/permissions/roles";
import { financeSummary } from "@/lib/finance";
import { formatMoney, formatNumber } from "@/lib/money";
import { StatusBadge, StatCard, EmptyState } from "@/components/ui/StatCard";
import { AccountActions } from "@/components/accounts/AccountActions";
import { MousePointerClick, Receipt, Wallet, Tag } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AccountDetailPage({ params }: { params: { id: string } }) {
  const me = await requireAuth();
  if (!(await canAccessUser(me.id, params.id))) notFound();

  const [account] = await db.select().from(schema.users).where(eq(schema.users.id, params.id)).limit(1);
  if (!account) notFound();
  if (account.role === "owner" && me.id !== account.id) notFound();

  const ids = await subtreeIds(account.id);

  const [clickStats] = await db
    .select({
      clicks: sql<number>`count(*) filter (where ${schema.clicks.isInvalid} = false)::int`,
      uniqueClicks: sql<number>`count(*) filter (where ${schema.clicks.isInvalid} = false and ${schema.clicks.isUnique} = true)::int`,
    })
    .from(schema.clicks)
    .where(inArray(schema.clicks.userId, ids));

  const [conversionStats] = await db
    .select({
      conversions: sql<number>`count(*)::int`,
      approved: sql<number>`count(*) filter (where ${schema.conversions.status} = 'approved')::int`,
    })
    .from(schema.conversions)
    .where(inArray(schema.conversions.userId, ids));

  const finance = await financeSummary(ids);

  const children = await db
    .select({
      id: schema.users.id,
      fullName: schema.users.fullName,
      role: schema.users.role,
      status: schema.users.status,
      email: schema.users.email,
    })
    .from(schema.users)
    .where(eq(schema.users.parentId, account.id))
    .orderBy(schema.users.createdAt);

  const [parent] = account.parentId
    ? await db
        .select({ id: schema.users.id, fullName: schema.users.fullName, role: schema.users.role })
        .from(schema.users)
        .where(eq(schema.users.id, account.parentId))
        .limit(1)
    : [];

  const assignments = await db
    .select({
      id: schema.offerAssignments.id,
      offerId: schema.offers.id,
      offerName: schema.offers.name,
      payout: schema.offerAssignments.payout,
      maxDownstreamPayout: schema.offerAssignments.maxDownstreamPayout,
      active: schema.offerAssignments.active,
      offerStatus: schema.offers.status,
      currency: schema.offers.currency,
    })
    .from(schema.offerAssignments)
    .innerJoin(schema.offers, eq(schema.offers.id, schema.offerAssignments.offerId))
    .where(eq(schema.offerAssignments.userId, account.id))
    .orderBy(desc(schema.offerAssignments.createdAt))
    .limit(30);

  const recentAudit = await db
    .select({
      id: schema.auditLogs.id,
      action: schema.auditLogs.action,
      status: schema.auditLogs.status,
      context: schema.auditLogs.context,
      createdAt: schema.auditLogs.createdAt,
      actorId: schema.auditLogs.actorId,
    })
    .from(schema.auditLogs)
    .where(or(eq(schema.auditLogs.targetId, account.id), eq(schema.auditLogs.actorId, account.id)))
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(15);

  const canManage =
    me.id !== account.id &&
    account.role !== "owner" &&
    ROLE_RANK[account.role] < ROLE_RANK[me.role];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/accounts" className="text-xs text-primary">
            ← Back to accounts
          </Link>
          <h1 className="text-2xl font-bold mt-1">{account.fullName}</h1>
          <div className="text-sm text-text-secondary mt-1 flex flex-wrap items-center gap-2">
            <span className="capitalize">{account.role}</span>
            <span>·</span>
            <span>{account.email}</span>
            <span>·</span>
            <StatusBadge status={account.status} />
          </div>
        </div>
        <AccountActions
          account={{
            id: account.id,
            fullName: account.fullName,
            role: account.role,
            status: account.status,
            whatsapp: account.whatsapp,
            company: account.company,
            notes: account.notes,
          }}
          canManage={canManage}
          isSelf={me.id === account.id}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Clicks" value={formatNumber(clickStats?.clicks ?? 0)} hint={`${formatNumber(clickStats?.uniqueClicks ?? 0)} unique`} icon={<MousePointerClick size={18} />} />
        <StatCard label="Conversions" value={formatNumber(conversionStats?.conversions ?? 0)} hint={`${formatNumber(conversionStats?.approved ?? 0)} approved`} icon={<Receipt size={18} />} />
        <StatCard label="Approved earnings" value={formatMoney(finance.approvedEarnings)} hint={`${formatMoney(finance.pendingEarnings)} pending`} icon={<Wallet size={18} />} />
        <StatCard label="Available balance" value={formatMoney(finance.availableBalance)} hint={`${formatMoney(finance.paidAmount)} paid out`} icon={<Tag size={18} />} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card">
          <h2 className="font-semibold mb-3">Account details</h2>
          <dl className="text-sm space-y-2">
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">Username</dt>
              <dd className="font-medium">{account.username}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">Parent</dt>
              <dd className="font-medium">
                {parent ? (
                  <Link href={`/accounts/${parent.id}`} className="text-primary">
                    {parent.fullName}
                  </Link>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">WhatsApp</dt>
              <dd className="font-medium">{account.whatsapp || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">Company</dt>
              <dd className="font-medium">{account.company || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">Last login</dt>
              <dd className="font-medium">{account.lastLoginAt ? new Date(account.lastLoginAt).toLocaleString() : "Never"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">Joined</dt>
              <dd className="font-medium">{new Date(account.createdAt).toLocaleDateString()}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">Subtree size</dt>
              <dd className="font-medium">{formatNumber(ids.length)}</dd>
            </div>
          </dl>
          {account.notes && (
            <div className="mt-4 text-xs text-text-secondary bg-[#fafafa] rounded-xl p-3 whitespace-pre-wrap">
              {account.notes}
            </div>
          )}
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Direct children</h2>
            <span className="text-xs text-text-secondary">{children.length}</span>
          </div>
          {children.length === 0 ? (
            <div className="text-sm text-text-secondary py-6 text-center">No direct child accounts.</div>
          ) : (
            <div className="space-y-2">
              {children.map((c) => (
                <Link
                  key={c.id}
                  href={`/accounts/${c.id}`}
                  className="flex items-center justify-between rounded-xl border border-border px-3 py-2 hover:bg-[#fafafa]"
                >
                  <div>
                    <div className="text-sm font-medium">{c.fullName}</div>
                    <div className="text-xs text-text-secondary capitalize">
                      {c.role} · {c.status}
                    </div>
                  </div>
                  <span className="text-xs text-primary">Open</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="font-semibold mb-3">Recent activity</h2>
          {recentAudit.length === 0 ? (
            <div className="text-sm text-text-secondary py-6 text-center">No audit entries yet.</div>
          ) : (
            <div className="space-y-2">
              {recentAudit.map((a) => (
                <div key={a.id} className="text-sm border-b border-border last:border-0 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{a.action.replace(/_/g, " ")}</span>
                    <StatusBadge status={a.status} />
                  </div>
                  <div className="text-xs text-text-secondary mt-0.5">
                    {new Date(a.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="font-semibold">Offer assignments</h2>
        </div>
        {assignments.length === 0 ? (
          <EmptyState title="No offers assigned" message="Assign offers from the offer detail page." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Offer</th>
                  <th className="text-left px-5 py-3 font-medium">Offer status</th>
                  <th className="text-right px-5 py-3 font-medium">Payout</th>
                  <th className="text-right px-5 py-3 font-medium">Max downstream</th>
                  <th className="text-left px-5 py-3 font-medium">Assignment</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="px-5 py-3 font-medium">
                      <Link href={`/offers/${a.offerId}`} className="text-primary">
                        {a.offerName}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={a.offerStatus} />
                    </td>
                    <td className="px-5 py-3 text-right">{formatMoney(a.payout, a.currency)}</td>
                    <td className="px-5 py-3 text-right">{formatMoney(a.maxDownstreamPayout, a.currency)}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={a.active ? "active" : "disabled"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
