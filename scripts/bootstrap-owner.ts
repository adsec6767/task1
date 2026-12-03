import "./load-env";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";

async function main() {
  const { OWNER_BOOTSTRAP_EMAIL, OWNER_BOOTSTRAP_PASSWORD, OWNER_BOOTSTRAP_NAME } = process.env;

  if (!OWNER_BOOTSTRAP_EMAIL || !OWNER_BOOTSTRAP_PASSWORD || !OWNER_BOOTSTRAP_NAME) {
    console.error("❌ Set OWNER_BOOTSTRAP_EMAIL, OWNER_BOOTSTRAP_PASSWORD, OWNER_BOOTSTRAP_NAME");
    process.exit(1);
  }
  if (OWNER_BOOTSTRAP_PASSWORD.length < 10) {
    console.error("❌ Password must be at least 10 chars");
    process.exit(1);
  }

  const existing = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.role, "owner"))
    .limit(1);

  if (existing.length) {
    console.error("❌ Owner already exists. Bootstrap disabled.");
    process.exit(1);
  }

  const hash = await hashPassword(OWNER_BOOTSTRAP_PASSWORD);
  const [owner] = await db
    .insert(schema.users)
    .values({
      fullName: OWNER_BOOTSTRAP_NAME,
      email: OWNER_BOOTSTRAP_EMAIL.toLowerCase(),
      username: "owner",
      passwordHash: hash,
      role: "owner",
      status: "active",
    })
    .returning({ id: schema.users.id, email: schema.users.email });

  await db.insert(schema.auditLogs).values({
    actorId: owner.id,
    action: "owner.bootstrap",
    targetType: "user",
    targetId: owner.id,
    context: { via: "cli" },
  });

  console.log("✅ Owner created:", owner.email);
  console.log("⚠️  Now REMOVE OWNER_BOOTSTRAP_* env vars for security.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});