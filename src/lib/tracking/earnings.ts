import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { HttpError } from "@/lib/auth/require";
import { money, num, round2 } from "@/lib/money";
import { notify } from "@/lib/notifications";

type Tx = any;

type ChainRow = { id: string; role: string; parent_id: string | null; depth: number };

function cutbackAdjusted(rawPayout: number, assignment: {
  cutbackConvPct: string;
  cutbackConvFixed: string;
} | undefined): number {
  if (!assignment) return round2(rawPayout);
  const pct = num(assignment.cutbackConvPct);
  const fixed = num(assignment.cutbackConvFixed);
  return round2(Math.max(0, rawPayout * (1 - pct / 100) - fixed));
}

export async function loadAccountChain(userId: string, executor: Tx = db): Promise<ChainRow[]> {
  const rows = (await executor.execute(sql`
    WITH RECURSIVE chain AS (
      SELECT id, role, parent_id, 0 AS depth
      FROM users WHERE id = ${userId}
      UNION ALL
      SELECT u.id, u.role, u.parent_id, c.depth + 1
      FROM users u JOIN chain c ON u.id = c.parent_id
    )
    SELECT id, role, parent_id, depth FROM chain ORDER BY depth ASC
  `)) as unknown as ChainRow[];
  return rows;
}

/**
 * Create per-level earnings snapshots for a conversion.
 * Margin model: each ancestor earns (own payout - downstream payout).
 * Owner earns the remaining platform margin.
 */
export async function distributeConversion(tx: Tx, conversionId: string): Promise<void> {
  const [conversion] = await tx
    .select()
    .from(schema.conversions)
    .where(eq(schema.conversions.id, conversionId))
    .limit(1);
  if (!conversion) throw new HttpError(404, "Conversion not found");

  const [offer] = await tx
    .select()
    .from(schema.offers)
    .where(eq(schema.offers.id, conversion.offerId))
    .limit(1);
  if (!offer) throw new HttpError(404, "Offer not found");

  const chain = await loadAccountChain(conversion.userId, tx);
  if (!chain.length) return;

  const chainIds = chain.map((c) => c.id);
  const assignments = await tx
    .select()
    .from(schema.offerAssignments)
    .where(
      and(
        eq(schema.offerAssignments.offerId, conversion.offerId),
        inArray(schema.offerAssignments.userId, chainIds)
      )
    );
  const assignmentByUser = new Map(assignments.map((a: any) => [a.userId, a]));

  let downstreamPayout = 0;
  let trafficPayout = 0;
  const rows: { userId: string; amount: number }[] = [];

  for (let i = 0; i < chain.length; i += 1) {
    const node = chain[i];
    const assignment: any = assignmentByUser.get(node.id);

    let effective: number | null = null;
    if (assignment) {
      effective = cutbackAdjusted(num(assignment.payout), assignment);
    } else if (node.role === "owner") {
      effective = round2(num(offer.originalPayout));
    }

    if (effective === null) continue;

    let earning: number;
    if (i === 0) {
      earning = assignment ? effective : node.role === "owner" ? effective : 0;
      trafficPayout = earning;
    } else {
      earning = round2(Math.max(0, effective - downstreamPayout));
    }

    if (earning > 0) rows.push({ userId: node.id, amount: earning });
    downstreamPayout = Math.max(downstreamPayout, effective);
  }

  const values = rows.map((r) => ({
    conversionId,
    userId: r.userId,
    amount: money(r.amount),
    currency: conversion.currency,
    status: "pending" as const,
  }));

  if (values.length) {
    await tx
      .insert(schema.earnings)
      .values(values)
      .onConflictDoNothing({ target: [schema.earnings.conversionId, schema.earnings.userId] });
  }

  await tx
    .update(schema.conversions)
    .set({
      amount: money(offer.originalPayout),
      payoutAtTime: money(trafficPayout),
    })
    .where(eq(schema.conversions.id, conversionId));
}

