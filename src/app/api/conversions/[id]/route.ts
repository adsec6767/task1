export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";
import { ReviewConversionSchema } from "@/lib/validators/schemas";
import { reviewConversion } from "@/lib/tracking/earnings";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "conversions.manage")) throw new HttpError(403, "You cannot review conversions");
    const body = ReviewConversionSchema.parse(await req.json());

    const [conversion] = await db
      .select()
      .from(schema.conversions)
      .where(eq(schema.conversions.id, params.id))
      .limit(1);
    if (!conversion) throw new HttpError(404, "Conversion not found");

    const ids = await subtreeIds(me.id);
    if (!ids.includes(conversion.userId)) throw new HttpError(403, "Conversion outside your scope");

    const result = await reviewConversion(conversion.id, body.action, me.id, body.reason);

    await audit({
      actorId: me.id,
      action: `conversion.${body.action}`,
      targetType: "conversion",
      targetId: conversion.id,
      context: { reason: body.reason, previousStatus: conversion.status },
    });

    return json({ ok: true, ...result });
  } catch (e) {
    return errorResponse(e);
  }
}
