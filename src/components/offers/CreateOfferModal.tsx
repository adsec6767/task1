"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

export function CreateOfferModal() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  
  const [form, setForm] = useState({
    name: "", advertiser: "", originalUrl: "", trackingUrl: "", 
    postbackUrl: "", originalPayout: "", description: ""
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    
    try {
      const res = await fetch("/api/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          originalPayout: parseFloat(form.originalPayout),
          countries: ["Global"] // Filhal ke liye Global set kar rahe hain
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create offer");
      
      setIsOpen(false);
      setForm({ name: "", advertiser: "", originalUrl: "", trackingUrl: "", postbackUrl: "", originalPayout: "", description: "" });
      router.refresh(); // Table update karne ke liye
      
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button onClick={() => setIsOpen(true)} className="btn-primary">
        <Plus size={16} /> Add New Offer
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-lg my-8">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Add New Offer</h2>
              <button onClick={() => setIsOpen(false)} className="text-text-secondary hover:text-text">
                <X size={20} />
              </button>
            </div>

            {error && <div className="text-danger text-sm mb-4 bg-red-50 p-2 rounded">{error}</div>}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="label">Offer Name *</label>
                  <input required className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
                </div>
                <div>
                  <label className="label">Advertiser</label>
                  <input className="input" value={form.advertiser} onChange={e => setForm({...form, advertiser: e.target.value})} />
                </div>
                <div>
                  <label className="label">Payout (₹) *</label>
                  <input required type="number" step="0.01" className="input" value={form.originalPayout} onChange={e => setForm({...form, originalPayout: e.target.value})} />
                </div>
                <div className="col-span-2">
                  <label className="label">Original URL *</label>
                  <input required type="url" className="input" placeholder="https://advertiser.com/offer" value={form.originalUrl} onChange={e => setForm({...form, originalUrl: e.target.value})} />
                </div>
                <div className="col-span-2">
                  <label className="label">Tracking URL *</label>
                  <input required type="url" className="input" placeholder="https://tracking-network.com/click?..." value={form.trackingUrl} onChange={e => setForm({...form, trackingUrl: e.target.value})} />
                </div>
                <div className="col-span-2">
                  <label className="label">Postback URL (Optional)</label>
                  <input type="url" className="input" placeholder="https://your-domain.com/api/postback?..." value={form.postbackUrl} onChange={e => setForm({...form, postbackUrl: e.target.value})} />
                </div>
              </div>
              
              <button type="submit" disabled={busy} className="btn-primary w-full justify-center py-2.5 mt-6">
                {busy ? "Saving..." : "Save Offer"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
