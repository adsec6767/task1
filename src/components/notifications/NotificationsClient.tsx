"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export function NotificationsClient() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load notifications");
      setItems(data.notifications ?? []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function mark(id?: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id } : { all: true }),
    });
    if (id) {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    } else {
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    }
  }

  const unread = items.filter((n) => !n.readAt).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Notifications</h1>
          <p className="text-sm text-text-secondary mt-1">{unread} unread of {items.length}</p>
        </div>
        {unread > 0 && (
          <button className="btn-secondary" onClick={() => mark()}>
            <CheckCheck size={15} /> Mark all read
          </button>
        )}
      </div>

      {error && <div className="text-sm text-danger bg-red-50 rounded-lg px-3 py-2">{error}</div>}

      <div className="card p-0 overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-sm text-text-secondary">Loading notifications…</div>
        ) : items.length === 0 ? (
          <div className="text-center py-12 text-sm text-text-secondary">
            <Bell className="mx-auto mb-2" size={22} /> No notifications yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {items.map((n) => (
              <div key={n.id} className={`px-5 py-4 flex gap-3 ${n.readAt ? "" : "bg-primary/5"}`}>
                <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Bell size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{n.title}</div>
                      {n.body && <div className="text-sm text-text-secondary mt-0.5 whitespace-pre-wrap">{n.body}</div>}
                      <div className="text-xs text-text-secondary mt-1">
                        {new Date(n.createdAt).toLocaleString()} · {n.type}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {n.link && (
                        <Link href={n.link} className="text-xs text-primary" onClick={() => mark(n.id)}>
                          Open
                        </Link>
                      )}
                      {!n.readAt && (
                        <button className="text-xs text-text-secondary hover:text-text" onClick={() => mark(n.id)}>
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
