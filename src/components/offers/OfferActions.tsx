"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreVertical, Edit, Trash2, Copy } from "lucide-react";
import { EditOfferModal } from "./EditOfferModal";

export function OfferActions({ offer }: { offer: any }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

    async function handleDelete() {
    if (!confirm("Kya aap sach me is offer ko delete karna chahte hain?")) return;
    
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/offers/${offer.id}`, { method: "DELETE" });
      
      // AGAR ERROR AAYE TOH ASLI MESSAGE DIKHAO
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to delete");
      }
      
      setIsOpen(false);
      router.refresh();
    } catch (err: any) {
      alert(`Error: ${err.message}`); // Ab yahan asli error dikhega
    } finally {
      setIsDeleting(false);
    }
    }
  function handleCopy() {
    const link = `https://yourdomain.com/track?offer=${offer.id}`; // Filhal dummy link
    navigator.clipboard.writeText(link);
    alert("Tracking link copied!");
    setIsOpen(false);
  }

  return (
    <div className="relative inline-block text-left">
      <button 
        onClick={() => setIsOpen(!isOpen)} 
        className="p-1.5 rounded-md hover:bg-gray-200 text-text-secondary transition"
      >
        <MoreVertical size={16} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)}></div>
          <div className="absolute right-0 mt-1 w-36 bg-white rounded-lg shadow-lg border border-border z-20 py-1 overflow-hidden">
            <button onClick={handleCopy} className="w-full text-left px-4 py-2 text-sm flex items-center gap-2 hover:bg-gray-50 text-text-secondary">
              <Copy size={14} /> Copy Link
            </button>
            <button onClick={() => { setIsOpen(false); setIsEditOpen(true); }} className="w-full text-left px-4 py-2 text-sm flex items-center gap-2 hover:bg-gray-50 text-text-secondary">
              <Edit size={14} /> Edit
            </button>
            <button onClick={handleDelete} disabled={isDeleting} className="w-full text-left px-4 py-2 text-sm flex items-center gap-2 hover:bg-red-50 text-danger">
              <Trash2 size={14} /> {isDeleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </>
      )}

      {isEditOpen && <EditOfferModal offer={offer} onClose={() => setIsEditOpen(false)} />}
    </div>
  );
}
