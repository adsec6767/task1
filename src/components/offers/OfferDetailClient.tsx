"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Pencil, Plus, Trash2, X, Check, Ban, Archive } from "lucide-react";
import { formatMoney } from "@/lib/money";

type Offer = {
  id: string;
  offerNumber: number;
  name: string;
  advertiser: string | null;
  network: string | null;
  originalUrl: string;
  trackingUrl: string;
  postbackUrl: string | null;
  postbackSecret?: string;
  originalPayout: string;
  currency: string;
  countries: string[];
  category: string | null;
  description: string | null;
  allowedTraffic: string[];
  restrictions: string | null;
  status: string;
  autoApprove: boolean;
};

type Assignment = {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  payout: string;
  maxDownstreamPayout: string;
  cutbackClickPct: string;
  cutbackConvPct: string;
  cutbackClickFixed: string;
  cutbackConvFixed: string;
  active: boolean;
};

type Account = { id: string; fullName: string; role: string };

export function OfferDetailClient({
  offer,
  assignments,
  accounts,
  permissions,
  baseUrl,
}: {
  offer: Offer;
  assignments: Assignment[];
  accounts: Account[];
  permissions: { canEdit: boolean; canApprove: boolean; canAssign: boolean; canArchive: boolean };
  baseUrl: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);

  const [editForm, setEditForm] = useState({
    name: offer.name,
    advertiser: offer.advertiser ?? "",
    network: offer.network ?? "",
    originalUrl: offer.originalUrl,
    trackingUrl: offer.trackingUrl,
    postbackUrl: offer.postbackUrl ?? "",
    originalPayout: offer.originalPayout,
    category: offer.category ?? "",
    description: offer.description ?? "",
    restrictions: offer.restrictions ?? "",
    autoApprove: offer.autoApprove,
  });

  const emptyAssign = useMemo(
    () => ({
      userId: accounts[0]?.id ?? "",
      payout: "",
      maxDownstreamPayout: "",
      cutbackClickPct: "0",
      cutbackConvPct: "0",
      cutbackClickFixed: "0",
      cutbackConvFixed: "0",
      reason: "",
    }),
    [accounts]
  );
  const [assignForm, setAssignForm] = useState(emptyAssign);

  const postbackEndpoint = `${baseUrl}/api/postback`;
  const postbackExample = `${postbackEndpoint}?offer=${offer.id}&click_id={click_id}&tx_id={tx_id}&status=approved&ts={unix_ms}&signature={hmac_sha256}`;

  function reset() {
    setError("");
    setNotice("");
  }

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true);
    reset();
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed");
      setNotice("Saved successfully.");
      router.refresh();
      return data;
    } catch (e: any) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    const data = await call(`/api/offers/${offer.id}`, "PATCH", {
      name: editForm.name,
      advertiser: editForm.advertiser || null,
      network: editForm.network || null,
      originalUrl: editForm.originalUrl,
      trackingUrl: editForm.trackingUrl,
      postbackUrl: editForm.postbackUrl || null,
      originalPayout: Number(editForm.originalPayout),
      category: editForm.category || null,
      description: editForm.description || null,
      restrictions: editForm.restrictions || null,
      autoApprove: editForm.autoApprove,
    });
    if (data) setEditOpen(false);
  }

  async function setStatus(status: string) {
    const data = await call(`/api/offers/${offer.id}`, "PATCH", {
      status,
      rejectionReason: status === "rejected" ? rejectReason || "Rejected" : undefined,
    });
    if (data) setRejectOpen(false);
  }

  async function saveAssignment() {
    if (!assignForm.userId) {
      setError("Select an account first.");
      return;
    }
    const body = {
      userId: editing ? editing.userId : assignForm.userId,
      payout: Number(assignForm.payout),
      maxDownstreamPayout: Number(assignForm.maxDownstreamPayout),
      cutbackClickPct: Number(assignForm.cutbackClickPct),
      cutbackConvPct: Number(assignForm.cutbackConvPct),
      cutbackClickFixed: Number(assignForm.cutbackClickFixed),
      cutbackConvFixed: Number(assignForm.cutbackConvFixed),
      reason: assignForm.reason || undefined,
    };
    const data = editing
      ? await call(`/api/offers/${offer.id}/assignments/${editing.id}`, "PATCH", body)
      : await call(`/api/offers/${offer.id}/assignments`, "POST", body);
    if (data) {
      setAssignOpen(false);
      setEditing(null);
      setAssignForm(emptyAssign);
    }
  }

  async function revoke(a: Assignment) {
    if (!confirm(`Revoke ${a.userName}'s assignment? Existing clicks and conversions are preserved.`)) return;
    await call(`/api/offers/${offer.id}/assignments/${a.id}`, "DELETE");
  }

  function openEditAssignment(a: Assignment) {
    setEditing(a);
    setAssignForm({
      userId: a.userId,
      payout: a.payout,
      maxDownstreamPayout: a.maxDownstreamPayout,
      cutbackClickPct: a.cutbackClickPct,
      cutbackConvPct: a.cutbackConvPct,
      cutbackClickFixed: a.cutbackClickFixed,
      cutbackConvFixed: a.cutbackConvFixed,
      reason: "",
    });
    setAssignOpen(true);
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${label} copied.`);
    } catch {
      setError("Clipboard unavailable in this browser.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {permissions.canEdit && (
          <button className="btn-secondary" onClick={() => setEditOpen(true)}>
            <Pencil size={15} /> Edit offer
          </button>
        )}
        {permissions.canApprove && ["pending", "draft", "rejected"].includes(offer.status) && (
          <>
            <button className="btn-primary" disabled={busy} onClick={() => setStatus("active")}>
              <Check size={15} /> Approve & activate
            </button>
            <button className="btn-secondary text-danger" disabled={busy} onClick={() => setRejectOpen(true)}>
              <Ban size={15} /> Reject
            </button>
          </>
        )}
        {permissions.canApprove && offer.status === "active" && (
          <button className="btn-secondary" disabled={busy} onClick={() => setStatus("paused")}>
            Pause
          </button>
        )}
        {permissions.canArchive && offer.status !== "archived" && (
          <button className="btn-secondary text-danger" disabled={busy} onClick={() => setStatus("archived")}>
            <Archive size={15} /> Archive
          </button>
        )}
      </div>

      {notice && <div className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card xl:col-span-2">
          <h2 className="font-semibold mb-3">Offer details</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div>
              <dt className="text-text-secondary">Advertiser</dt>
              <dd className="font-medium">{offer.advertiser || "—"}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Network</dt>
              <dd className="font-medium">{offer.network || "—"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-text-secondary">Original URL</dt>
              <dd className="font-medium break-all">{offer.originalUrl}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-text-secondary">Tracking URL</dt>
              <dd className="font-medium break-all">{offer.trackingUrl}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Original payout</dt>
              <dd className="font-semibold text-primary">{formatMoney(offer.originalPayout, offer.currency)}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Auto approve conversions</dt>
              <dd className="font-medium">{offer.autoApprove ? "Enabled" : "Disabled"}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Countries</dt>
              <dd className="font-medium">{offer.countries?.length ? offer.countries.join(", ") : "All"}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Category</dt>
              <dd className="font-medium">{offer.category || "—"}</dd>
            </div>
            {offer.description && (
              <div className="sm:col-span-2">
                <dt className="text-text-secondary">Description</dt>
                <dd className="whitespace-pre-wrap mt-0.5">{offer.description}</dd>
              </div>
            )}
            {offer.restrictions && (
              <div className="sm:col-span-2">
                <dt className="text-text-secondary">Restrictions</dt>
                <dd className="whitespace-pre-wrap mt-0.5 text-danger">{offer.restrictions}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="card">
          <h2 className="font-semibold mb-3">Postback setup</h2>
          <p className="text-xs text-text-secondary mb-3">
            The advertiser must send a signed postback for every conversion. Signature payload:
            <code className="block mt-1 bg-[#fafafa] rounded-lg p-2 break-all">
              ts|offer_id|click_id|tx_id|status
            </code>
          </p>
          <label className="label">Endpoint</label>
          <div className="flex gap-2">
            <input readOnly value={postbackEndpoint} className="input text-xs" />
            <button className="btn-secondary px-3" onClick={() => copy(postbackEndpoint, "Endpoint")} type="button">
              <Copy size={14} />
            </button>
          </div>
          {offer.postbackSecret && (
            <>
              <label className="label mt-3">Secret key</label>
              <div className="flex gap-2">
                <input readOnly value={offer.postbackSecret} className="input text-xs font-mono" />
                <button className="btn-secondary px-3" onClick={() => copy(offer.postbackSecret!, "Secret")} type="button">
                  <Copy size={14} />
                </button>
              </div>
            </>
          )}
          <label className="label mt-3">Example request</label>
          <textarea readOnly value={postbackExample} className="input text-xs font-mono min-h-[92px]" />
          <button className="btn-secondary mt-2 w-full justify-center" onClick={() => copy(postbackExample, "Example")} type="button">
            <Copy size={14} /> Copy example
          </button>
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h2 className="font-semibold">Assignments &amp; payouts</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Payouts are capped by your own payout and cannot exceed the offer payout.
            </p>
          </div>
          {permissions.canAssign && accounts.length > 0 && (
            <button
              className="btn-primary"
              onClick={() => {
                setEditing(null);
                setAssignForm(emptyAssign);
                setAssignOpen(true);
              }}
            >
              <Plus size={15} /> Assign offer
            </button>
          )}
        </div>
        {assignments.length === 0 ? (
          <div className="text-center py-12 text-sm text-text-secondary">No assignments yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Account</th>
                  <th className="text-right px-5 py-3 font-medium">Payout</th>
                  <th className="text-right px-5 py-3 font-medium">Max downstream</th>
                  <th className="text-right px-5 py-3 font-medium">Click cutback</th>
                  <th className="text-right px-5 py-3 font-medium">Conversion cutback</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  {permissions.canAssign && <th className="text-right px-5 py-3 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="px-5 py-3">
                      <div className="font-medium">{a.userName}</div>
                      <div className="text-xs text-text-secondary capitalize">{a.userRole}</div>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">{formatMoney(a.payout, offer.currency)}</td>
                    <td className="px-5 py-3 text-right">{formatMoney(a.maxDownstreamPayout, offer.currency)}</td>
                    <td className="px-5 py-3 text-right">
                      {Number(a.cutbackClickPct) > 0 || Number(a.cutbackClickFixed) > 0
                        ? `${a.cutbackClickPct}% + ${formatMoney(a.cutbackClickFixed, offer.currency)}`
                        : "—"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {Number(a.cutbackConvPct) > 0 || Number(a.cutbackConvFixed) > 0
                        ? `${a.cutbackConvPct}% + ${formatMoney(a.cutbackConvFixed, offer.currency)}`
                        : "—"}
                    </td>
                    <td className="px-5 py-3">{a.active ? "Active" : "Revoked"}</td>
                    {permissions.canAssign && (
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <button className="p-1.5 rounded-md hover:bg-[#fafafa]" title="Edit" onClick={() => openEditAssignment(a)}>
                            <Pencil size={14} />
                          </button>
                          <button className="p-1.5 rounded-md hover:bg-red-50 text-danger" title="Revoke" onClick={() => revoke(a)}>
                            <Trash2 size={14} />
                          </button>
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

      {editOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 shadow-xl my-8">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">Edit offer</h2>
              <button className="text-text-secondary" onClick={() => setEditOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Name</label>
                <input className="input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
              </div>
              <div>
                <label className="label">Advertiser</label>
                <input className="input" value={editForm.advertiser} onChange={(e) => setEditForm({ ...editForm, advertiser: e.target.value })} />
              </div>
              <div>
                <label className="label">Network</label>
                <input className="input" value={editForm.network} onChange={(e) => setEditForm({ ...editForm, network: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Original URL</label>
                <input className="input" value={editForm.originalUrl} onChange={(e) => setEditForm({ ...editForm, originalUrl: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Tracking URL</label>
                <input className="input" value={editForm.trackingUrl} onChange={(e) => setEditForm({ ...editForm, trackingUrl: e.target.value })} />
              </div>
              <div>
                <label className="label">Original payout</label>
                <input type="number" step="0.01" className="input" value={editForm.originalPayout} onChange={(e) => setEditForm({ ...editForm, originalPayout: e.target.value })} />
              </div>
              <div>
                <label className="label">Category</label>
                <input className="input" value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Postback URL (advertiser side, optional)</label>
                <input className="input" value={editForm.postbackUrl} onChange={(e) => setEditForm({ ...editForm, postbackUrl: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Description</label>
                <textarea className="input min-h-[70px]" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="label">Restrictions</label>
                <textarea className="input min-h-[60px]" value={editForm.restrictions} onChange={(e) => setEditForm({ ...editForm, restrictions: e.target.value })} />
              </div>
              <label className="col-span-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={editForm.autoApprove} onChange={(e) => setEditForm({ ...editForm, autoApprove: e.target.checked })} />
                Automatically approve incoming conversions
              </label>
            </div>
            <button className="btn-primary w-full justify-center py-2.5 mt-5" disabled={busy} onClick={saveEdit}>
              {busy ? "Saving…" : "Save offer"}
            </button>
          </div>
        </div>
      )}

      {rejectOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <h2 className="text-lg font-bold mb-3">Reject offer</h2>
            <label className="label">Reason</label>
            <textarea className="input min-h-[90px]" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
            <div className="flex gap-2 mt-4">
              <button className="btn-secondary flex-1 justify-center" onClick={() => setRejectOpen(false)}>
                Cancel
              </button>
              <button className="btn-primary flex-1 justify-center" disabled={busy} onClick={() => setStatus("rejected")}>
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {assignOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl my-8">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">{editing ? "Edit assignment" : "Assign offer"}</h2>
              <button className="text-text-secondary" onClick={() => { setAssignOpen(false); setEditing(null); }}>
                <X size={20} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">Account</label>
                <select
                  className="input"
                  value={assignForm.userId}
                  disabled={Boolean(editing)}
                  onChange={(e) => setAssignForm({ ...assignForm, userId: e.target.value })}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} — {a.role}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Payout</label>
                  <input type="number" step="0.01" className="input" value={assignForm.payout} onChange={(e) => setAssignForm({ ...assignForm, payout: e.target.value })} />
                </div>
                <div>
                  <label className="label">Max downstream payout</label>
                  <input type="number" step="0.01" className="input" value={assignForm.maxDownstreamPayout} onChange={(e) => setAssignForm({ ...assignForm, maxDownstreamPayout: e.target.value })} />
                </div>
                <div>
                  <label className="label">Click cutback %</label>
                  <input type="number" step="0.01" className="input" value={assignForm.cutbackClickPct} onChange={(e) => setAssignForm({ ...assignForm, cutbackClickPct: e.target.value })} />
                </div>
                <div>
                  <label className="label">Click cutback fixed</label>
                  <input type="number" step="0.01" className="input" value={assignForm.cutbackClickFixed} onChange={(e) => setAssignForm({ ...assignForm, cutbackClickFixed: e.target.value })} />
                </div>
                <div>
                  <label className="label">Conversion cutback %</label>
                  <input type="number" step="0.01" className="input" value={assignForm.cutbackConvPct} onChange={(e) => setAssignForm({ ...assignForm, cutbackConvPct: e.target.value })} />
                </div>
                <div>
                  <label className="label">Conversion cutback fixed</label>
                  <input type="number" step="0.01" className="input" value={assignForm.cutbackConvFixed} onChange={(e) => setAssignForm({ ...assignForm, cutbackConvFixed: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Reason / note</label>
                <textarea className="input min-h-[60px]" value={assignForm.reason} onChange={(e) => setAssignForm({ ...assignForm, reason: e.target.value })} />
              </div>
              <button className="btn-primary w-full justify-center py-2.5" disabled={busy} onClick={saveAssignment}>
                {busy ? "Saving…" : editing ? "Update assignment" : "Assign offer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
