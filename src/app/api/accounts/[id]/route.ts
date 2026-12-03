export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { canAccessUser, subtreeIds } from "@/lib/permissions/hierarchy";
import { ROLE_RANK } from "@/lib/permissions/roles";
import { UpdateAccountSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { hashPassword } from "@/lib/auth/password";
import { financeSummary } from "@/lib/finance";
import { notify } from "@/lib/notifications";

async function loadTarget(me: { id: string; role: string }, id: string) {
  if (!(await canAccessUser(me.id, id))) {
    throw new HttpError(403, "Not authorized");
  }
  const [target] = await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
  if (!target) throw new HttpError(404, "Not found");

  if (target.role === "owner" && target.id !== me.id) {
    throw new HttpError(403, "Owner is protected");
  }
  if (
    ROLE_RANK[target.role as keyof typeof ROLE_RANK] >= ROLE_RANK[me.role as keyof typeof ROLE_RANK] &&
    target.id !== me.id
  ) {
    throw new HttpError(403, "Cannot modify account at or above your level");
  }
  return target;
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const t = await loadTarget(me, params.id);
    const ids = await subtreeIds(t.id);

    const [parent] = t.parentId
      ? await db
          .select({ id: schema.users.id, fullName: schema.users.fullName, role: schema.users.role })
          .from(schema.users)
          .where(eq(schema.users.id, t.parentId))
          .limit(1)
      : [];

    const children = await db
      .select({
        id: schema.users.id,
        fullName: schema.users.fullName,
        email: schema.users.email,
        role: schema.users.role,
        status: schema.users.status,
      })
      .from(schema.users)
      .where(eq(schema.users.parentId, t.id))
      .orderBy(schema.users.createdAt);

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

    const assignments = await db
      .select({
        id: schema.offerAssignments.id,
        offerId: schema.offerAssignments.offerId,
        offerName: schema.offers.name,
        payout: schema.offerAssignments.payout,
        maxDownstreamPayout: schema.offerAssignments.maxDownstreamPayout,
        active: schema.offerAssignments.active,
        offerStatus: schema.offers.status,
      })
      .from(schema.offerAssignments)
      .innerJoin(schema.offers, eq(schema.offers.id, schema.offerAssignments.offerId))
      .where(inArray(schema.offerAssignments.userId, ids))
      .orderBy(desc(schema.offerAssignments.createdAt))
      .limit(20);

    const recentAudit = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.targetId, t.id))
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(15);

    return json({
      account: {
        id: t.id,
        fullName: t.fullName,
        email: t.email,
        username: t.username,
        role: t.role,
        status: t.status,
        parentId: t.parentId,
        whatsapp: t.whatsapp,
        company: t.company,
        notes: t.notes,
        lastLoginAt: t.lastLoginAt,
        createdAt: t.createdAt,
        parent: parent ?? null,
        children,
      },
      performance: {
        ...clickStats,
        ...conversionStats,
        ...finance,
        activeOffers: assignments.filter((a) => a.active && a.offerStatus === "active").length,
        assignments,
      },
      recentAudit,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const body = UpdateAccountSchema.parse(await req.json());
    const target = await loadTarget(me, params.id);

    if (target.id === me.id && body.status && body.status !== "active") {
      throw new HttpError(400, "You cannot suspend or archive your own account");
    }
    if (target.role === "owner" && body.status && body.status !== "active") {
      throw new HttpError(403, "Cannot suspend or archive the Owner");
    }
    if (target.id === me.id && body.password) {
      throw new HttpError(400, "Use the profile password form to change your own password");
    }

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (body.fullName !== undefined) patch.fullName = body.fullName;
    if (body.whatsapp !== undefined) patch.whatsapp = body.whatsapp;
    if (body.company !== undefined) patch.company = body.company;
    if (body.notes !== undefined) patch.notes = body.notes;
    if (body.password !== undefined) patch.passwordHash = await hashPassword(body.password);
    if (body.status !== undefined) {
      patch.status = body.status;
      patch.sessionVersion = target.sessionVersion + 1;
    } else if (body.password !== undefined) {
      patch.sessionVersion = target.sessionVersion + 1;
    }

    await db.update(schema.users).set(patch).where(eq(schema.users.id, target.id));

    await audit({
      actorId: me.id,
      action: body.status ? "account.status_change" : body.password ? "account.password_reset" : "account.update",
      targetType: "user",
      targetId: target.id,
      context: {
        status: body.status,
        passwordChanged: Boolean(body.password),
        fullName: body.fullName,
        whatsapp: body.whatsapp,
        company: body.company,
      },
    });

    if (body.status && body.status !== "active") {
      await notify({
        userId: target.id,
        type: "account_suspended",
        title: `Account ${body.status}`,
        body: `Your account was ${body.status} by an administrator.`,
        link: "/profile",
      });
    }

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Soft delete/archive. Never hard-deletes financial history. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const target = await loadTarget(me, params.id);
    if (target.id === me.id) throw new HttpError(400, "You cannot archive your own account");
    if (target.role === "owner") throw new HttpError(403, "Owner cannot be archived");

    const [child] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(eq(schema.users.parentId, target.id), eq(schema.users.status, "active")))
      .limit(1);
    if (child) throw new HttpError(409, "Archive or move child accounts first");

    await db
      .update(schema.users)
      .set({ status: "archived", sessionVersion: target.sessionVersion + 1, updatedAt: new Date() })
      .where(eq(schema.users.id, target.id));

    await audit({
      actorId: me.id,
      action: "account.archive",
      targetType: "user",
      targetId: target.id,
      context: { previousStatus: target.status },
    });

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
