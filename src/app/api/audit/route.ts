export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { errorResponse, json } from "@/lib/api/errors";

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "audit.view")) throw new HttpError(403, "You cannot view audit logs");
    const ids = me.role === "owner" ? null : await subtreeIds(me.id);
    const action = req.nextUrl.searchParams.get("action");
    const from = req.nextUrl.searchParams.get("from");
    const to = req.nextUrl.searchParams.get("to");
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(10, Number(req.nextUrl.searchParams.get("pageSize") ?? 30)));

    const conditions = [];
    if (ids) conditions.push(inArray(schema.auditLogs.actorId, ids));
    if (action) conditions.push(eq(schema.auditLogs.action, action));
    if (from) conditions.push(gte(schema.auditLogs.createdAt, new Date(from)));
    if (to) conditions.push(lte(schema.auditLogs.createdAt, new Date(to)));
    const where = conditions.length ? and(...conditions) : undefined;

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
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
        actorId: schema.auditLogs.actorId,
        actorName: schema.users.fullName,
        actorRole: schema.users.role,
      })
      .from(schema.auditLogs)
      .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
      .where(where)
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return json({ logs: rows, pagination: { page, pageSize, total: count, pages: Math.max(1, Math.ceil(count / pageSize)) } });
  } catch (e) {
    return errorResponse(e);
  }
}
