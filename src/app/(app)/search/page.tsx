import Link from "next/link";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { StatusBadge, EmptyState } from "@/components/ui/StatCard";
import { Search } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: { q?: string };
}) {
  const me = await requireAuth();
  const q = (searchParams.q ?? "").trim();
  const ids = await subtreeIds(me.id);

  if (!q) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold">Search</h1>
        <form action="/search" className="card flex gap-2">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input name="q" className="input pl-9" placeholder="Accounts, offers, links, tickets…" autoFocus />
          </div>
          <button className="btn-primary" type="submit">
            Search
          </button>
        </form>
        <div className="card text-center py-12 text-sm text-text-secondary">Enter a term to search your scope.</div>
      </div>
    );
  }

  const needle = `%${q}%`;

  const accounts = can(me.role, "accounts.view")
    ? await db
        .select({
          id: schema.users.id,
          fullName: schema.users.fullName,
          email: schema.users.email,
          role: schema.users.role,
          status: schema.users.status,
        })
        .from(schema.users)
        .where(
          and(
            inArray(schema.users.id, ids),
            or(
              ilike(schema.users.fullName, needle),
              ilike(schema.users.email, needle),
              ilike(schema.users.username, needle)
            )!
          )
        )
        .limit(10)
    : [];

  const assignedIds = (
    await db
      .selectDistinct({ offerId: schema.offerAssignments.offerId })
      .from(schema.offerAssignments)
      .where(inArray(schema.offerAssignments.userId, ids))
  ).map((r) => r.offerId);

  const offerScope = [inArray(schema.offers.createdById, ids), inArray(schema.offers.ownerScopeId, ids)];
  if (assignedIds.length) offerScope.push(inArray(schema.offers.id, assignedIds));

  const offers = await db
    .select({
      id: schema.offers.id,
      name: schema.offers.name,
      advertiser: schema.offers.advertiser,
      status: schema.offers.status,
    })
    .from(schema.offers)
    .where(and(or(...offerScope)!, or(ilike(schema.offers.name, needle), ilike(schema.offers.advertiser, needle))!))
    .limit(10);

  const links = await db
    .select({
      id: schema.shortLinks.id,
      code: schema.shortLinks.code,
      title: schema.shortLinks.title,
      active: schema.shortLinks.active,
      offerName: schema.offers.name,
    })
    .from(schema.shortLinks)
    .leftJoin(schema.offers, eq(schema.offers.id, schema.shortLinks.offerId))
    .where(
      and(
        inArray(schema.shortLinks.userId, ids),
        or(ilike(schema.shortLinks.code, needle), ilike(schema.shortLinks.title, needle), ilike(schema.offers.name, needle))!
      )
    )
    .limit(10);

  const ticketScope = can(me.role, "support.viewAll")
    ? inArray(schema.supportTickets.userId, ids)
    : eq(schema.supportTickets.userId, me.id);

  const tickets = await db
    .select({
      id: schema.supportTickets.id,
      subject: schema.supportTickets.subject,
      status: schema.supportTickets.status,
      category: schema.supportTickets.category,
      updatedAt: schema.supportTickets.updatedAt,
    })
    .from(schema.supportTickets)
    .where(and(ticketScope, or(ilike(schema.supportTickets.subject, needle), ilike(schema.supportTickets.category, needle))!))
    .orderBy(desc(schema.supportTickets.updatedAt))
    .limit(10);

  const total = accounts.length + offers.length + links.length + tickets.length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Search results</h1>
        <p className="text-sm text-text-secondary mt-1">
          {total} result{total === 1 ? "" : "s"} for “{q}” inside your scope.
        </p>
      </div>

      <form action="/search" className="card flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input name="q" defaultValue={q} className="input pl-9" />
        </div>
        <button className="btn-primary" type="submit">
          Search
        </button>
      </form>

      {total === 0 && <div className="card"><EmptyState title="Nothing matched" message="Try a different term or check your filters." /></div>}

      {accounts.length > 0 && (
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-3 border-b border-border font-semibold">Accounts</div>
          <div className="divide-y divide-border">
            {accounts.map((a) => (
              <Link key={a.id} href={`/accounts/${a.id}`} className="px-5 py-3 flex items-center justify-between hover:bg-[#fafafa]">
                <div>
                  <div className="text-sm font-medium">{a.fullName}</div>
                  <div className="text-xs text-text-secondary">{a.email} · <span className="capitalize">{a.role}</span></div>
                </div>
                <StatusBadge status={a.status} />
              </Link>
            ))}
          </div>
        </div>
      )}

      {offers.length > 0 && (
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-3 border-b border-border font-semibold">Offers</div>
          <div className="divide-y divide-border">
            {offers.map((o) => (
              <Link key={o.id} href={`/offers/${o.id}`} className="px-5 py-3 flex items-center justify-between hover:bg-[#fafafa]">
                <div>
                  <div className="text-sm font-medium">{o.name}</div>
                  <div className="text-xs text-text-secondary">{o.advertiser || "—"}</div>
                </div>
                <StatusBadge status={o.status} />
              </Link>
            ))}
          </div>
        </div>
      )}

      {links.length > 0 && (
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-3 border-b border-border font-semibold">Short links</div>
          <div className="divide-y divide-border">
            {links.map((l) => (
              <Link key={l.id} href="/shortener" className="px-5 py-3 flex items-center justify-between hover:bg-[#fafafa]">
                <div>
                  <div className="text-sm font-medium">{l.title || l.code}</div>
                  <div className="text-xs text-text-secondary">/go/{l.code} · {l.offerName || "no offer"}</div>
                </div>
                <StatusBadge status={l.active ? "active" : "disabled"} />
              </Link>
            ))}
          </div>
        </div>
      )}

      {tickets.length > 0 && (
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-3 border-b border-border font-semibold">Support tickets</div>
          <div className="divide-y divide-border">
            {tickets.map((t) => (
              <Link key={t.id} href={`/support/${t.id}`} className="px-5 py-3 flex items-center justify-between hover:bg-[#fafafa]">
                <div>
                  <div className="text-sm font-medium">{t.subject}</div>
                  <div className="text-xs text-text-secondary">{t.category} · {new Date(t.updatedAt).toLocaleString()}</div>
                </div>
                <StatusBadge status={t.status} />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
