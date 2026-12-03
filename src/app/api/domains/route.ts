export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { desc, eq, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { DomainSchema } from "@/lib/validators/schemas";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";
import { hostnameOf } from "@/lib/urls";

export async function GET(req: NextRequest) {
  try {
    const me = await requireAuth();
    const all = req.nextUrl.searchParams.get("all") === "true" && can(me.role, "domains.manage");
    const rows = await db.select().from(schema.domains).orderBy(desc(schema.domains.isPrimary), desc(schema.domains.createdAt));
    return json({ domains: all ? rows : rows.filter((d) => d.status === "verified"), canManage: can(me.role, "domains.manage") });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireAuth();
    if (!can(me.role, "domains.manage")) throw new HttpError(403, "Only the owner can manage domains");
    const body = DomainSchema.parse(await req.json());

    const urlHost = hostnameOf(body.baseUrl);
    const configuredHost = body.host.split(":")[0].toLowerCase();
    if (!urlHost || urlHost !== configuredHost) {
      throw new HttpError(400, "Base URL host must match the configured domain host");
    }

    const [existing] = await db
      .select({ id: schema.domains.id })
      .from(schema.domains)
      .where(eq(schema.domains.host, body.host.toLowerCase()))
      .limit(1);
    if (existing) throw new HttpError(409, "Domain already configured");

    const created = await db.transaction(async (tx) => {
      if (body.isPrimary) {
        await tx.update(schema.domains).set({ isPrimary: false }).where(ne(schema.domains.id, "00000000-0000-0000-0000-000000000000"));
      }
      const [domain] = await tx
        .insert(schema.domains)
        .values({
          host: body.host.toLowerCase(),
          baseUrl: body.baseUrl.replace(/\/+$/, ""),
          status: body.status,
          isPrimary: body.isPrimary,
          createdById: me.id,
          verifiedAt: body.status === "verified" ? new Date() : null,
        })
        .returning();
      return domain;
    });

    await audit({
      actorId: me.id,
      action: "domain.create",
      targetType: "domain",
      targetId: created.id,
      context: { host: created.host, status: created.status },
    });

    return json({ ok: true, domain: created }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
