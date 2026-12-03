"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, RotateCcw, X } from "lucide-react";
import { formatMoney } from "@/lib/money";

type Conversion = {
  id: string;
  txId: string;
  status: string;
  amount: string;
  payoutAtTime: string;
  currency: string;
  country: string | null;
  device: string | null;
  createdAt: string;
  userName: string;
  offerName: string;
  offerId: string;
  clickId: string | null;
};

export function ConversionsClient({ canManage }: { canManage: boolean }) {
  const params = useSearchParams();
  const [rows, setRows] = useState<Conversion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (status) qs.set("status", status);
      if (from) qs.set("from", from);
      if (to) qs.set("to", `${to}T23:59:59`);
      qs.set("pageSize", "100");
      const res = await fetch(`/api/conversions?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load conversions");
      setRows(data.conversions ?? []);
      setTotal(data.pagination?.total ?? 0);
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

  async function review(c: Conversion, action: "approve" | "reject" | "reverse") {
    let reason: string | undefined;
    if (action === "reject" || action === "reverse") {
      const input = window.prompt(action === "reject" ? "Reason for rejection" : "Reason for reversal");
      if (input === null) return;
      reason = input || undefined;
    } else if (!window.confirm(`Approve ${formatMoney(c.amount, c.currency)} for ${c.userName}?`)) {
      return;
    }
    setBusyId(c.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/conversions/${c.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Review failed");
      setNotice(`Conversion ${data.status}.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Conversions</h1>
        <p className="text-sm text-text-secondary mt-1">
          Recorded postback conversions, scoped to your account hierarchy.
        </p>
      </div>

      {notice && <div className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      <div className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="reversed">Reversed</option>
          </select>
        </div>
        <div>
          <label className="label">From</label>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="label">To</label>
          <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button className="btn-primary" onClick={load}>
          Apply
        </button>
        <span className="text-sm text-text-secondary ml-auto">{total} total</span>
      </div>

      <div className="card p-0 overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-sm text-text-secondary">Loading conversions…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-12 text-sm text-text-secondary">No conversions match these filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Date</th>
                  <th className="text-left px-5 py-3 font-medium">Offer</th>
                  <th className="text-left px-5 py-3 font-medium">Account</th>
                  <th className="text-left px-5 py-3 font-medium">Transaction</th>
                  <th className="text-left px-5 py-3 font-medium">Geo / device</th>
                  <th className="text-right px-5 py-3 font-medium">Payout</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  {canManage && <th className="text-right px-5 py-3 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="px-5 py-3 text-text-secondary whitespace-nowrap">
                      {new Date(c.createdAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3 font-medium">{c.offerName}</td>
                    <td className="px-5 py-3 text-text-secondary">{c.userName}</td>
                    <td className="px-5 py-3 text-xs font-mono text-text-secondary max-w-[160px] truncate" title={c.txId}>
                      {c.txId}
                    </td>
                    <td className="px-5 py-3 text-text-secondary">
                      {c.country || "—"} · {c.device || "—"}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">{formatMoney(c.amount, c.currency)}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex px-2 py-1 rounded-md text-xs font-semibold capitalize ${
                          c.status === "approved"
                            ? "bg-green-100 text-green-700"
                            : c.status === "pending"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-red-100 text-red-700"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex gap-1">
                          {c.status === "pending" && (
                            <>
                              <button
                                className="p-1.5 rounded-md hover:bg-green-50 text-green-700"
                                title="Approve"
                                disabled={busyId === c.id}
                                onClick={() => review(c, "approve")}
                              >
                                <Check size={14} />
                              </button>
                              <button
                                className="p-1.5 rounded-md hover:bg-red-50 text-danger"
                                title="Reject"
                                disabled={busyId === c.id}
                                onClick={() => review(c, "reject")}
                              >
                                <X size={14} />
                              </button>
                            </>
                          )}
                          {c.status === "approved" && (
                            <button
                              className="p-1.5 rounded-md hover:bg-amber-50 text-amber-700"
                              title="Reverse"
                              disabled={busyId === c.id}
                              onClick={() => review(c, "reverse")}
                            >
                              <RotateCcw size={14} />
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
    </div>
  );
}
