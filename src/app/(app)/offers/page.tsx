import Link from "next/link";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { can } from "@/lib/permissions/capabilities";
import { CreateOfferModal } from "@/components/offers/CreateOfferModal";
import { StatusBadge, EmptyState } from "@/components/ui/StatCard";
import { formatMoney, formatNumber } from "@/lib/money";
import { Search, ShieldCheck, Tag } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function OffersPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string };
}) {
  const me = await requireAuth();
  const ids = await subtreeIds(me.id);
  const q = searchParams.q?.trim();
  const status = searchParams.status;

  const assigned = await db
    .select({ offerId: schema.offerAssignments.offerId, payout: schema.offerAssignments.payout })
    .from(schema.offerAssignments)
    .where(and(inArray(schema.offerAssignments.userId, ids), eq(schema.offerAssignments.active, true)));

  const scopeParts = [
    inArray(schema.offers.createdById, ids),
    inArray(schema.offers.ownerScopeId, ids),
  ];
  const assignedIds = Array.from(new Set(assigned.map((a) => a.offerId)));
  if (assignedIds.length) scopeParts.push(inArray(schema.offers.id, assignedIds));

  const conditions = [or(...scopeParts)!];
  if (status) conditions.push(eq(schema.offers.status, status as any));
  if (q) {
    conditions.push(or(ilike(schema.offers.name, `%${q}%`), ilike(schema.offers.advertiser, `%${q}%`))!);
  }
  const where = and(...conditions);

  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(schema.offers).where(where);
  const offers = await db.select().from(schema.offers).where(where).orderBy(desc(schema.offers.createdAt)).limit(200);

  const myAssignment = new Map<string, string>();
  for (const a of assigned) {
    const existing = myAssignment.get(a.offerId);
    if (!existing || Number(a.payout) > Number(existing)) myAssignment.set(a.offerId, a.payout);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Offers</h1>
          <p className="text-sm text-text-secondary mt-1">
            Browse offers available to your hierarchy, create new ones, and manage downstream payouts.
          </p>
        </div>
        {can(me.role, "offers.create") && <CreateOfferModal />}
      </div>

      <form className="card flex flex-wrap items-end gap-3" action="/offers">
        <div className="flex-1 min-w-[220px]">
          <label className="label">Search</label>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input name="q" defaultValue={q ?? ""} className="input pl-9" placeholder="Offer or advertiser" />
          </div>
        </div>
        <div>
          <label className="label">Status</label>
          <select name="status" defaultValue={status ?? ""} className="input">
            <option value="">All statuses</option>
            {["active", "pending", "paused", "draft", "rejected", "archived"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-primary" type="submit">
          Filter
        </button>
        <Link href="/offers" className="btn-secondary">
          Reset
        </Link>
      </form>

      <div className="card p-0 overflow-hidden">
        <div className="px-5 py-3 border-b border-border text-sm text-text-secondary">{formatNumber(total)} offers</div>
        {offers.length === 0 ? (
          <EmptyState
            title="No offers yet"
            message={can(me.role, "offers.create") ? "Create your first offer to start tracking traffic." : "No offers have been assigned to you yet."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">#</th>
                  <th className="text-left px-5 py-3 font-medium">Offer</th>
                  <th className="text-left px-5 py-3 font-medium">Advertiser</th>
                  <th className="text-right px-5 py-3 font-medium">Original payout</th>
                  <th className="text-right px-5 py-3 font-medium">Your payout</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-right px-5 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o.id} className="border-t border-border hover:bg-[#fafafa]">
                    <td className="px-5 py-3 text-text-secondary">#{o.offerNumber}</td>
                    <td className="px-5 py-3">
                      <div className="font-medium flex items-center gap-2">
                        <Tag size={14} className="text-text-secondary" /> {o.name}
                      </div>
                      <div className="text-xs text-text-secondary mt-0.5">
                        {o.network || o.category || "—"}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-text-secondary">{o.advertiser || "—"}</td>
                    <td className="px-5 py-3 text-right">{formatMoney(o.originalPayout, o.currency)}</td>
                    <td className="px-5 py-3 text-right font-semibold text-primary">
                      {myAssignment.has(o.id) ? formatMoney(myAssignment.get(o.id), o.currency) : "—"}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/offers/${o.id}`} className="text-primary text-sm font-medium inline-flex items-center gap-1">
                        Open <ShieldCheck size={13} />
                      </Link>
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
