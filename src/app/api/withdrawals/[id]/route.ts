export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { ReviewWithdrawalSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { notify } from "@/lib/notifications";
import { money } from "@/lib/money";

type Action = "approve" | "reject" | "process" | "pay";

const NEXT_STATUS: Record<Action, string> = {
  approve: "approved",
  reject: "rejected",
  process: "processing",
  pay: "paid",
};

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "withdrawals.review")) throw new HttpError(403, "You cannot review withdrawals");
    const body = ReviewWithdrawalSchema.parse(await req.json());

    // Resolve scope before opening the transaction. The global pool is capped at
    // one connection, so nested queries on `db` inside a transaction deadlock.
    const scopeIds = await subtreeIds(me.id);

    const result = await db.transaction(async (tx) => {
      const rows = (await tx.execute(sql`
        SELECT id, status FROM withdrawals WHERE id = ${params.id} FOR UPDATE
      `)) as unknown as { id: string; status: string }[];
      if (!rows.length) throw new HttpError(404, "Withdrawal not found");

      const [withdrawal] = await tx
        .select()
        .from(schema.withdrawals)
        .where(eq(schema.withdrawals.id, params.id))
        .limit(1);
      if (!withdrawal) throw new HttpError(404, "Withdrawal not found");
      if (withdrawal.userId === me.id) throw new HttpError(403, "You cannot review your own withdrawal");

      const ids = scopeIds;
      if (!ids.includes(withdrawal.userId)) throw new HttpError(403, "Withdrawal outside your scope");

      const current = withdrawal.status as string;
      if (body.action === "approve" && current !== "pending") {
        throw new HttpError(409, "Only pending withdrawals can be approved");
      }
      if (body.action === "process" && current !== "approved") {
        throw new HttpError(409, "Only approved withdrawals can be processed");
      }
      if (body.action === "pay" && current !== "approved" && current !== "processing") {
        throw new HttpError(409, "Only approved or processing withdrawals can be paid");
      }
      if (body.action === "reject" && !["pending", "approved"].includes(current)) {
        throw new HttpError(409, "This withdrawal can no longer be rejected");
      }

      const nextStatus = NEXT_STATUS[body.action];
      const patch: Record<string, unknown> = {
        status: nextStatus,
        reviewedById: me.id,
        updatedAt: new Date(),
        internalNotes: body.note ?? withdrawal.internalNotes,
      };
      if (body.action === "reject") {
        patch.rejectionReason = body.note || "Rejected";
        await tx.insert(schema.transactions).values({
          userId: withdrawal.userId,
          type: "withdrawal_reversal",
          direction: "credit",
          amount: withdrawal.amount,
          currency: withdrawal.currency,
          status: "completed",
          referenceType: "withdrawal",
          referenceId: withdrawal.id,
          idempotencyKey: `withdrawal-reversal:${withdrawal.id}`,
          note: body.note || "Withdrawal rejected, balance restored",
          createdById: me.id,
        }).onConflictDoNothing({ target: schema.transactions.idempotencyKey });

        await tx
          .update(schema.transactions)
          .set({ status: "reversed" })
          .where(
            sql`${schema.transactions.referenceType} = 'withdrawal' AND ${schema.transactions.referenceId} = ${withdrawal.id} AND ${schema.transactions.type} = 'withdrawal_reserve'`
          );
      }
      if (body.action === "pay") {
        patch.processedAt = new Date();
        patch.txRef = body.reference ?? null;
        await tx.insert(schema.payments).values({
          userId: withdrawal.userId,
          withdrawalId: withdrawal.id,
          type: "withdrawal_payout",
          direction: "debit",
          amount: withdrawal.amount,
          currency: withdrawal.currency,
          status: "completed",
          reference: body.reference ?? null,
          note: body.note ?? "Withdrawal paid",
          createdById: me.id,
        });
        await tx
          .update(schema.transactions)
          .set({ status: "completed" })
          .where(
            sql`${schema.transactions.referenceType} = 'withdrawal' AND ${schema.transactions.referenceId} = ${withdrawal.id} AND ${schema.transactions.type} = 'withdrawal_reserve'`
          );
      }

      await tx.update(schema.withdrawals).set(patch).where(eq(schema.withdrawals.id, withdrawal.id));
      return { userId: withdrawal.userId, amount: withdrawal.amount, currency: withdrawal.currency, status: nextStatus };
    });

    await audit({
      actorId: me.id,
      action: `withdrawal.${body.action}`,
      targetType: "withdrawal",
      targetId: params.id,
      context: { reference: body.reference, note: body.note },
    });

    await notify({
      userId: result.userId,
      type: "withdrawal",
      title: `Withdrawal ${result.status}`,
      body: `${money(result.amount)} ${result.currency} is now ${result.status}.`,
      link: "/withdrawals",
    });

    return json({ ok: true, status: result.status });
  } catch (e) {
    return errorResponse(e);
  }
}
