"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, Globe2, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/constants";
import { isActivePath, navForRole } from "@/lib/nav";
import { api } from "@/lib/http";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { BrandMark } from "@/app/landing/brand-mark";
import { ThemeToggle } from "./theme-toggle";

export function AppShell({
  user,
  businessName,
  logoUrl,
  children,
}: {
  user: SessionUser;
  businessName: string;
  logoUrl: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  const logout = async () => {
    setLoggingOut(true);
    const result = await api.post("/api/auth/logout");
    if (!result.ok) {
      setLoggingOut(false);
      toast.error("Gagal keluar", result.message);
      return;
    }
    router.replace("/login");
  };

  return (
    <div className="min-h-screen lg:flex">
      {/* ---------------------------------------------------------- sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r transition-transform duration-200 lg:static lg:translate-x-0 print:hidden",
          drawerOpen ? "translate-x-0" : "-translate-x-full",
        )}
        style={{ backgroundColor: "rgb(var(--surface))" }}
      >
        <SidebarHeader businessName={businessName} logoUrl={logoUrl} onClose={() => setDrawerOpen(false)} />
        <SidebarNav pathname={pathname} role={user.role} />
        <div className="border-t px-4 py-3 text-[11px] text-muted">
          <p className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            {ROLE_LABELS[user.role]}
            {user.partnerName ? ` · ${user.partnerName}` : ""}
          </p>
          <p className="mt-1">
            © {new Date().getFullYear()} {businessName}
          </p>
        </div>
      </aside>

      {drawerOpen ? (
        <button
          type="button"
          aria-label="Tutup menu"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}

      {/* ---------------------------------------------------------- content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b px-4 lg:px-6 print:hidden"
          style={{ backgroundColor: "rgb(var(--surface))" }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{businessName}</p>
              <p className="truncate text-[11px] text-muted">
                {ROLE_LABELS[user.role]} · {user.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <div className="relative">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <span className="max-w-[8rem] truncate">{user.name}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
              {menuOpen ? (
                <div role="menu" className="card absolute right-0 mt-2 w-60 p-2 shadow-lift">
                  <div className="px-2 py-1.5">
                    <p className="truncate text-sm font-medium">{user.name}</p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                  </div>
                  <div className="divider" />
                  <Link href={user.partnerId ? "/portal/profile" : "/settings"} className="nav-item">
                    {user.partnerId ? "Profil partner" : "Pengaturan"}
                  </Link>
                  <Button variant="ghost" size="sm" className="mt-1 w-full justify-start" onClick={logout} loading={loggingOut}>
                    {loggingOut ? null : <LogOut className="h-3.5 w-3.5" />}
                    Keluar
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 lg:px-6 lg:py-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
function SidebarHeader({
  businessName,
  logoUrl,
  onClose,
}: {
  businessName: string;
  logoUrl: string;
  onClose: () => void;
}) {
  return (
    <div className="flex h-16 items-center justify-between gap-2 border-b px-4">
      {/* Brand mark goes to the public landing page; the menu below stays on the role home. */}
      <Link href="/" className="flex items-center gap-2.5" title="Buka halaman utama">
        <BrandMark className="h-9 w-9 text-base" logoUrl={logoUrl} name={businessName} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{businessName}</span>
          <span className="block text-[11px] text-muted">Sistem Manajemen Laundry</span>
        </span>
      </Link>
      <Button variant="ghost" size="sm" className="lg:hidden" onClick={onClose} aria-label="Tutup menu">
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

function SidebarNav({ pathname, role }: { pathname: string; role: SessionUser["role"] }) {
  const groups = navForRole(role);

  return (
    <nav aria-label="Navigasi utama" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      <div>
        <Link href="/" className="nav-item" title="Halaman publik Buna Laundry">
          <Globe2 className="h-4 w-4 shrink-0" />
          <span className="truncate">Landing Page</span>
        </Link>
      </div>
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn("nav-item", active && "nav-item-active")}
                    aria-current={active ? "page" : undefined}
                    title={item.description}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}