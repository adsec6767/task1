"use client";
import { useEffect, useState } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({
  user,
  children,
}: {
  user: { id: string; fullName: string; email: string; role: string };
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function openMenu() {
      setOpen(true);
    }
    window.addEventListener("tasksio:menu", openMenu);
    return () => window.removeEventListener("tasksio:menu", openMenu);
  }, []);

  return (
    <div className="min-h-screen bg-bg">
      <Sidebar role={user.role} open={open} onClose={() => setOpen(false)} />
      <div className="md:ml-64 min-h-screen flex flex-col">
        <Topbar user={user} />
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
