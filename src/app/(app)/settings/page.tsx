import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { getPlatformSettings, getSupportSettings } from "@/lib/settings";
import { SettingsClient } from "@/components/settings/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await requireAuth();
  const canPlatform = can(me.role, "settings.platform");
  const canSupport = can(me.role, "settings.support");
  const canDomains = can(me.role, "domains.manage");

  const [platform, support, allDomains] = await Promise.all([
    getPlatformSettings(),
    getSupportSettings(),
    db.select().from(schema.domains).orderBy(desc(schema.domains.isPrimary), desc(schema.domains.createdAt)),
  ]);

  const domains = (canDomains ? allDomains : allDomains.filter((d) => d.status === "verified")).map((d) => ({
    id: d.id,
    host: d.host,
    baseUrl: d.baseUrl,
    status: d.status,
    isPrimary: d.isPrimary,
  }));

  return (
    <SettingsClient
      platform={platform}
      support={support}
      domains={domains}
      canPlatform={canPlatform}
      canSupport={canSupport}
      canDomains={canDomains}
    />
  );
}
