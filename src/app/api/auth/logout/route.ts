export const dynamic = "force-dynamic";
import { clearSessionCookie } from "@/lib/auth/session";
import { json } from "@/lib/api/errors";

export async function POST() {
  clearSessionCookie();
  return json({ ok: true });
}