async function lockConversion(tx: Tx, conversionId: string) {
  const rows = (await tx.execute(sql`
    SELECT id, status FROM conversions WHERE id = ${conversionId} FOR UPDATE
  `)) as unknown as { id: string; status: string }[];
  if (!rows.length) throw new HttpError(404, "Conversion not found");
  return rows[0];
}

export async function reviewConversion(
  conversionId: string,
  action: "approve" | "reject" | "reverse",
  actorId: string,
  reason?: string
): Promise<{ status: string; earnings: number }> {
  const result = await db.transaction(async (tx) => {
    const current = await lockConversion(tx, conversionId);
    const [conversion] = await tx
      .select()
      .from(schema.conversions)
      .where(eq(schema.conversions.id, conversionId))
      .limit(1);
    if (!conversion) throw new HttpError(404, "Conversion not found");

    if (action === "approve") {
      if (current.status !== "pending") throw new HttpError(409, "Only pending conversions can be approved");
      await tx
        .update(schema.conversions)
        .set({ status: "approved", approvedAt: new Date(), approvedById: actorId })
        .where(eq(schema.conversions.id, conversionId));

      const updated = await tx
        .update(schema.earnings)
        .set({ status: "approved", approvedAt: new Date() })
        .where(
          and(
            eq(schema.earnings.conversionId, conversionId),
            eq(schema.earnings.status, "pending")
          )
        )
        .returning();

      for (const earning of updated) {
        await tx
          .insert(schema.transactions)
          .values({
            userId: earning.userId,
            type: "conversion_earning",
            direction: "credit",
            amount: earning.amount,
            currency: earning.currency,
            status: "completed",
            referenceType: "conversion",
            referenceId: conversionId,
            idempotencyKey: `earning:${conversionId}:${earning.userId}`,
            note: "Conversion earning approved",
          })
          .onConflictDoNothing({ target: schema.transactions.idempotencyKey });
      }

      return { status: "approved" as const, earnings: updated.length, users: updated.map((e: any) => e.userId) };
    }

    if (action === "reject") {
      if (current.status !== "pending") throw new HttpError(409, "Only pending conversions can be rejected");
      await tx
        .update(schema.conversions)
        .set({ status: "rejected", rejectionReason: reason ?? null })
        .where(eq(schema.conversions.id, conversionId));
      const updated = await tx
        .update(schema.earnings)
        .set({ status: "reversed" })
        .where(eq(schema.earnings.conversionId, conversionId))
        .returning();
      return { status: "rejected" as const, earnings: updated.length, users: [] as string[] };
    }

    if (current.status !== "approved") throw new HttpError(409, "Only approved conversions can be reversed");
    await tx
      .update(schema.conversions)
      .set({ status: "reversed", rejectionReason: reason ?? "Reversed" })
      .where(eq(schema.conversions.id, conversionId));

    const updated = await tx
      .update(schema.earnings)
      .set({ status: "reversed" })
      .where(eq(schema.earnings.conversionId, conversionId))
      .returning();

    for (const earning of updated) {
      await tx
        .insert(schema.transactions)
        .values({
          userId: earning.userId,
          type: "conversion_reversal",
          direction: "debit",
          amount: earning.amount,
          currency: earning.currency,
          status: "completed",
          referenceType: "conversion",
          referenceId: conversionId,
          idempotencyKey: `reversal:${conversionId}:${earning.userId}`,
          note: reason || "Conversion reversed",
        })
        .onConflictDoNothing({ target: schema.transactions.idempotencyKey });
    }

    return { status: "reversed" as const, earnings: updated.length, users: updated.map((e: any) => e.userId) };
  });

  for (const userId of result.users) {
    await notify({
      userId,
      type: "conversion",
      title: `Conversion ${result.status}`,
      body: `A conversion on offer ${conversionId.slice(0, 8)} was ${result.status}.`,
      link: "/reports",
    });
  }

  return { status: result.status, earnings: result.earnings };
}
