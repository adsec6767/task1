export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAuth, HttpError } from "@/lib/auth/require";
import { assertTicketAccess } from "@/lib/permissions/scope";
import { randomToken } from "@/lib/urls";
import { audit } from "@/lib/audit/log";
import { errorResponse, json } from "@/lib/api/errors";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
]);

function safeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "file";
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const me = await requireAuth();
    const ticket = await assertTicketAccess(me, params.id);
    const form = await req.formData();
    const file = form.get("file");
    const messageId = form.get("messageId");

    if (!(file instanceof File)) throw new HttpError(400, "No file uploaded");
    if (file.size <= 0 || file.size > MAX_BYTES) throw new HttpError(400, "File must be between 1 byte and 5 MB");
    if (!ALLOWED.has(file.type)) throw new HttpError(400, "File type is not allowed");

    if (messageId) {
      const [message] = await db
        .select({ id: schema.supportMessages.id })
        .from(schema.supportMessages)
        .where(and(eq(schema.supportMessages.id, String(messageId)), eq(schema.supportMessages.ticketId, ticket.id)))
        .limit(1);
      if (!message) throw new HttpError(400, "Message does not belong to this ticket");
    }

    const storageKey = `${ticket.id}/${randomToken(12)}-${safeName(file.name)}`;
    const dir = path.join(process.cwd(), "uploads", "support", ticket.id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(process.cwd(), "uploads", "support", storageKey), Buffer.from(await file.arrayBuffer()));

    const [attachment] = await db
      .insert(schema.supportAttachments)
      .values({
        ticketId: ticket.id,
        messageId: messageId ? String(messageId) : null,
        uploadedById: me.id,
        fileName: safeName(file.name),
        mimeType: file.type,
        size: file.size,
        storageKey,
      })
      .returning();

    await audit({
      actorId: me.id,
      action: "support.attachment_upload",
      targetType: "ticket",
      targetId: ticket.id,
      context: { fileName: attachment.fileName, size: attachment.size },
    });

    return json({ ok: true, attachment }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
