export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { setSessionCookie } from "@/lib/auth/session";
import { LoginSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";

// Simple in-memory rate limiter. For multi-region production, use Upstash Redis.
const buckets = new Map<string, { count: number; reset: number }>();
function rateLimit(key: string): boolean {
  const now = Date.now();
  const b = buckets.get(key) ?? { count: 0, reset: now + 60_000 };
  if (now > b.reset) {
    b.count = 0;
    b.reset = now + 60_000;
  }
  b.count += 1;
  buckets.set(key, b);
  return b.count <= 10;
}

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!rateLimit(`login:${ip}`)) {
      return json({ error: "Too many attempts. Try again in a minute." }, 429);
    }

    const { email, password } = LoginSchema.parse(await req.json());

    const [u] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.toLowerCase()))
      .limit(1);

    if (!u || !(await verifyPassword(password, u.passwordHash))) {
      await audit({
        actorId: null,
        action: "login.fail",
        context: { email },
        status: "failure",
      });
      return json({ error: "Invalid email or password" }, 401);
    }

    if (u.status !== "active") {
      await audit({
        actorId: u.id,
        action: "login.blocked",
        status: "failure",
      });
      return json({ error: "Account suspended" }, 403);
    }

    await db
      .update(schema.users)
      .set({ lastLoginAt: new Date() })
      .where(eq(schema.users.id, u.id));

    await setSessionCookie({ sub: u.id, role: u.role, ver: u.sessionVersion });
    await audit({ actorId: u.id, action: "login.success" });

    return json({ ok: true, role: u.role });
  } catch (e) {
    return errorResponse(e);
  }
}