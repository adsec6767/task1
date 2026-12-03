import "./load-env";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db } from "../src/lib/db/client";

async function main() {
  console.log("⏳ Running migrations...");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("✅ Migrations applied");
  process.exit(0);
}

main().catch((e) => {
  console.error("❌ Migration failed:", e);
  process.exit(1);
});
