"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock, Paperclip, Send } from "lucide-react";

type Message = {
  id: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  authorId: string;
  authorName: string;
  authorRole: string;
};
type Attachment = { id: string; fileName: string; mimeType: string; size: number; messageId: string | null; createdAt: string };
type Ticket = {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  assignedToId: string | null;
};

export function TicketThread({ ticketId, meId }: { ticketId: string; meId: string }) {
  const router = useRouter();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [owner, setOwner] = useState<{ fullName: string; role: string; email: string } | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [assignees, setAssignees] = useState<{ id: string; fullName: string; role: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/support/${ticketId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load ticket");
      setTicket(data.ticket);
      setMessages(data.messages ?? []);
      setAttachments(data.attachments ?? []);
      setOwner(data.owner ?? null);
      setIsStaff(Boolean(data.isStaff));
      if (data.isStaff) {
        fetch("/api/accounts?pageSize=100", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d)
              setAssignees(
                (d.accounts ?? [])
                  .filter((a: any) => ["owner", "admin", "employee"].includes(a.role))
                  .map((a: any) => ({ id: a.id, fullName: a.fullName, role: a.role }))
              );
          })
          .catch(() => undefined);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketId]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/support/${ticketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, isInternal: internal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send message");
      setBody("");
      setInternal(false);
      await load();
      router.refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function update(patch: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/support/${ticketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update ticket");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/support/${ticketId}/attachments`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  if (loading) return <div className="card text-center py-12 text-sm text-text-secondary">Loading ticket…</div>;
  if (!ticket) {
    return (
      <div className="card text-center py-12 text-sm text-danger">
        {error || "Ticket not found."}
        <div className="mt-3">
          <Link href="/support" className="text-primary text-sm">
            Back to support
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/support" className="text-xs text-primary inline-flex items-center gap-1">
          <ArrowLeft size={12} /> Back to support
        </Link>
        <div className="flex flex-wrap items-center gap-3 mt-1">
          <h1 className="text-2xl font-bold">{ticket.subject}</h1>
          <span className="text-xs bg-[#fafafa] border border-border rounded-md px-2 py-1 capitalize">{ticket.status.replace(/_/g, " ")}</span>
          <span className="text-xs bg-[#fafafa] border border-border rounded-md px-2 py-1 capitalize">{ticket.priority}</span>
        </div>
        <p className="text-sm text-text-secondary mt-1">
          {ticket.category} · opened {new Date(ticket.createdAt).toLocaleString()}
          {owner ? ` by ${owner.fullName} (${owner.role})` : ""}
        </p>
      </div>

      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      {isStaff && (
        <div className="card flex flex-wrap items-end gap-3">
          <div>
            <label className="label">Status</label>
            <select className="input" value={ticket.status} onChange={(e) => update({ status: e.target.value })} disabled={busy}>
              {["open", "pending", "in_progress", "waiting_user", "resolved", "closed"].map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Priority</label>
            <select className="input" value={ticket.priority} onChange={(e) => update({ priority: e.target.value })} disabled={busy}>
              {["low", "normal", "high", "urgent"].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-[200px]">
            <label className="label">Assigned to</label>
            <select
              className="input"
              value={ticket.assignedToId ?? ""}
              onChange={(e) => update({ assignedToId: e.target.value || null })}
              disabled={busy}
            >
              <option value="">Unassigned</option>
              {assignees.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName} — {a.role}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="card">
        <div className="space-y-4">
          {messages.length === 0 && <div className="text-sm text-text-secondary text-center py-6">No messages yet.</div>}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl px-4 py-3 border ${
                m.isInternal ? "bg-amber-50 border-amber-200" : m.authorId === meId ? "bg-primary/5 border-primary/20" : "bg-[#fafafa] border-border"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  {m.authorName}
                  <span className="text-xs font-normal text-text-secondary capitalize">({m.authorRole})</span>
                  {m.isInternal && (
                    <span className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1">
                      <Lock size={11} /> internal
                    </span>
                  )}
                </div>
                <div className="text-xs text-text-secondary">{new Date(m.createdAt).toLocaleString()}</div>
              </div>
              <div className="text-sm whitespace-pre-wrap">{m.body}</div>
              {attachments.filter((a) => a.messageId === m.id).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {attachments
                    .filter((a) => a.messageId === m.id)
                    .map((a) => (
                      <a key={a.id} href={`/api/support/attachments/${a.id}`} className="text-xs text-primary inline-flex items-center gap-1 bg-white border border-border rounded-md px-2 py-1">
                        <Paperclip size={11} /> {a.fileName}
                      </a>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {attachments.filter((a) => !a.messageId).length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {attachments
              .filter((a) => !a.messageId)
              .map((a) => (
                <a key={a.id} href={`/api/support/attachments/${a.id}`} className="text-xs text-primary inline-flex items-center gap-1 bg-[#fafafa] border border-border rounded-md px-2 py-1">
                  <Paperclip size={11} /> {a.fileName}
                </a>
              ))}
          </div>
        )}

        <form className="mt-5 border-t border-border pt-4 space-y-3" onSubmit={send}>
          <textarea
            className="input min-h-[100px]"
            placeholder="Write a reply…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
          <div className="flex flex-wrap items-center gap-3">
            {isStaff && (
              <label className="flex items-center gap-2 text-sm text-text-secondary">
                <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                Internal note (hidden from requester)
              </label>
            )}
            <div className="ml-auto flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) upload(f);
                }}
              />
              <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Paperclip size={15} /> Attach
              </button>
              <button className="btn-primary" disabled={busy || !body.trim()}>
                <Send size={15} /> Send
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
