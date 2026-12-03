"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function ProfileForm({ user }: { user: any }) {
  const router = useRouter();
  
  // Tab state (Profile / Password)
  const [activeTab, setActiveTab] = useState<"profile" | "password">("profile");
  
  // Profile form state
  const [name, setName] = useState(user.fullName);
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: "", text: "" });

  // Password form state
  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState({ type: "", text: "" });

  async function handleProfileUpdate(e: React.FormEvent) {
    e.preventDefault();
    setProfileBusy(true);
    setProfileMsg({ type: "", text: "" });

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: name, whatsapp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");

      setProfileMsg({ type: "success", text: "Profile updated successfully!" });
      router.refresh();
    } catch (err: any) {
      setProfileMsg({ type: "error", text: err.message });
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (newPass !== confirmPass) {
      setPassMsg({ type: "error", text: "New passwords do not match" });
      return;
    }

    setPassBusy(true);
    setPassMsg({ type: "", text: "" });

    try {
      const res = await fetch("/api/profile/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: currentPass, newPassword: newPass }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Password update failed");

      setPassMsg({ type: "success", text: "Password changed successfully!" });
      setCurrentPass("");
      setNewPass("");
      setConfirmPass("");
    } catch (err: any) {
      setPassMsg({ type: "error", text: err.message });
    } finally {
      setPassBusy(false);
    }
  }

  return (
    <div className="card p-0 overflow-hidden">
      {/* Tabs */}
      <div className="flex border-b border-border bg-[#fafafa]">
        <button
          onClick={() => setActiveTab("profile")}
          className={`flex-1 py-3 text-sm font-medium transition ${
            activeTab === "profile" ? "bg-white border-b-2 border-primary text-primary" : "text-text-secondary hover:text-text"
          }`}
        >
          Profile Info
        </button>
        <button
          onClick={() => setActiveTab("password")}
          className={`flex-1 py-3 text-sm font-medium transition ${
            activeTab === "password" ? "bg-white border-b-2 border-primary text-primary" : "text-text-secondary hover:text-text"
          }`}
        >
          Change Password
        </button>
      </div>

      <div className="p-6">
        {activeTab === "profile" && (
          <form onSubmit={handleProfileUpdate} className="space-y-4">
            <div>
              <label className="label">Full Name</label>
              <input required className="input" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div>
              <label className="label">Email (Cannot be changed)</label>
              <input disabled className="input bg-gray-50 cursor-not-allowed" value={user.email} />
            </div>
            <div>
              <label className="label">Username (Cannot be changed)</label>
              <input disabled className="input bg-gray-50 cursor-not-allowed" value={user.username} />
            </div>
            <div>
              <label className="label">WhatsApp Number (Optional)</label>
              <input className="input" value={whatsapp} onChange={e => setWhatsapp(e.target.value)} placeholder="+91..." />
            </div>
            
            <div className="flex items-center gap-3 pt-2">
              <span className="text-xs text-text-secondary capitalize bg-gray-100 px-2 py-1 rounded">
                Role: {user.role}
              </span>
              <span className="text-xs text-text-secondary">
                Joined: {new Date(user.createdAt).toLocaleDateString()}
              </span>
            </div>

            {profileMsg.text && (
              <div className={`text-sm p-2 rounded ${profileMsg.type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-danger"}`}>
                {profileMsg.text}
              </div>
            )}

            <button type="submit" disabled={profileBusy} className="btn-primary w-full justify-center py-2.5 mt-4">
              {profileBusy ? "Saving..." : "Save Changes"}
            </button>
          </form>
        )}

        {activeTab === "password" && (
          <form onSubmit={handlePasswordUpdate} className="space-y-4">
            <div>
              <label className="label">Current Password</label>
              <input required type="password" className="input" value={currentPass} onChange={e => setCurrentPass(e.target.value)} />
            </div>
            <div>
              <label className="label">New Password</label>
              <input required type="password" minLength={8} className="input" value={newPass} onChange={e => setNewPass(e.target.value)} />
            </div>
            <div>
              <label className="label">Confirm New Password</label>
              <input required type="password" minLength={8} className="input" value={confirmPass} onChange={e => setConfirmPass(e.target.value)} />
            </div>

            {passMsg.text && (
              <div className={`text-sm p-2 rounded ${passMsg.type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-danger"}`}>
                {passMsg.text}
              </div>
            )}

            <button type="submit" disabled={passBusy} className="btn-primary w-full justify-center py-2.5 mt-4">
              {passBusy ? "Updating..." : "Update Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}