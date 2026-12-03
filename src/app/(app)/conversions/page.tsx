import { Suspense } from "react";
import { requireAuth } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { ConversionsClient } from "@/components/conversions/ConversionsClient";

export const dynamic = "force-dynamic";

export default async function ConversionsPage() {
  const me = await requireAuth();
  return (
    <Suspense fallback={<div className="card text-center py-12 text-sm text-text-secondary">Loading…</div>}>
      <ConversionsClient canManage={can(me.role, "conversions.manage")} />
    </Suspense>
  );
}
