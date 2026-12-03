export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { PlatformSettingsSchema } from "@/lib/validators/schemas";
import { getPlatformSettings } from "@/lib/settings";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { money } from "@/lib/money";

export async function GET() {
  try {
    await requireAuth();
    return json({ settings: await getPlatformSettings() });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "settings.platform")) throw new HttpError(403, "Only the owner can change platform settings");
    const body = PlatformSettingsSchema.parse(await req.json());

    const [existing] = await db
      .select({ id: schema.platformSettings.id })
      .from(schema.platformSettings)
      .where(eq(schema.platformSettings.id, 1))
      .limit(1);

    const values = {
      platformName: body.platformName,
      currency: body.currency.toUpperCase(),
      minWithdrawal: money(body.minWithdrawal),
      announcement: body.announcement ?? null,
      updatedById: me.id,
      updatedAt: new Date(),
    };

    if (existing) {
      await db.update(schema.platformSettings).set(values).where(eq(schema.platformSettings.id, 1));
    } else {
      await db.insert(schema.platformSettings).values({ id: 1, ...values });
    }

    await audit({
      actorId: me.id,
      action: "settings.platform_update",
      targetType: "platform_settings",
      targetId: "1",
      context: values,
    });

    return json({ ok: true, settings: await getPlatformSettings() });
  } catch (e) {
    return errorResponse(e);
  }
}
