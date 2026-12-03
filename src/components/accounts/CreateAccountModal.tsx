"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

type AccountOption = { id: string; fullName: string; role: string };

const CREATABLE: Record<string, string[]> = {
  owner: ["admin"],
  admin: ["employee", "publisher", "affiliate"],
  employee: ["publisher", "affiliate"],
  publisher: ["affiliate"],
  affiliate: [],
};

export function CreateAccountModal({
  me,
}: {
  me: { id: string; fullName: string; role: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    role: "",
    parentId: me.id,
    whatsapp: "",
    company: "",
    notes: "",
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/accounts?pageSize=100", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setAccounts(
            (data.accounts ?? []).map((a: any) => ({ id: a.id, fullName: a.fullName, role: a.role }))
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);

  const parents = useMemo<AccountOption[]>(() => {
    const map = new Map<string, AccountOption>();
    map.set(me.id, { id: me.id, fullName: `${me.fullName} (me)`, role: me.role });
    for (const a of accounts) map.set(a.id, a);
    return Array.from(map.values());
  }, [accounts, me]);

  const selectedParent = parents.find((p) => p.id === form.parentId);
  const parentRole = selectedParent?.role ?? me.role;

  const roles = useMemo(() => {
    const mine = new Set(CREATABLE[me.role] ?? []);
    return (CREATABLE[parentRole] ?? []).filter((r) => mine.has(r));
  }, [me.role, parentRole]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          role: form.role || roles[0],
          whatsapp: form.whatsapp || undefined,
          company: form.company || undefined,
          notes: form.notes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create account");
      setOpen(false);
      setForm({
        fullName: "",
        username: "",
        email: "",
        password: "",
        role: "",
        parentId: me.id,
        whatsapp: "",
        company: "",
        notes: "",
      });
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>
        <Plus size={16} /> Add account
      </button>

      {open && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl my-8">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">Create account</h2>
              <button className="text-text-secondary hover:text-text" onClick={() => setOpen(false)}>
                <X size={20} />
              </button>
            </div>
            {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2 mb-4">{error}</div>}
            <form className="space-y-3" onSubmit={submit}>
              <div>
                <label className="label">Parent account</label>
                <select
                  className="input"
                  value={form.parentId}
                  onChange={(e) => setForm({ ...form, parentId: e.target.value, role: "" })}
                >
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} — {p.role}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Role</label>
                <select
                  className="input"
                  value={form.role || roles[0] || ""}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  required
                >
                  {roles.length === 0 && <option value="">No roles available</option>}
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Full name</label>
                  <input
                    required
                    className="input"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Username</label>
                  <input
                    required
                    className="input"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="label">Email</label>
                <input
                  required
                  type="email"
                  className="input"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Temporary password (min 10 chars)</label>
                <input
                  required
                  type="password"
                  minLength={10}
                  className="input"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">WhatsApp</label>
                  <input
                    className="input"
                    value={form.whatsapp}
                    onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Company</label>
                  <input
                    className="input"
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="label">Notes</label>
                <textarea
                  className="input min-h-[70px]"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <button className="btn-primary w-full justify-center py-2.5" disabled={busy || roles.length === 0}>
                {busy ? "Creating…" : "Create account"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
