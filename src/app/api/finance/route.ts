export const dynamic = "force-dynamic";
import { requireAuth } from "@/lib/auth/require";
import { userFinanceSummary } from "@/lib/finance";
import { getPlatformSettings } from "@/lib/settings";
import { errorResponse, json } from "@/lib/api/errors";

export async function GET() {
  try {
    const me = await requireAuth();
    const [summary, settings] = await Promise.all([userFinanceSummary(me.id), getPlatformSettings()]);
    return json({ summary, settings });
  } catch (e) {
    return errorResponse(e);
  }
}
