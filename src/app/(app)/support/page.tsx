import { requireAuth } from "@/lib/auth/require";
import { getSupportSettings } from "@/lib/settings";
import { SupportClient } from "@/components/support/SupportClient";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  await requireAuth();
  const support = await getSupportSettings();
  return <SupportClient support={support} />;
}
