import { Suspense } from "react";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { getPlatformSettings } from "@/lib/settings";
import { WithdrawalsClient } from "@/components/withdrawals/WithdrawalsClient";

export const dynamic = "force-dynamic";

export default async function WithdrawalsPage() {
  const me = await requireAuth();
  const settings = await getPlatformSettings();
  return (
    <Suspense fallback={<div className="card text-center py-12 text-sm text-text-secondary">Loading…</div>}>
      <WithdrawalsClient
        canReview={can(me.role, "withdrawals.review")}
        canRequest={can(me.role, "withdrawals.request")}
        currency={settings.currency}
      />
    </Suspense>
  );
}
