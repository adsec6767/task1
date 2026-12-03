export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { assertTicketAccess } from "@/lib/permissions/scope";
import { errorResponse } from "@/lib/api/errors";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const [attachment] = await db
      .select()
      .from(schema.supportAttachments)
      .where(eq(schema.supportAttachments.id, params.id))
      .limit(1);
    if (!attachment) throw new HttpError(404, "Attachment not found");
    await assertTicketAccess(me, attachment.ticketId);

    const filePath = path.join(process.cwd(), "uploads", "support", attachment.storageKey);
    const data = await readFile(filePath);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "content-type": attachment.mimeType,
        "content-length": String(data.length),
        "content-disposition": `attachment; filename="${attachment.fileName.replace(/"/g, "")}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
