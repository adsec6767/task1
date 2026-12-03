import { db, schema } from "@/lib/db";

export async function audit(entry: {
  actorId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  context?: Record<string, unknown>;
  status?: "success" | "failure";
}) {
  try {
    await db.insert(schema.auditLogs).values({
      actorId: entry.actorId ?? null,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      context: entry.context ?? null,
      status: entry.status ?? "success",
    });
  } catch (e) {
    // Audit failure must NEVER break the main flow. Log to stderr so Vercel logs it.
    console.error("[audit_fail]", entry.action, e);
  }
}