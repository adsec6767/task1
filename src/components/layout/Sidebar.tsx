"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Users, Tag, Banknote, Link as LinkIcon, Shield, User,
  Headphones, LogOut, BarChart3, Settings, Receipt, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { name: string; href: string; icon: typeof LayoutDashboard };

const COMMON: Item[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Offers", href: "/offers", icon: Tag },
  { name: "Short Links", href: "/shortener", icon: LinkIcon },
  { name: "Withdrawals", href: "/withdrawals", icon: Banknote },
  { name: "Reports", href: "/reports", icon: BarChart3 },
];

const MENUS: Record<string, Item[]> = {
  owner: [
    COMMON[0], { name: "Accounts", href: "/accounts", icon: Users }, COMMON[1],
    COMMON[2], { name: "Conversions", href: "/conversions", icon: Receipt },
    COMMON[3], COMMON[4],
    { name: "Support", href: "/support", icon: Headphones },
    { name: "Audit Logs", href: "/audit", icon: Shield },
    { name: "Settings", href: "/settings", icon: Settings },
  ],
  admin: [
    COMMON[0], { name: "Accounts", href: "/accounts", icon: Users }, COMMON[1],
    COMMON[2], { name: "Conversions", href: "/conversions", icon: Receipt },
    COMMON[3], COMMON[4],
    { name: "Support", href: "/support", icon: Headphones },
    { name: "Audit Logs", href: "/audit", icon: Shield },
    { name: "Settings", href: "/settings", icon: Settings },
  ],
  employee: [
    COMMON[0], { name: "Accounts", href: "/accounts", icon: Users }, COMMON[1],
    COMMON[2], { name: "Conversions", href: "/conversions", icon: Receipt },
    COMMON[3], COMMON[4],
    { name: "Support", href: "/support", icon: Headphones },
  ],
  publisher: [
    COMMON[0], { name: "Accounts", href: "/accounts", icon: Users }, COMMON[1],
    COMMON[2], COMMON[3], COMMON[4],
    { name: "Support", href: "/support", icon: Headphones },
  ],
  affiliate: [
    COMMON[0], COMMON[1], COMMON[2], COMMON[3], COMMON[4],
    { name: "Support", href: "/support", icon: Headphones },
  ],
};

export function Sidebar({
  role,
  open,
  onClose,
}: {
  role: string;
  open?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const items = MENUS[role] ?? MENUS.affiliate;

  return (
    <>
      {open && <div className="fixed inset-0 bg-black/30 z-40 md:hidden" onClick={onClose} />}
      <aside
        className={cn(
          "w-64 bg-surface border-r border-border min-h-screen flex flex-col fixed top-0 left-0 z-50 transition-transform md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="p-6 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center text-white font-bold">T</div>
          <div className="flex-1">
            <div className="font-bold text-lg leading-tight">TASKSIO</div>
            <div className="text-xs text-text-secondary capitalize">{role}</div>
          </div>
          <button className="md:hidden text-text-secondary" onClick={onClose} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 px-3 space-y-1 overflow-y-auto pb-4">
          {items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg transition text-sm",
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-text-secondary hover:bg-[#fafafa] hover:text-text"
                )}
              >
                <Icon size={18} />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-border">
          <Link
            href="/profile"
            onClick={onClose}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-text-secondary hover:bg-[#fafafa] hover:text-text text-sm"
          >
            <User size={18} /> Profile
          </Link>
          <form action="/api/auth/logout" method="POST">
            <button className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-danger hover:bg-danger/10 w-full transition text-sm font-medium">
              <LogOut size={18} /> Logout
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
