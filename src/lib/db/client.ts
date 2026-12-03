import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

declare global {
  // eslint-disable-next-line no-var
  var __tasksio_pg: ReturnType<typeof postgres> | undefined;
}

// Reuse client across hot reloads in dev; Vercel uses fresh instance per lambda
const client =
  global.__tasksio_pg ??
  postgres(url, { max: 1, idle_timeout: 20, prepare: false });

if (process.env.NODE_ENV !== "production") global.__tasksio_pg = client;

export const db = drizzle(client, { schema });