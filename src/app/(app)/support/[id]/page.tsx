import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth/require";
import { assertTicketAccess } from "@/lib/permissions/scope";
import { TicketThread } from "@/components/support/TicketThread";

export const dynamic = "force-dynamic";

export default async function SupportTicketPage({ params }: { params: { id: string } }) {
  const me = await requireAuth();
  try {
    await assertTicketAccess(me, params.id);
  } catch {
    notFound();
  }
  return <TicketThread ticketId={params.id} meId={me.id} />;
}
