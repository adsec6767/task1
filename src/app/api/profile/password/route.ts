export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { z } from "zod";
import { errorResponse, json } from "@/lib/api/errors";

const PasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(200),
});

export async function PATCH(req: NextRequest) {
  try {
    const me = await requireAuth();
    const body = PasswordSchema.parse(await req.json());

    // 1. User ka current password check karo
    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, me.id)).limit(1);
    if (!user) throw new HttpError(404, "User not found");

    const isValid = await verifyPassword(body.currentPassword, user.passwordHash);
    if (!isValid) throw new HttpError(400, "Current password is incorrect");

    // 2. Naya password hash karke save karo
    const newHash = await hashPassword(body.newPassword);
    await db.update(schema.users)
      .set({
        passwordHash: newHash,
        // Session version badhao taaki purane sessions logout ho jayein
        sessionVersion: user.sessionVersion + 1,
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, me.id));

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}