export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq, inArray, or, and, ilike, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { hashPassword } from "@/lib/auth/password";
import { assertCanCreateRole, subtreeIds, canAccessUser } from "@/lib/permissions/hierarchy";
import { CreateAccountSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { notify } from "@/lib/notifications";

/** List accounts within the caller's subtree. */
export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    const ids = await subtreeIds(me.id);

    const roleFilter = req.nextUrl.searchParams.get("role");
    const statusFilter = req.nextUrl.searchParams.get("status");
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.nextUrl.searchParams.get("pageSize") ?? 20)));

    const conditions = [inArray(schema.users.id, ids)];
    if (roleFilter) conditions.push(eq(schema.users.role, roleFilter as any));
    if (statusFilter) conditions.push(eq(schema.users.status, statusFilter as any));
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
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.users)
      .where(where);

    const rows = await db
      .select({
        id: schema.users.id,
        fullName: schema.users.fullName,
        username: schema.users.username,
        email: schema.users.email,
        role: schema.users.role,
        status: schema.users.status,
        parentId: schema.users.parentId,
        whatsapp: schema.users.whatsapp,
        company: schema.users.company,
        lastLoginAt: schema.users.lastLoginAt,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .where(where)
      .orderBy(schema.users.role, schema.users.createdAt)
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return json({
      accounts: rows,
      pagination: { page, pageSize, total: count, pages: Math.max(1, Math.ceil(count / pageSize)) },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Create a new account (hierarchy + matrix enforced). */
export async function POST(req: NextRequest) {
  try {
    const me = await requireAuth();
    const body = CreateAccountSchema.parse(await req.json());

    assertCanCreateRole(me.role, body.role);

    if (!(await canAccessUser(me.id, body.parentId))) {
      await audit({
        actorId: me.id,
        action: "account.create.denied",
        context: { reason: "parent_outside_subtree", parentId: body.parentId },
        status: "failure",
      });
      throw new HttpError(403, "Parent outside your hierarchy");
    }

    const [parent] = await db
      .select({ role: schema.users.role, status: schema.users.status, fullName: schema.users.fullName })
      .from(schema.users)
      .where(eq(schema.users.id, body.parentId))
      .limit(1);
    if (!parent) throw new HttpError(404, "Parent not found");
    if (parent.status !== "active") throw new HttpError(403, "Parent account not active");
    assertCanCreateRole(parent.role, body.role);

    const email = body.email.toLowerCase();
    const username = body.username.toLowerCase();

    const dupe = await db
      .select({ id: schema.users.id, email: schema.users.email, username: schema.users.username })
      .from(schema.users)
      .where(or(eq(schema.users.email, email), eq(schema.users.username, username)))
      .limit(1);
    if (dupe.length) {
      const conflict = dupe[0].email === email ? "Email" : "Username";
      throw new HttpError(409, `${conflict} already in use`);
    }

    const hash = await hashPassword(body.password);
    const [created] = await db
      .insert(schema.users)
      .values({
        fullName: body.fullName,
        username,
        email,
        passwordHash: hash,
        role: body.role,
        status: "active",
        parentId: body.parentId,
        createdById: me.id,
        whatsapp: body.whatsapp ?? null,
        company: body.company ?? null,
        notes: body.notes ?? null,
      })
      .returning({
        id: schema.users.id,
        email: schema.users.email,
        role: schema.users.role,
        fullName: schema.users.fullName,
      });

    await audit({
      actorId: me.id,
      action: "account.create",
      targetType: "user",
      targetId: created.id,
      context: { role: created.role, parentId: body.parentId },
    });

    await notify({
      userId: body.parentId,
      type: "account_created",
      title: `New ${created.role} added`,
      body: `${created.fullName} (${created.email}) was added under your hierarchy.`,
      link: `/accounts/${created.id}`,
    });

    return json({ ok: true, user: created }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
