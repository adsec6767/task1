import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export type SupportSettings = {
  email: string | null;
  whatsapp: string | null;
  telegram: string | null;
  availability: string | null;
  instructions: string | null;
};

export type PlatformSettings = {
  platformName: string;
  currency: string;
  minWithdrawal: string;
  announcement: string | null;
};

export async function getSupportSettings(): Promise<SupportSettings> {
  const [row] = await db
    .select()
    .from(schema.supportSettings)
    .where(eq(schema.supportSettings.id, 1))
    .limit(1);
  return {
    email: row?.email ?? null,
    whatsapp: row?.whatsapp ?? null,
    telegram: row?.telegram ?? null,
    availability: row?.availability ?? null,
    instructions: row?.instructions ?? null,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const [row] = await db
    .select()
    .from(schema.platformSettings)
    .where(eq(schema.platformSettings.id, 1))
    .limit(1);
  return {
    platformName: row?.platformName ?? "TASKSIO",
    currency: row?.currency ?? "INR",
    minWithdrawal: row?.minWithdrawal ?? "500.00",
    announcement: row?.announcement ?? null,
  };
}

export async function getPrimaryDomain() {
  const rows = await db.select().from(schema.domains).orderBy(schema.domains.createdAt);
  return (
    rows.find((d) => d.isPrimary && d.status === "verified") ??
    rows.find((d) => d.status === "verified") ??
    null
  );
}
