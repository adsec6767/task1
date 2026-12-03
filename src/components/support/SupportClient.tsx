"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Headphones, LifeBuoy, Mail, MessageCircle, Plus, Send, X } from "lucide-react";

type Ticket = {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
  assignedToId: string | null;
  userName: string;
  userRole: string;
};

export function SupportClient({
  support,
}: {
  support: {
    email: string | null;
    whatsapp: string | null;
    telegram: string | null;
    availability: string | null;
    instructions: string | null;
  };
}) {
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isStaff, setIsStaff] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ subject: "", category: "General", priority: "normal", message: "" });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (status) qs.set("status", status);
      if (q.trim()) qs.set("q", q.trim());
      const res = await fetch(`/api/support?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load tickets");
      setTickets(data.tickets ?? []);
      setIsStaff(Boolean(data.isStaff));
      setOpenCount(data.open ?? 0);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create ticket");
      setOpen(false);
      setForm({ subject: "", category: "General", priority: "normal", message: "" });
      setNotice("Ticket created.");
      load();
      router.refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const contacts = [
    support.email && { label: "Email", value: support.email, icon: Mail, href: `mailto:${support.email}`, tone: "bg-blue-100 text-blue-600" },
    support.whatsapp && { label: "WhatsApp", value: support.whatsapp, icon: MessageCircle, href: `https://wa.me/${support.whatsapp.replace(/[^0-9]/g, "")}`, tone: "bg-green-100 text-green-600" },
    support.telegram && { label: "Telegram", value: support.telegram, icon: Send, href: support.telegram.startsWith("http") ? support.telegram : `https://t.me/${support.telegram.replace(/^@/, "")}`, tone: "bg-sky-100 text-sky-600" },
  ].filter(Boolean) as { label: string; value: string; icon: any; href: string; tone: string }[];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Help &amp; support</h1>
          <p className="text-sm text-text-secondary mt-1">
            Open a ticket and track replies. {isStaff ? "As staff you can see tickets across your hierarchy." : "You can see your own tickets here."}
          </p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          <Plus size={16} /> New ticket
        </button>
      </div>

      {(contacts.length > 0 || support.availability || support.instructions) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {contacts.map((c) => {
            const Icon = c.icon;
            return (
              <a key={c.label} href={c.href} target="_blank" rel="noreferrer" className="card flex items-center gap-4 hover:shadow-md transition">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${c.tone}`}>
                  <Icon size={19} />
                </div>
                <div>
                  <div className="text-sm font-semibold">{c.label}</div>
                  <div className="text-xs text-text-secondary">{c.value}</div>
                </div>
              </a>
            );
          })}
          {(support.availability || support.instructions) && (
            <div className="card flex items-start gap-4 md:col-span-3">
              <div className="w-10 h-10 rounded-full bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
                <LifeBuoy size={19} />
              </div>
              <div>
                {support.availability && <div className="text-sm font-semibold">{support.availability}</div>}
                {support.instructions && <div className="text-xs text-text-secondary mt-0.5 whitespace-pre-wrap">{support.instructions}</div>}
              </div>
            </div>
          )}
        </div>
      )}

      {notice && <div className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      <div className="card flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="label">Search</label>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Subject or category" />
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="in_progress">In progress</option>
            <option value="waiting_user">Waiting on user</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>
        <button className="btn-secondary" onClick={load}>
          Refresh
        </button>
        <span className="text-sm text-text-secondary ml-auto">{openCount} open</span>
      </div>

      <div className="card p-0 overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-sm text-text-secondary">Loading tickets…</div>
        ) : tickets.length === 0 ? (
          <div className="text-center py-12 text-sm text-text-secondary">
            <Headphones className="mx-auto mb-2 text-text-secondary" size={22} />
            No tickets yet. Open one if you need help.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Subject</th>
                  {isStaff && <th className="text-left px-5 py-3 font-medium">Requester</th>}
                  <th className="text-left px-5 py-3 font-medium">Category</th>
                  <th className="text-left px-5 py-3 font-medium">Priority</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Updated</th>
                  <th className="text-right px-5 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id} className="border-t border-border hover:bg-[#fafafa]">
                    <td className="px-5 py-3 font-medium max-w-[260px] truncate">{t.subject}</td>
                    {isStaff && (
                      <td className="px-5 py-3 text-text-secondary">
                        {t.userName}
                        <div className="text-xs capitalize">{t.userRole}</div>
                      </td>
                    )}
                    <td className="px-5 py-3 text-text-secondary">{t.category}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex px-2 py-1 rounded-md text-xs font-semibold capitalize ${
                          t.priority === "urgent" || t.priority === "high"
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-5 py-3 capitalize">{t.status.replace(/_/g, " ")}</td>
                    <td className="px-5 py-3 text-text-secondary">{new Date(t.updatedAt).toLocaleString()}</td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/support/${t.id}`} className="text-primary font-medium">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl my-8">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">New support ticket</h2>
              <button className="text-text-secondary" onClick={() => setOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={create}>
              <div>
                <label className="label">Subject</label>
                <input required className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Category</label>
                  <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    <option>General</option>
                    <option>Payments</option>
                    <option>Offers</option>
                    <option>Tracking</option>
                    <option>Technical</option>
                  </select>
                </div>
                <div>
                  <label className="label">Priority</label>
                  <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Message</label>
                <textarea required className="input min-h-[110px]" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              </div>
              <button className="btn-primary w-full justify-center py-2.5" disabled={busy}>
                {busy ? "Submitting…" : "Submit ticket"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
