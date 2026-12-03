"use client";
import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      const from = params.get("from") || "/dashboard";
      router.push(from);
      router.refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-gradient-to-br from-[#f5f5f7] to-[#e8e8ed]">
      <div className="w-full max-w-[420px] bg-white rounded-3xl p-10 shadow-lg">
        <div className="w-16 h-16 rounded-2xl mx-auto mb-5 bg-gradient-to-br from-[#0071e3] to-[#00c7ff] flex items-center justify-center text-white font-bold text-2xl shadow-lg">
          T
        </div>
        <h1 className="text-2xl font-bold text-center mb-1">TASKSIO</h1>
        <p className="text-sm text-text-secondary text-center mb-7">
          Affiliate Management Platform
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>
          {err && (
            <div className="text-danger text-sm text-center py-2 bg-[#fff2f0] rounded-lg">
              {err}
            </div>
          )}
          <button type="submit" className="btn-primary w-full justify-center py-3" disabled={busy}>
            {busy ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}

// Ye naya wrapper hai jo Vercel ko khush karega
export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
