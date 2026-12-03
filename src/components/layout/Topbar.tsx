"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, Menu, Search, User, LogOut } from "lucide-react";

type Notification = { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

export function Topbar({ user }: { user: { id: string; fullName: string; email: string; role: string } }) {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [q, setQ] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setNotifications(data.notifications ?? []);
          setUnread(data.unread ?? 0);
        }
      } catch {
        // Notification failures must not break navigation.
      }
    }
    load();
    const timer = setInterval(load, 60000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setUnread(0);
    setNotifications((n) => n.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
  }

  return (
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur border-b border-border">
      <div className="flex items-center gap-3 px-4 md:px-8 py-3">
        <button
          className="md:hidden p-2 rounded-lg hover:bg-[#fafafa]"
          onClick={() => window.dispatchEvent(new CustomEvent("tasksio:menu"))}
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>

        <form
          className="flex-1 max-w-md relative"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
          }}
        >
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            className="input pl-9 py-2 bg-[#f5f5f7] border-transparent"
            placeholder="Search accounts, offers, links, tickets…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </form>

        <div className="ml-auto flex items-center gap-2" ref={menuRef}>
          <div className="relative">
            <button
              className="relative p-2.5 rounded-xl hover:bg-[#fafafa]"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label="Notifications"
            >
              <Bell size={19} />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white border border-border rounded-2xl shadow-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <span className="font-semibold text-sm">Notifications</span>
                  <button className="text-xs text-primary" onClick={markAllRead}>Mark all read</button>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 && <div className="p-6 text-sm text-text-secondary text-center">No notifications yet.</div>}
                  {notifications.slice(0, 10).map((n) => (
                    <Link
                      key={n.id}
                      href={n.link || "/notifications"}
                      className={`block px-4 py-3 border-b border-border last:border-0 hover:bg-[#fafafa] ${n.readAt ? "" : "bg-primary/5"}`}
                      onClick={() => setNotifOpen(false)}
                    >
                      <div className="text-sm font-semibold">{n.title}</div>
                      {n.body && <div className="text-xs text-text-secondary mt-0.5 line-clamp-2">{n.body}</div>}
                    </Link>
                  ))}
                </div>
                <Link href="/notifications" className="block text-center text-xs text-primary py-3 border-t border-border" onClick={() => setNotifOpen(false)}>
                  View all
                </Link>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              className="flex items-center gap-2 p-1.5 pr-2 rounded-xl hover:bg-[#fafafa]"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
            >
              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-xs font-semibold leading-tight max-w-[120px] truncate">{user.fullName}</div>
                <div className="text-[10px] text-text-secondary capitalize">{user.role}</div>
              </div>
              <ChevronDown size={14} className="text-text-secondary" />
            </button>
            {profileOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-white border border-border rounded-2xl shadow-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-border">
                  <div className="text-sm font-semibold truncate">{user.fullName}</div>
                  <div className="text-xs text-text-secondary truncate">{user.email}</div>
                </div>
                <Link href="/profile" className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-[#fafafa]" onClick={() => setProfileOpen(false)}>
                  <User size={15} /> My profile
                </Link>
                <form action="/api/auth/logout" method="POST">
                  <button className="flex items-center gap-2 px-4 py-2.5 text-sm text-danger hover:bg-red-50 w-full">
                    <LogOut size={15} /> Logout
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
