"use client";
import { useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Link as LinkIcon, Pencil, Plus, Power, X } from "lucide-react";

type Link = {
  id: string;
  code: string;
  domain: string;
  title: string | null;
  destination: string;
  active: boolean;
  clickCount: number;
  uniqueClickCount: number;
  lastClickAt: string | null;
  offerId: string | null;
  offerName: string | null;
  ownerName: string;
};
type Offer = { id: string; name: string; originalUrl: string; trackingUrl: string; status: string };
type Domain = { id: string; host: string; baseUrl: string };

export function ShortenerClient() {
  const [links, setLinks] = useState<Link[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<Link | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    offerId: "",
    domainId: "",
    code: "",
    title: "",
    destination: "",
  });
  const [editForm, setEditForm] = useState({ title: "", destination: "", active: true });

  async function load() {
    setLoading(true);
    try {
      const [l, o, d] = await Promise.all([
        fetch("/api/short-links", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/offers?pageSize=100", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/domains", { cache: "no-store" }).then((r) => r.json()),
      ]);
      setLinks(l.links ?? []);
      setOffers((o.offers ?? []).filter((x: Offer) => x.status === "active"));
      setDomains(d.domains ?? []);
    } catch {
      setError("Could not load short links.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const baseByHost = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of domains) map.set(d.host, d.baseUrl);
    return map;
  }, [domains]);

  const filtered = links.filter((l) => {
    if (!q.trim()) return true;
    const needle = q.toLowerCase();
    return (
      l.code.toLowerCase().includes(needle) ||
      (l.title ?? "").toLowerCase().includes(needle) ||
      (l.offerName ?? "").toLowerCase().includes(needle)
    );
  });

  function shortUrl(l: Link) {
    const base = baseByHost.get(l.domain) ?? `http://${l.domain}`;
    return `${base.replace(/\/$/, "")}/go/${l.code}`;
  }

  function selectedOffer() {
    return offers.find((o) => o.id === form.offerId);
  }

  function safeHost(url: string) {
    try {
      return new URL(url).hostname;
    } catch {
      return "advertiser domain";
    }
  }

  function openCreate() {
    const first = offers[0];
    const domain = domains[0];
    setForm({
      offerId: first?.id ?? "",
      domainId: domain?.id ?? "",
      code: "",
      title: first?.name ?? "",
      destination: first?.trackingUrl ?? first?.originalUrl ?? "",
    });
    setCreateOpen(true);
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/short-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offerId: form.offerId,
          domainId: form.domainId,
          code: form.code || undefined,
          title: form.title || undefined,
          destination: form.destination,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create link");
      setCreateOpen(false);
      setNotice(`Link created: ${data.shortUrl}`);
      load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editOpen) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/short-links/${editOpen.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update link");
      setEditOpen(null);
      setNotice("Link updated.");
      load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function disable(l: Link) {
    if (!confirm(`Disable /go/${l.code}? Existing clicks are preserved.`)) return;
    setError("");
    try {
      const res = await fetch(`/api/short-links/${l.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not disable link");
      setNotice("Link disabled.");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Copied to clipboard.");
    } catch {
      setError("Clipboard unavailable.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Short links</h1>
          <p className="text-sm text-text-secondary mt-1">
            Permanent tracking links. The destination can be edited at any time without changing the short URL.
          </p>
        </div>
        <button className="btn-primary" onClick={openCreate} disabled={offers.length === 0 || domains.length === 0}>
          <Plus size={16} /> New link
        </button>
      </div>

      {notice && <div className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}
      {offers.length === 0 && (
        <div className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
          You need at least one active offer assigned to you before creating a short link.
        </div>
      )}
      {domains.length === 0 && (
        <div className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
          No verified shortener domain is configured. Ask the owner to verify a domain in Settings.
        </div>
      )}

      <div className="card">
        <input
          className="input"
          placeholder="Search by code, title or offer"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="card text-center py-12 text-sm text-text-secondary">Loading links…</div>
      ) : filtered.length === 0 ? (
        <div className="card text-center py-12 text-sm text-text-secondary">
          No short links yet. Create one from an active offer.
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#fafafa] text-text-secondary">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Link</th>
                  <th className="text-left px-5 py-3 font-medium">Offer</th>
                  <th className="text-left px-5 py-3 font-medium">Destination</th>
                  <th className="text-right px-5 py-3 font-medium">Clicks</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-right px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id} className="border-t border-border align-top">
                    <td className="px-5 py-3">
                      <div className="font-medium flex items-center gap-1.5">
                        <LinkIcon size={14} className="text-text-secondary" />
                        {l.title || l.code}
                      </div>
                      <div className="text-xs text-text-secondary mt-0.5">/go/{l.code}</div>
                    </td>
                    <td className="px-5 py-3 text-text-secondary">{l.offerName || "—"}</td>
                    <td className="px-5 py-3 max-w-[260px]">
                      <div className="truncate text-xs text-text-secondary" title={l.destination}>
                        {l.destination}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="font-semibold">{l.clickCount}</div>
                      <div className="text-xs text-text-secondary">{l.uniqueClickCount} unique</div>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex px-2 py-1 rounded-md text-xs font-semibold ${l.active ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>
                        {l.active ? "active" : "disabled"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button className="p-1.5 rounded-md hover:bg-[#fafafa]" title="Copy link" onClick={() => copy(shortUrl(l))}>
                          <Copy size={14} />
                        </button>
                        <a className="p-1.5 rounded-md hover:bg-[#fafafa]" title="Open" href={shortUrl(l)} target="_blank" rel="noreferrer">
                          <ExternalLink size={14} />
                        </a>
                        <button
                          className="p-1.5 rounded-md hover:bg-[#fafafa]"
                          title="Edit"
                          onClick={() => {
                            setEditForm({ title: l.title ?? "", destination: l.destination, active: l.active });
                            setEditOpen(l);
                          }}
                        >
                          <Pencil size={14} />
                        </button>
                        {l.active && (
                          <button className="p-1.5 rounded-md hover:bg-red-50 text-danger" title="Disable" onClick={() => disable(l)}>
                            <Power size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl my-8">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">New short link</h2>
              <button className="text-text-secondary" onClick={() => setCreateOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={create}>
              <div>
                <label className="label">Offer</label>
                <select
                  className="input"
                  value={form.offerId}
                  onChange={(e) => {
                    const offer = offers.find((o) => o.id === e.target.value);
                    setForm({
                      ...form,
                      offerId: e.target.value,
                      title: offer?.name ?? form.title,
                      destination: offer?.trackingUrl ?? offer?.originalUrl ?? form.destination,
                    });
                  }}
                  required
                >
                  {offers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Domain</label>
                <select
                  className="input"
                  value={form.domainId}
                  onChange={(e) => setForm({ ...form, domainId: e.target.value })}
                  required
                >
                  {domains.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.host}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Custom code (optional)</label>
                  <input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="auto" />
                </div>
                <div>
                  <label className="label">Title</label>
                  <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Destination URL</label>
                <input
                  type="url"
                  required
                  className="input"
                  value={form.destination}
                  onChange={(e) => setForm({ ...form, destination: e.target.value })}
                />
                <p className="text-xs text-text-secondary mt-1">
                  Must be on the same advertiser domain as the offer
                  {selectedOffer() ? ` (${safeHost(selectedOffer()!.trackingUrl)})` : ""}. This prevents open redirects.
                </p>
              </div>
              <button className="btn-primary w-full justify-center py-2.5" disabled={busy}>
                {busy ? "Creating…" : "Create link"}
              </button>
            </form>
          </div>
        </div>
      )}

      {editOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">Edit /go/{editOpen.code}</h2>
              <button className="text-text-secondary" onClick={() => setEditOpen(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">Title</label>
                <input className="input" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
              </div>
              <div>
                <label className="label">Destination URL</label>
                <input
                  type="url"
                  className="input"
                  value={editForm.destination}
                  onChange={(e) => setEditForm({ ...editForm, destination: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editForm.active}
                  onChange={(e) => setEditForm({ ...editForm, active: e.target.checked })}
                />
                Link is active
              </label>
              <button className="btn-primary w-full justify-center py-2.5" disabled={busy} onClick={saveEdit}>
                {busy ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
