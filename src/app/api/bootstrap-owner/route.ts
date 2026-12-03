export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { BootstrapSchema } from "@/lib/validators/schemas";
import { HttpError } from "@/lib/auth/require";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";

export async function POST(req: NextRequest) {
  try {
    const body = BootstrapSchema.parse(await req.json());

    // 1. Env token gate
    const expected = process.env.OWNER_BOOTSTRAP_TOKEN;
    if (!expected || body.token !== expected) {
      await audit({
        actorId: null,
        action: "owner.bootstrap.denied",
        context: { reason: "bad_token" },
        status: "failure",
      });
      throw new HttpError(403, "Invalid bootstrap token");
    }

    // 2. Refuse if owner exists
    const existing = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.role, "owner"))
      .limit(1);
    if (existing.length) {
      await audit({
        actorId: null,
        action: "owner.bootstrap.denied",
        context: { reason: "owner_exists" },
        status: "failure",
      });
      throw new HttpError(409, "Owner already exists");
    }

    // 3. Create owner
    const hash = await hashPassword(body.password);
    const [owner] = await db
      .insert(schema.users)
      .values({
        fullName: body.fullName,
        email: body.email.toLowerCase(),
        username: "owner",
        passwordHash: hash,
        role: "owner",
        status: "active",
      })
      .returning({ id: schema.users.id, email: schema.users.email });

    await audit({
      actorId: owner.id,
      action: "owner.bootstrap",
      targetType: "user",
      targetId: owner.id,
      context: { via: "api" },
    });

    return json({ ok: true, email: owner.email }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}