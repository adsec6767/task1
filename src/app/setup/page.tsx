"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SetupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ token: "", fullName: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/bootstrap-owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bootstrap failed");
      router.push("/login");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-gradient-to-br from-[#f5f5f7] to-[#e8e8ed]">
      <div className="w-full max-w-[460px] bg-white rounded-3xl p-10 shadow-lg">
        <h1 className="text-2xl font-bold mb-1">Owner Bootstrap</h1>
        <p className="text-sm text-text-secondary mb-6">
          One-time setup. This page self-disables once an owner exists.
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="label">Bootstrap Token</label>
            <input
              className="input"
              type="password"
              value={form.token}
              onChange={(e) => setForm({ ...form, token: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Full Name</label>
            <input
              className="input"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Password (min 10 chars)</label>
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              minLength={10}
            />
          </div>
          {err && (
            <div className="text-danger text-sm text-center py-2 bg-[#fff2f0] rounded-lg">
              {err}
            </div>
          )}
          <button className="btn-primary w-full justify-center py-3" disabled={busy}>
            {busy ? "Creating..." : "Create Owner"}
          </button>
        </form>
      </div>
    </div>
  );
}