"use client";

import { useEffect, useState } from "react";
import { LayoutDashboard, Menu, MessageCircle, SearchCheck, X } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { BrandMark } from "./brand-mark";

type LandingNavProps = {
  businessName: string;
  tagline: string;
  logoUrl: string | null;
  hasServices: boolean;
  /** WhatsApp booking link when configured, otherwise null. */
  whatsappHref: string | null;
  /** Role home when the visitor already has a session, otherwise null (guest). */
  dashboardHref: string | null;
};

export function LandingNav({
  businessName,
  tagline,
  logoUrl,
  hasServices,
  whatsappHref,
  dashboardHref,
}: LandingNavProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onResize = () => {
      if (window.matchMedia("(min-width: 768px)").matches) setOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const close = () => setOpen(false);

  const links = [
    { href: "#beranda", label: "Beranda" },
    { href: "#layanan", label: "Layanan" },
    ...(hasServices ? [{ href: "#harga", label: "Harga" }] : []),
    { href: "#cara-kerja", label: "Cara Kerja" },
    { href: "#kontak", label: "Kontak" },
  ];

  const ctaHref = whatsappHref ?? (hasServices ? "#harga" : "#kontak");
  const ctaLabel = whatsappHref ? "Pesan Sekarang" : hasServices ? "Lihat Harga" : "Hubungi Kami";
  const ctaExternal = Boolean(whatsappHref);

  return (
    <header className="sticky top-0 z-30 border-b" style={{ backgroundColor: "rgb(var(--surface))" }}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <a href="#beranda" onClick={close} className="flex min-w-0 items-center gap-3 rounded-lg">
          <BrandMark className="h-10 w-10 shrink-0 text-base" logoUrl={logoUrl} name={businessName} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{businessName}</span>
            <span className="block truncate text-[11px] text-muted">{tagline}</span>
          </span>
        </a>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="landing-nav-link">
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="/lacak"
            className="landing-nav-link hidden items-center gap-1.5 lg:inline-flex"
          >
            <SearchCheck className="h-4 w-4" />
            Lacak Pesanan
          </a>
          <div className="hidden md:block">
            <ThemeToggle />
          </div>
          {dashboardHref ? (
            <a
              href={dashboardHref}
              className="btn btn-secondary btn-sm hidden shrink-0 sm:inline-flex"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Buka Dashboard
            </a>
          ) : null}
          <a
            href={ctaHref}
            {...(ctaExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="btn btn-primary btn-sm hidden shrink-0 sm:inline-flex"
          >
            {whatsappHref ? <MessageCircle className="h-3.5 w-3.5" /> : null}
            {ctaLabel}
          </a>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="landing-mobile-menu"
            aria-label={open ? "Tutup menu" : "Buka menu"}
            className="btn btn-secondary btn-sm md:hidden"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div id="landing-mobile-menu" hidden={!open} className="border-t px-4 pb-4 pt-3 md:hidden">
        <nav aria-label="Navigasi seluler" className="flex flex-col gap-1">
          {links.map((link) => (
            <a key={link.href} href={link.href} onClick={close} className="landing-nav-link">
              {link.label}
            </a>
          ))}
          <a href="/lacak" onClick={close} className="landing-nav-link inline-flex items-center gap-1.5">
            <SearchCheck className="h-4 w-4" />
            Lacak Pesanan
          </a>
        </nav>
        <div className="mt-3 flex flex-col gap-3">
          <a
            href={ctaHref}
            {...(ctaExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            onClick={close}
            className="btn btn-primary w-full"
          >
            {whatsappHref ? <MessageCircle className="h-4 w-4" /> : null}
            {ctaLabel}
          </a>
          {dashboardHref ? (
            <a href={dashboardHref} onClick={close} className="btn btn-secondary w-full">
              <LayoutDashboard className="h-4 w-4" />
              Buka Dashboard
            </a>
          ) : null}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}