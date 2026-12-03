import { inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { num, round2 } from "@/lib/money";

export type FinanceSummary = {
  totalEarnings: number;
  pendingEarnings: number;
  approvedEarnings: number;
  paidAmount: number;
  reservedAmount: number;
  availableBalance: number;
  withdrawableBalance: number;
};

export async function financeSummary(userIds: string[]): Promise<FinanceSummary> {
  if (!userIds.length) {
    return {
      totalEarnings: 0,
      pendingEarnings: 0,
      approvedEarnings: 0,
      paidAmount: 0,
      reservedAmount: 0,
      availableBalance: 0,
      withdrawableBalance: 0,
    };
  }

  const earningRows = await db
    .select({
      status: schema.earnings.status,
      total: sql<string>`coalesce(sum(${schema.earnings.amount}), 0)`,
    })
    .from(schema.earnings)
    .where(inArray(schema.earnings.userId, userIds))
    .groupBy(schema.earnings.status);

  const withdrawalRows = await db
    .select({
      status: schema.withdrawals.status,
      total: sql<string>`coalesce(sum(${schema.withdrawals.amount}), 0)`,
    })
    .from(schema.withdrawals)
    .where(inArray(schema.withdrawals.userId, userIds))
    .groupBy(schema.withdrawals.status);

  const pendingEarnings = round2(num(earningRows.find((r) => r.status === "pending")?.total));
  const approvedEarnings = round2(num(earningRows.find((r) => r.status === "approved")?.total));
  const paidAmount = round2(num(withdrawalRows.find((r) => r.status === "paid")?.total));
  const reservedAmount = round2(
    withdrawalRows
      .filter((r) => r.status !== "rejected")
      .reduce((sum, r) => sum + num(r.total), 0)
  );

  const totalEarnings = round2(pendingEarnings + approvedEarnings);
  const availableBalance = round2(Math.max(0, approvedEarnings - reservedAmount));

  return {
    totalEarnings,
    pendingEarnings,
    approvedEarnings,
    paidAmount,
    reservedAmount,
    availableBalance,
    withdrawableBalance: availableBalance,
  };
}

export function userFinanceSummary(userId: string): Promise<FinanceSummary> {
  return financeSummary([userId]);
}
