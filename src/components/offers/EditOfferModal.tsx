"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

export function EditOfferModal({ offer, onClose }: { offer: any, onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  
  const [form, setForm] = useState({
    name: offer.name,
    advertiser: offer.advertiser || "",
    originalPayout: offer.originalPayout,
    originalUrl: offer.originalUrl,
    trackingUrl: offer.trackingUrl,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    
    try {
      const res = await fetch(`/api/offers/${offer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          originalPayout: parseFloat(form.originalPayout),
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update offer");
      
      onClose();
      router.refresh();
      
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-lg my-8">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold">Edit Offer #{offer.offerNumber}</h2>
          <button onClick={onClose} className="text-text-secondary hover:text-text">
            <X size={20} />
          </button>
        </div>

        {error && <div className="text-danger text-sm mb-4 bg-red-50 p-2 rounded">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Offer Name</label>
            <input required className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Payout (₹)</label>
              <input required type="number" step="0.01" className="input" value={form.originalPayout} onChange={e => setForm({...form, originalPayout: e.target.value})} />
            </div>
            <div>
              <label className="label">Advertiser</label>
              <input className="input" value={form.advertiser} onChange={e => setForm({...form, advertiser: e.target.value})} />
            </div>
          </div>
          <div>
            <label className="label">Original URL</label>
            <input required type="url" className="input" value={form.originalUrl} onChange={e => setForm({...form, originalUrl: e.target.value})} />
          </div>
          <div>
            <label className="label">Tracking URL</label>
            <input required type="url" className="input" value={form.trackingUrl} onChange={e => setForm({...form, trackingUrl: e.target.value})} />
          </div>
          
          <button type="submit" disabled={busy} className="btn-primary w-full justify-center py-2.5 mt-6">
            {busy ? "Updating..." : "Update Offer"}
          </button>
        </form>
      </div>
    </div>
  );
}
