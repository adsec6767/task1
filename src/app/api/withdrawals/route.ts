export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { WithdrawalRequestSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { getPlatformSettings } from "@/lib/settings";
import { money, num, round2 } from "@/lib/money";
import { notify } from "@/lib/notifications";

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    const canReview = can(me.role, "withdrawals.review");
    const ids = canReview ? await subtreeIds(me.id) : [me.id];
    const status = req.nextUrl.searchParams.get("status");
    const conditions = [inArray(schema.withdrawals.userId, ids)];
    if (status) conditions.push(eq(schema.withdrawals.status, status as any));

    const rows = await db
      .select({
        id: schema.withdrawals.id,
        amount: schema.withdrawals.amount,
        currency: schema.withdrawals.currency,
        method: schema.withdrawals.method,
        details: schema.withdrawals.details,
        status: schema.withdrawals.status,
        txRef: schema.withdrawals.txRef,
        internalNotes: schema.withdrawals.internalNotes,
        rejectionReason: schema.withdrawals.rejectionReason,
        requestedAt: schema.withdrawals.requestedAt,
        processedAt: schema.withdrawals.processedAt,
        userId: schema.withdrawals.userId,
        userName: schema.users.fullName,
        userRole: schema.users.role,
      })
      .from(schema.withdrawals)
      .innerJoin(schema.users, eq(schema.users.id, schema.withdrawals.userId))
      .where(and(...conditions))
      .orderBy(desc(schema.withdrawals.requestedAt))
      .limit(200);

    const [{ pendingCount }] = await db
      .select({ pendingCount: sql<number>`count(*) filter (where ${schema.withdrawals.status} = 'pending')::int` })
      .from(schema.withdrawals)
      .where(inArray(schema.withdrawals.userId, ids));

    return json({ withdrawals: rows, canReview, pendingCount });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "withdrawals.request")) throw new HttpError(403, "You cannot request withdrawals");
    const body = WithdrawalRequestSchema.parse(await req.json());
    const settings = await getPlatformSettings();
    const amount = round2(num(body.amount));

    if (amount < num(settings.minWithdrawal)) {
      throw new HttpError(400, `Minimum withdrawal is ${money(settings.minWithdrawal)} ${settings.currency}`);
    }

    const withdrawal = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM users WHERE id = ${me.id} FOR UPDATE`);

      const earningRows = await tx
        .select({
          status: schema.earnings.status,
          total: sql<string>`coalesce(sum(${schema.earnings.amount}), 0)`,
        })
        .from(schema.earnings)
        .where(eq(schema.earnings.userId, me.id))
        .groupBy(schema.earnings.status);

      const withdrawalRows = await tx
        .select({
          status: schema.withdrawals.status,
          total: sql<string>`coalesce(sum(${schema.withdrawals.amount}), 0)`,
        })
        .from(schema.withdrawals)
        .where(eq(schema.withdrawals.userId, me.id))
        .groupBy(schema.withdrawals.status);

      const approved = num(earningRows.find((r) => r.status === "approved")?.total);
      const reserved = withdrawalRows
        .filter((r) => r.status !== "rejected")
        .reduce((sum, r) => sum + num(r.total), 0);
      const available = round2(Math.max(0, approved - reserved));
      if (amount > available) {
        throw new HttpError(400, `Insufficient available balance. Available: ${money(available)} ${settings.currency}`);
      }

      const [created] = await tx
        .insert(schema.withdrawals)
        .values({
          userId: me.id,
          amount: money(amount),
          currency: settings.currency,
          method: body.method,
          details: body.details,
          status: "pending",
        })
        .returning();

      await tx.insert(schema.transactions).values({
        userId: me.id,
        type: "withdrawal_reserve",
        direction: "debit",
        amount: money(amount),
        currency: settings.currency,
        status: "pending",
        referenceType: "withdrawal",
        referenceId: created.id,
        idempotencyKey: `withdrawal-reserve:${created.id}`,
        note: `Withdrawal requested via ${body.method}`,
      });

      return created;
    });

    await audit({
      actorId: me.id,
      action: "withdrawal.request",
      targetType: "withdrawal",
      targetId: withdrawal.id,
      context: { amount: withdrawal.amount, method: withdrawal.method },
    });

    if (me.parentId) {
      await notify({
        userId: me.parentId,
        type: "withdrawal",
        title: "New withdrawal request",
        body: `${money(withdrawal.amount)} ${withdrawal.currency} was requested.`,
        link: "/withdrawals",
      });
    }

    return json({ ok: true, withdrawal }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
