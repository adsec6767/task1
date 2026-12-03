export const dynamic = "force-dynamic";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { errorResponse, json } from "@/lib/api/errors";

export async function GET() {
  try {
    const me = await requireAuth();
    const [u] = await db
      .select({
        id: schema.users.id,
        fullName: schema.users.fullName,
        email: schema.users.email,
        username: schema.users.username,
        role: schema.users.role,
        status: schema.users.status,
        parentId: schema.users.parentId,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .where(eq(schema.users.id, me.id))
      .limit(1);
    return json({ user: u });
  } catch (e) {
    return errorResponse(e);
  }
}