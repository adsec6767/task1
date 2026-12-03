export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { z } from "zod";
import { errorResponse, json } from "@/lib/api/errors";

const UpdateSchema = z.object({
  fullName: z.string().min(2).max(120),
  whatsapp: z.string().max(30).optional().nullable(),
});

export async function PATCH(req: NextRequest) {
  try {
    const me = await requireAuth();
    const body = UpdateSchema.parse(await req.json());

    await db.update(schema.users)
      .set({
        fullName: body.fullName,
        whatsapp: body.whatsapp || null,
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, me.id));

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}