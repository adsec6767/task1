import { requireAuth } from "@/lib/auth/require";
import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import { ProfileForm } from "@/components/profile/ProfileForm";

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const me = await requireAuth();
  
  const [user] = await db
    .select({
      id: schema.users.id,
      fullName: schema.users.fullName,
      email: schema.users.email,
      username: schema.users.username,
      whatsapp: schema.users.whatsapp,
      role: schema.users.role,
      status: schema.users.status,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .where(eq(schema.users.id, me.id))
    .limit(1);

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">My Profile</h1>
        <p className="text-sm text-text-secondary mt-1">Manage your account settings and password.</p>
      </div>

      <ProfileForm user={user} />
    </div>
  );
}