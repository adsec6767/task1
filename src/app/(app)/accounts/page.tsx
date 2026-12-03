import Link from "next/link";
import { and, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { can } from "@/lib/permissions/capabilities";
import { CreateAccountModal } from "@/components/accounts/CreateAccountModal";
import { StatusBadge, EmptyState } from "@/components/ui/StatCard";
import { formatNumber } from "@/lib/money";
import { Search } from "lucide-react";

export const dynamic = "force-dynamic";

const ROLE_ORDER = ["owner", "admin", "employee", "publisher", "affiliate"] as const;

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: { role?: string; status?: string; q?: string };
}) {
  const me = await requireAuth();
  const ids = await subtreeIds(me.id);

  const q = searchParams.q?.trim();
  const role = searchParams.role;
  const status = searchParams.status;

  const conditions = [inArray(schema.users.id, ids)];
  if (role && (ROLE_ORDER as readonly string[]).includes(role)) {
    conditions.push(eq(schema.users.role, role as any));
  }
  if (status && ["active", "suspended", "archived"].includes(status)) {
    conditions.push(eq(schema.users.status, status as any));
  }
  if (q) {
    conditions.push(
      or(
        ilike(schema.users.fullName, `%${q}%`),
        ilike(schema.users.email, `%${q}%`),
        ilike(schema.users.username, `%${q}%`)
      )!
    );
  }
  const where = and(...conditions);

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.users)
    .where(where);

  const accounts = await db
    .select({
      id: schema.users.id,
      fullName: schema.users.fullName,
      username: schema.users.username,
      email: schema.users.email,
      role: schema.users.role,
      status: schema.users.status,
      whatsapp: schema.users.whatsapp,
      company: schema.users.company,
      lastLoginAt: schema.users.lastLoginAt,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .where(where)
    .orderBy(schema.users.role, schema.users.createdAt)
    .limit(200);

  const roleCounts = await db
    .select({ role: schema.users.role, count: sql<number>`count(*)::int` })
    .from(schema.users)
    .where(inArray(schema.users.id, ids))
    .groupBy(schema.users.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Accounts</h1>
          <p className="text-sm text-text-secondary mt-1">
            Manage the accounts inside your hierarchy. You can only see and act on your own subtree.
          </p>
        </div>
        {can(me.role, "accounts.create") && (
          <CreateAccountModal me={{ id: me.id, fullName: "Me", role: me.role }} />
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {ROLE_ORDER.map((r) => (
          <Link
            key={r}
            href={`/accounts?role=${r}`}
            className={`card py-3 ${role === r ? "ring-2 ring-primary/40" : ""}`}
          >
            <div className="text-xs uppercase tracking-wide text-text-secondary">{r}</div>
            <div className="text-xl font-bold mt-1">
              {formatNumber(roleCounts.find((c) => c.role === r)?.count ?? 0)}
            </div>
          </Link>
        ))}
      </div>

      <form className="card flex flex-wrap items-end gap-3" action="/accounts">
        <div className="flex-1 min-w-[200px]">
          <label className="label">Search</label>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input name="q" defaultValue={q ?? ""} className="input pl-9" placeholder="Name, email or username" />
          </div>
        </div>
        <div>
          <label className="label">Role</label>
          <select name="role" defaultValue={role ?? ""} className="input">
            <option value="">All roles</option>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Status</label>
          <select name="status" defaultValue={status ?? ""} className="input">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <button className="btn-primary" type="submit">
          Filter
        </button>
        <Link href="/accounts" className="btn-secondary">
          Reset
        </Link>
      </form>

      <div className="card p-0 overflow-hidden">
        <div className="px-5 py-3 border-b border-border text-sm text-text-secondary">
          {formatNumber(total)} account{total === 1 ? "" : "s"}
        </div>
        {accounts.length === 0 ? (
          <EmptyState title="No accounts found" message="Try changing the filters or create a new account." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Name</th>
                  <th className="text-left px-5 py-3 font-medium">Role</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Company</th>
                  <th className="text-left px-5 py-3 font-medium">Last login</th>
                  <th className="text-right px-5 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="border-t border-border hover:bg-[#fafafa]">
                    <td className="px-5 py-3">
                      <div className="font-medium">{a.fullName}</div>
                      <div className="text-xs text-text-secondary">{a.email}</div>
                    </td>
                    <td className="px-5 py-3 capitalize">{a.role}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="px-5 py-3 text-text-secondary">{a.company || "—"}</td>
                    <td className="px-5 py-3 text-text-secondary">
                      {a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleString() : "Never"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/accounts/${a.id}`} className="text-primary text-sm font-medium">
                        Open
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
