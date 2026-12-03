export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { SupportSettingsSchema } from "@/lib/validators/schemas";
import { getSupportSettings } from "@/lib/settings";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";

export async function GET() {
  try {
    await requireAuth();
    return json({ settings: await getSupportSettings() });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "settings.support")) throw new HttpError(403, "You cannot change support settings");
    const body = SupportSettingsSchema.parse(await req.json());

    const [existing] = await db
      .select({ id: schema.supportSettings.id })
      .from(schema.supportSettings)
      .where(eq(schema.supportSettings.id, 1))
      .limit(1);

    if (existing) {
      await db
        .update(schema.supportSettings)
        .set({ ...body, updatedById: me.id, updatedAt: new Date() })
        .where(eq(schema.supportSettings.id, 1));
    } else {
      await db.insert(schema.supportSettings).values({ id: 1, ...body, updatedById: me.id });
    }

    await audit({
      actorId: me.id,
      action: "settings.support_update",
      targetType: "support_settings",
      targetId: "1",
      context: body,
    });

    return json({ ok: true, settings: await getSupportSettings() });
  } catch (e) {
    return errorResponse(e);
  }
}
