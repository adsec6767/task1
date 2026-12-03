import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const [user] = await db
    .select({
      id: schema.users.id,
      fullName: schema.users.fullName,
      email: schema.users.email,
      role: schema.users.role,
      status: schema.users.status,
      sessionVersion: schema.users.sessionVersion,
    })
    .from(schema.users)
    .where(eq(schema.users.id, session.sub))
    .limit(1);

  if (!user || user.status !== "active" || user.sessionVersion !== session.ver) {
    redirect("/login");
  }

  return (
    <AppShell user={{ id: user.id, fullName: user.fullName, email: user.email, role: user.role }}>
      {children}
    </AppShell>
  );
}
