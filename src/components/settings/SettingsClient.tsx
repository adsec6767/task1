"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Globe, Plus, Trash2 } from "lucide-react";

type Platform = { platformName: string; currency: string; minWithdrawal: string; announcement: string | null };
type Support = { email: string | null; whatsapp: string | null; telegram: string | null; availability: string | null; instructions: string | null };
type Domain = { id: string; host: string; baseUrl: string; status: string; isPrimary: boolean };

export function SettingsClient({
  platform,
  support,
  domains,
  canPlatform,
  canSupport,
  canDomains,
}: {
  platform: Platform;
  support: Support;
  domains: Domain[];
  canPlatform: boolean;
  canSupport: boolean;
  canDomains: boolean;
}) {
  const router = useRouter();
  const [platformForm, setPlatformForm] = useState({
    platformName: platform.platformName,
    currency: platform.currency,
    minWithdrawal: platform.minWithdrawal,
    announcement: platform.announcement ?? "",
  });
  const [supportForm, setSupportForm] = useState({
    email: support.email ?? "",
    whatsapp: support.whatsapp ?? "",
    telegram: support.telegram ?? "",
    availability: support.availability ?? "",
    instructions: support.instructions ?? "",
  });
  const [domainForm, setDomainForm] = useState({ host: "", baseUrl: "", status: "verified", isPrimary: false });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function flash(message: string) {
    setNotice(message);
    setError("");
    router.refresh();
  }

  async function savePlatform(e: React.FormEvent) {
    e.preventDefault();
    setBusy("platform");
    setError("");
    try {
      const res = await fetch("/api/settings/platform", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...platformForm, minWithdrawal: Number(platformForm.minWithdrawal) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save settings");
      flash("Platform settings saved.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  async function saveSupport(e: React.FormEvent) {
    e.preventDefault();
    setBusy("support");
    setError("");
    try {
      const res = await fetch("/api/settings/support", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: supportForm.email || null,
          whatsapp: supportForm.whatsapp || null,
          telegram: supportForm.telegram || null,
          availability: supportForm.availability || null,
          instructions: supportForm.instructions || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save support settings");
      flash("Support settings saved.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  async function addDomain(e: React.FormEvent) {
    e.preventDefault();
    setBusy("domain");
    setError("");
    try {
      const res = await fetch("/api/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...domainForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add domain");
      setDomainForm({ host: "", baseUrl: "", status: "verified", isPrimary: false });
      flash("Domain added.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  async function domainAction(id: string, body: Record<string, unknown> | null, method: "PATCH" | "DELETE") {
    setBusy(id);
    setError("");
    try {
      const res = await fetch(`/api/domains/${id}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Domain update failed");
      flash("Domain updated.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-text-secondary mt-1">
          Platform-wide configuration. Only authorized roles can change each section.
        </p>
      </div>

      {notice && <div className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <form className="card space-y-3" onSubmit={savePlatform}>
          <h2 className="font-semibold">Platform</h2>
          <div>
            <label className="label">Platform name</label>
            <input className="input" disabled={!canPlatform} value={platformForm.platformName} onChange={(e) => setPlatformForm({ ...platformForm, platformName: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Currency</label>
              <input className="input" disabled={!canPlatform} maxLength={3} value={platformForm.currency} onChange={(e) => setPlatformForm({ ...platformForm, currency: e.target.value.toUpperCase() })} />
            </div>
            <div>
              <label className="label">Minimum withdrawal</label>
              <input type="number" step="0.01" className="input" disabled={!canPlatform} value={platformForm.minWithdrawal} onChange={(e) => setPlatformForm({ ...platformForm, minWithdrawal: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Announcement</label>
            <textarea className="input min-h-[80px]" disabled={!canPlatform} value={platformForm.announcement} onChange={(e) => setPlatformForm({ ...platformForm, announcement: e.target.value })} />
          </div>
          {canPlatform && (
            <button className="btn-primary" disabled={busy === "platform"}>
              {busy === "platform" ? "Saving…" : "Save platform settings"}
            </button>
          )}
        </form>

        <form className="card space-y-3" onSubmit={saveSupport}>
          <h2 className="font-semibold">Support contact</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Email</label>
              <input className="input" disabled={!canSupport} value={supportForm.email} onChange={(e) => setSupportForm({ ...supportForm, email: e.target.value })} />
            </div>
            <div>
              <label className="label">WhatsApp</label>
              <input className="input" disabled={!canSupport} value={supportForm.whatsapp} onChange={(e) => setSupportForm({ ...supportForm, whatsapp: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Telegram</label>
            <input className="input" disabled={!canSupport} value={supportForm.telegram} onChange={(e) => setSupportForm({ ...supportForm, telegram: e.target.value })} />
          </div>
          <div>
            <label className="label">Availability</label>
            <input className="input" disabled={!canSupport} value={supportForm.availability} onChange={(e) => setSupportForm({ ...supportForm, availability: e.target.value })} />
          </div>
          <div>
            <label className="label">Instructions</label>
            <textarea className="input min-h-[70px]" disabled={!canSupport} value={supportForm.instructions} onChange={(e) => setSupportForm({ ...supportForm, instructions: e.target.value })} />
          </div>
          {canSupport && (
            <button className="btn-primary" disabled={busy === "support"}>
              {busy === "support" ? "Saving…" : "Save support settings"}
            </button>
          )}
        </form>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <Globe size={16} />
          <h2 className="font-semibold">Shortener domains</h2>
        </div>
        <div className="p-5 space-y-4">
          {domains.length === 0 ? (
            <p className="text-sm text-text-secondary">No domains configured yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {domains.map((d) => (
                <div key={d.id} className="py-3 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[180px]">
                    <div className="font-medium flex items-center gap-2">
                      {d.host}
                      {d.isPrimary && <span className="text-[10px] bg-primary/10 text-primary rounded px-1.5 py-0.5 font-semibold">PRIMARY</span>}
                    </div>
                    <div className="text-xs text-text-secondary break-all">{d.baseUrl}</div>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded-md font-semibold ${
                      d.status === "verified" ? "bg-green-100 text-green-700" : d.status === "pending" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"
                    }`}
                  >
                    {d.status}
                  </span>
                  {canDomains && (
                    <div className="flex gap-1">
                      {!d.isPrimary && d.status === "verified" && (
                        <button className="btn-secondary py-1 px-2 text-xs" disabled={busy === d.id} onClick={() => domainAction(d.id, { isPrimary: true }, "PATCH")}>
                          Make primary
                        </button>
                      )}
                      {d.status !== "verified" && (
                        <button className="btn-secondary py-1 px-2 text-xs text-green-700" disabled={busy === d.id} onClick={() => domainAction(d.id, { status: "verified" }, "PATCH")}>
                          <Check size={12} /> Verify
                        </button>
                      )}
                      <button className="p-1.5 rounded-md hover:bg-red-50 text-danger" title="Disable" disabled={busy === d.id} onClick={() => domainAction(d.id, null, "DELETE")}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {canDomains && (
            <form className="border-t border-border pt-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end" onSubmit={addDomain}>
              <div>
                <label className="label">Host</label>
                <input required className="input" placeholder="go.example.com" value={domainForm.host} onChange={(e) => setDomainForm({ ...domainForm, host: e.target.value })} />
              </div>
              <div>
                <label className="label">Base URL</label>
                <input required className="input" placeholder="https://go.example.com" value={domainForm.baseUrl} onChange={(e) => setDomainForm({ ...domainForm, baseUrl: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={domainForm.status} onChange={(e) => setDomainForm({ ...domainForm, status: e.target.value })}>
                  <option value="verified">Verified</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
              <button className="btn-primary justify-center" disabled={busy === "domain"}>
                <Plus size={15} /> Add domain
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
