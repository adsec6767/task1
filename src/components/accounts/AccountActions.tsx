"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, KeyRound, Ban, Archive, X } from "lucide-react";

type Account = {
  id: string;
  fullName: string;
  role: string;
  status: string;
  whatsapp: string | null;
  company: string | null;
  notes: string | null;
};

export function AccountActions({
  account,
  canManage,
  isSelf,
}: {
  account: Account;
  canManage: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    fullName: account.fullName,
    whatsapp: account.whatsapp ?? "",
    company: account.company ?? "",
    notes: account.notes ?? "",
    status: account.status,
  });
  const [password, setPassword] = useState("");

  if (!canManage) return null;

  async function patch(body: Record<string, unknown>, close: () => void) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/accounts/${account.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      close();
      router.refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function archive() {
    if (!confirm("Archive this account? Financial history stays intact and the account is signed out.")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/accounts/${account.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Archive failed");
      router.refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" onClick={() => setEditOpen(true)}>
          <Pencil size={15} /> Edit
        </button>
        {!isSelf && (
          <button className="btn-secondary" onClick={() => setPassOpen(true)}>
            <KeyRound size={15} /> Reset password
          </button>
        )}
        {!isSelf && account.role !== "owner" && account.status === "active" && (
          <button
            className="btn-secondary text-amber-700"
            onClick={() => patch({ status: "suspended" }, () => undefined)}
            disabled={busy}
          >
            <Ban size={15} /> Suspend
          </button>
        )}
        {!isSelf && account.role !== "owner" && (
          <button className="btn-secondary text-danger" onClick={archive} disabled={busy}>
            <Archive size={15} /> Archive
          </button>
        )}
      </div>

      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2 mt-3">{error}</div>}

      {editOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl my-8">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">Edit account</h2>
              <button className="text-text-secondary" onClick={() => setEditOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">Full name</label>
                <input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">WhatsApp</label>
                  <input className="input" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
                </div>
                <div>
                  <label className="label">Company</label>
                  <input className="input" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Status</label>
                <select
                  className="input"
                  value={form.status}
                  disabled={isSelf || account.role === "owner"}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="label">Internal notes</label>
                <textarea className="input min-h-[80px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <button
                className="btn-primary w-full justify-center py-2.5"
                disabled={busy}
                onClick={() =>
                  patch(
                    {
                      fullName: form.fullName,
                      whatsapp: form.whatsapp || null,
                      company: form.company || null,
                      notes: form.notes || null,
                      status: form.status,
                    },
                    () => setEditOpen(false)
                  )
                }
              >
                {busy ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {passOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">Reset password</h2>
              <button className="text-text-secondary" onClick={() => setPassOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <label className="label">New password (min 10 chars)</label>
            <input
              type="password"
              minLength={10}
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-text-secondary mt-2">
              All existing sessions for this account will be signed out.
            </p>
            <button
              className="btn-primary w-full justify-center py-2.5 mt-4"
              disabled={busy || password.length < 10}
              onClick={() => patch({ password }, () => setPassOpen(false))}
            >
              {busy ? "Updating…" : "Update password"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
