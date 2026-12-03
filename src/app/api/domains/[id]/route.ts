export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { z } from "zod";

const UpdateDomainSchema = z.object({
  status: z.enum(["pending", "verified", "disabled"]).optional(),
  isPrimary: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "domains.manage")) throw new HttpError(403, "Only the owner can manage domains");
    const body = UpdateDomainSchema.parse(await req.json());

    const [domain] = await db.select().from(schema.domains).where(eq(schema.domains.id, params.id)).limit(1);
    if (!domain) throw new HttpError(404, "Domain not found");

    await db.transaction(async (tx) => {
      if (body.isPrimary) {
        await tx.update(schema.domains).set({ isPrimary: false }).where(ne(schema.domains.id, domain.id));
      }
      await tx
        .update(schema.domains)
        .set({
          status: body.status ?? domain.status,
          isPrimary: body.isPrimary ?? domain.isPrimary,
          verifiedAt: body.status === "verified" ? new Date() : domain.verifiedAt,
          updatedAt: new Date(),
        })
        .where(eq(schema.domains.id, domain.id));
    });

    await audit({
      actorId: me.id,
      action: "domain.update",
      targetType: "domain",
      targetId: domain.id,
      context: { status: body.status, isPrimary: body.isPrimary },
    });

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "domains.manage")) throw new HttpError(403, "Only the owner can manage domains");
    const [domain] = await db.select().from(schema.domains).where(eq(schema.domains.id, params.id)).limit(1);
    if (!domain) throw new HttpError(404, "Domain not found");
    await db.update(schema.domains).set({ status: "disabled", isPrimary: false, updatedAt: new Date() }).where(eq(schema.domains.id, domain.id));
    await audit({ actorId: me.id, action: "domain.disable", targetType: "domain", targetId: domain.id });
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
