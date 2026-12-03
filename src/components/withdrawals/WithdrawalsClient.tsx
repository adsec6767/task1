"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Banknote, Check, CreditCard, Plus, X } from "lucide-react";
import { formatMoney } from "@/lib/money";

type Withdrawal = {
  id: string;
  amount: string;
  currency: string;
  method: string;
  details: Record<string, string> | null;
  status: string;
  txRef: string | null;
  internalNotes: string | null;
  rejectionReason: string | null;
  requestedAt: string;
  processedAt: string | null;
  userId: string;
  userName: string;
  userRole: string;
};

type Summary = {
  availableBalance: number;
  approvedEarnings: number;
  pendingEarnings: number;
  paidAmount: number;
  reservedAmount: number;
};

export function WithdrawalsClient({
  canReview,
  canRequest,
  currency,
}: {
  canReview: boolean;
  canRequest: boolean;
  currency: string;
}) {
  const params = useSearchParams();
  const [rows, setRows] = useState<Withdrawal[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [minWithdrawal, setMinWithdrawal] = useState("0");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ amount: "", method: "upi", details: "" });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (status) qs.set("status", status);
      const [w, f] = await Promise.all([
        fetch(`/api/withdrawals?${qs.toString()}`, { cache: "no-store" }).then((r) => r.json()),
        canRequest ? fetch("/api/finance", { cache: "no-store" }).then((r) => r.json()) : Promise.resolve(null),
      ]);
      setRows(w.withdrawals ?? []);
      if (f) {
        setSummary(f.summary);
        setMinWithdrawal(f.settings?.minWithdrawal ?? "0");
      }
    } catch {
      setError("Could not load withdrawals.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function request(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(form.amount),
          method: form.method,
          details: { details: form.details },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setOpen(false);
      setForm({ amount: "", method: "upi", details: "" });
      setNotice("Withdrawal requested. Your balance has been reserved.");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function review(w: Withdrawal, action: "approve" | "reject" | "process" | "pay") {
    let reference: string | undefined;
    let note: string | undefined;
    if (action === "reject") {
      const reason = window.prompt("Reason for rejection");
      if (reason === null) return;
      note = reason || undefined;
    }
    if (action === "pay") {
      const ref = window.prompt("Payment reference / transaction ID");
      if (ref === null) return;
      reference = ref || undefined;
      const n = window.prompt("Internal note (optional)");
      note = n || undefined;
    }
    setBusyId(w.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/withdrawals/${w.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reference, note }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Review failed");
      setNotice(`Withdrawal ${data.status}.`);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Withdrawals</h1>
          <p className="text-sm text-text-secondary mt-1">
            Request payouts and review requests inside your hierarchy. Balances are reserved when requested.
          </p>
        </div>
        {canRequest && (
          <button className="btn-primary" onClick={() => setOpen(true)}>
            <Plus size={16} /> Request withdrawal
          </button>
        )}
      </div>

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="card py-3">
            <div className="text-xs uppercase text-text-secondary">Available</div>
            <div className="text-xl font-bold mt-1">{formatMoney(summary.availableBalance, currency)}</div>
          </div>
          <div className="card py-3">
            <div className="text-xs uppercase text-text-secondary">Approved earnings</div>
            <div className="text-xl font-bold mt-1">{formatMoney(summary.approvedEarnings, currency)}</div>
          </div>
          <div className="card py-3">
            <div className="text-xs uppercase text-text-secondary">Pending earnings</div>
            <div className="text-xl font-bold mt-1">{formatMoney(summary.pendingEarnings, currency)}</div>
          </div>
          <div className="card py-3">
            <div className="text-xs uppercase text-text-secondary">Paid out</div>
            <div className="text-xl font-bold mt-1">{formatMoney(summary.paidAmount, currency)}</div>
          </div>
        </div>
      )}

      {notice && <div className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      <div className="card flex items-end gap-3">
        <div>
          <label className="label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="processing">Processing</option>
            <option value="paid">Paid</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <button className="btn-secondary" onClick={load}>
          Refresh
        </button>
      </div>

      <div className="card p-0 overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-sm text-text-secondary">Loading withdrawals…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-12 text-sm text-text-secondary">No withdrawal requests yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Requested</th>
                  <th className="text-left px-5 py-3 font-medium">Account</th>
                  <th className="text-left px-5 py-3 font-medium">Method</th>
                  <th className="text-right px-5 py-3 font-medium">Amount</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Reference</th>
                  {canReview && <th className="text-right px-5 py-3 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => (
                  <tr key={w.id} className="border-t border-border align-top">
                    <td className="px-5 py-3 text-text-secondary whitespace-nowrap">
                      {new Date(w.requestedAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3">
                      <div className="font-medium">{w.userName}</div>
                      <div className="text-xs text-text-secondary capitalize">{w.userRole}</div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="capitalize flex items-center gap-1.5">
                        <CreditCard size={13} /> {w.method}
                      </div>
                      {w.details?.details && (
                        <div className="text-xs text-text-secondary mt-0.5 max-w-[200px] truncate" title={w.details.details}>
                          {w.details.details}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">{formatMoney(w.amount, w.currency)}</td>
                    <td className="px-5 py-3 capitalize">
                      <span
                        className={`inline-flex px-2 py-1 rounded-md text-xs font-semibold ${
                          w.status === "paid"
                            ? "bg-green-100 text-green-700"
                            : w.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : w.status === "pending"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {w.status}
                      </span>
                      {w.rejectionReason && (
                        <div className="text-xs text-danger mt-0.5 max-w-[160px]">{w.rejectionReason}</div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-text-secondary">{w.txRef || "—"}</td>
                    {canReview && (
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex gap-1">
                          {w.status === "pending" && (
                            <>
                              <button
                                className="p-1.5 rounded-md hover:bg-green-50 text-green-700"
                                title="Approve"
                                disabled={busyId === w.id}
                                onClick={() => review(w, "approve")}
                              >
                                <Check size={14} />
                              </button>
                              <button
                                className="p-1.5 rounded-md hover:bg-red-50 text-danger"
                                title="Reject"
                                disabled={busyId === w.id}
                                onClick={() => review(w, "reject")}
                              >
                                <X size={14} />
                              </button>
                            </>
                          )}
                          {w.status === "approved" && (
                            <button className="btn-secondary py-1 px-2 text-xs" disabled={busyId === w.id} onClick={() => review(w, "process")}>
                              Process
                            </button>
                          )}
                          {(w.status === "approved" || w.status === "processing") && (
                            <button className="btn-primary py-1 px-2 text-xs" disabled={busyId === w.id} onClick={() => review(w, "pay")}>
                              <Banknote size={13} /> Mark paid
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">Request withdrawal</h2>
              <button className="text-text-secondary" onClick={() => setOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={request}>
              <div>
                <label className="label">Amount ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  className="input"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
                <p className="text-xs text-text-secondary mt-1">
                  Minimum {formatMoney(minWithdrawal, currency)} · Available {formatMoney(summary?.availableBalance ?? 0, currency)}
                </p>
              </div>
              <div>
                <label className="label">Method</label>
                <select className="input" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                  <option value="upi">UPI</option>
                  <option value="bank">Bank transfer</option>
                  <option value="paypal">PayPal</option>
                  <option value="usdt">USDT</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="label">Payment details</label>
                <textarea
                  required
                  className="input min-h-[80px]"
                  placeholder="UPI ID, account number/IFSC, wallet address…"
                  value={form.details}
                  onChange={(e) => setForm({ ...form, details: e.target.value })}
                />
              </div>
              <button className="btn-primary w-full justify-center py-2.5" disabled={!canRequest}>
                Submit request
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
