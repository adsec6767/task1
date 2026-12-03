import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { ROLE_RANK, ROLE_CREATABLE, type Role } from "./roles";
import { HttpError } from "@/lib/auth/require";

/**
 * Enforces creation matrix + rank. Throws HttpError(403) if disallowed.
 */
export function assertCanCreateRole(creatorRole: Role, targetRole: Role) {
  if (!ROLE_CREATABLE[creatorRole]?.includes(targetRole)) {
    throw new HttpError(
      403,
      `Role '${creatorRole}' cannot create role '${targetRole}'`
    );
  }
  if (ROLE_RANK[targetRole] >= ROLE_RANK[creatorRole]) {
    throw new HttpError(403, "Cannot create account at or above your own level");
  }
}

/**
 * Returns all descendant user IDs (including root) via recursive CTE.
 * postgres-js returns a RowList array — we cast safely.
 */
export async function subtreeIds(rootId: string): Promise<string[]> {
  const rows = (await db.execute(sql`
    WITH RECURSIVE tree AS (
      SELECT id FROM users WHERE id = ${rootId}
      UNION ALL
      SELECT u.id FROM users u JOIN tree t ON u.parent_id = t.id
    )
    SELECT id FROM tree
  `)) as unknown as { id: string }[];
  return rows.map((r) => r.id);
}

/**
 * The single source of truth for authorization data isolation.
 * Never trust frontend — always call this before serving/updating a user's data.
 */
export async function canAccessUser(rootId: string, targetId: string): Promise<boolean> {
  if (rootId === targetId) return true;
  const ids = await subtreeIds(rootId);
  return ids.includes(targetId);
}
