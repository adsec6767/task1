import Link from "next/link";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { EmptyState } from "@/components/ui/StatCard";

export const dynamic = "force-dynamic";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: { action?: string; from?: string; to?: string; page?: string };
}) {
  const me = await requireAuth();
  if (!can(me.role, "audit.view")) {
    return (
      <div className="card text-center py-16">
        <div className="font-semibold">Audit logs are not available for your role.</div>
        <Link href="/dashboard" className="text-primary text-sm mt-2 inline-block">
          Back to dashboard
        </Link>
      </div>
    );
  }

  const page = Math.max(1, Number(searchParams.page ?? 1));
  const pageSize = 40;
  const ids = me.role === "owner" ? null : await subtreeIds(me.id);

  const conditions = [];
  if (ids) conditions.push(inArray(schema.auditLogs.actorId, ids));
  if (searchParams.action) conditions.push(eq(schema.auditLogs.action, searchParams.action));
  if (searchParams.from) conditions.push(gte(schema.auditLogs.createdAt, new Date(searchParams.from)));
  if (searchParams.to) conditions.push(lte(schema.auditLogs.createdAt, new Date(`${searchParams.to}T23:59:59`)));
  const where = conditions.length ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.auditLogs)
    .where(where);

  const rows = await db
    .select({
      id: schema.auditLogs.id,
      action: schema.auditLogs.action,
      targetType: schema.auditLogs.targetType,
      targetId: schema.auditLogs.targetId,
      context: schema.auditLogs.context,
      status: schema.auditLogs.status,
      createdAt: schema.auditLogs.createdAt,
      actorName: schema.users.fullName,
      actorRole: schema.users.role,
    })
    .from(schema.auditLogs)
    .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
    .where(where)
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const qs = (p: number) => {
    const params = new URLSearchParams();
    if (searchParams.action) params.set("action", searchParams.action);
    if (searchParams.from) params.set("from", searchParams.from);
    if (searchParams.to) params.set("to", searchParams.to);
    params.set("page", String(p));
    return `/audit?${params.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Audit logs</h1>
        <p className="text-sm text-text-secondary mt-1">Immutable record of sensitive actions in your scope.</p>
      </div>

      <form className="card flex flex-wrap items-end gap-3" action="/audit">
        <div className="min-w-[200px]">
          <label className="label">Action</label>
          <input name="action" defaultValue={searchParams.action ?? ""} className="input" placeholder="e.g. account.create" />
        </div>
        <div>
          <label className="label">From</label>
          <input type="date" name="from" defaultValue={searchParams.from ?? ""} className="input" />
        </div>
        <div>
          <label className="label">To</label>
          <input type="date" name="to" defaultValue={searchParams.to ?? ""} className="input" />
        </div>
        <button className="btn-primary" type="submit">
          Filter
        </button>
        <Link href="/audit" className="btn-secondary">
          Reset
        </Link>
        <span className="text-sm text-text-secondary ml-auto">{total} entries</span>
      </form>

      <div className="card p-0 overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState title="No audit entries found" message="Actions you take will be recorded here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">When</th>
                  <th className="text-left px-5 py-3 font-medium">Actor</th>
                  <th className="text-left px-5 py-3 font-medium">Action</th>
                  <th className="text-left px-5 py-3 font-medium">Target</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Context</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-border align-top">
                    <td className="px-5 py-3 text-text-secondary whitespace-nowrap">{new Date(r.createdAt).toLocaleString()}</td>
                    <td className="px-5 py-3">
                      {r.actorName || "System"}
                      {r.actorRole && <div className="text-xs text-text-secondary capitalize">{r.actorRole}</div>}
                    </td>
                    <td className="px-5 py-3 font-medium">{r.action}</td>
                    <td className="px-5 py-3 text-text-secondary">
                      {r.targetType || "—"}
                      {r.targetId && <div className="text-xs font-mono">{r.targetId.slice(0, 8)}…</div>}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex px-2 py-1 rounded-md text-xs font-semibold ${r.status === "success" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 max-w-[280px]">
                      {r.context ? (
                        <details>
                          <summary className="cursor-pointer text-xs text-primary">View</summary>
                          <pre className="text-[10px] bg-[#fafafa] rounded-md p-2 mt-1 overflow-x-auto">
                            {JSON.stringify(r.context, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between">
          {page > 1 ? (
            <Link href={qs(page - 1)} className="btn-secondary">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-text-secondary">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={qs(page + 1)} className="btn-secondary">
              Next
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}
    </div>
  );
}
