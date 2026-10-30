import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { BrandMark } from "../landing/brand-mark";
import { TrackingForm } from "./tracking-form";
import { resolveTrackingLookup } from "@/lib/tracking-lookup";
import { publicActivity } from "@/lib/public-activity-data";
import { ActivityTicker } from "./activity-ticker";

export const metadata: Metadata = {
  title: "Lacak Pesanan",
  description: "Pantau status dan estimasi selesai cucian Buna Laundry menggunakan nomor pesanan Anda.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function TrackPage({
  searchParams,
}: {
  searchParams: Promise<{ orderNo?: string; orderno?: string; t?: string }>;
}) {
  const params = await searchParams;
  // Toleransi huruf kecil (`orderno`) agar link tetap mengisi otomatis.
  const orderNo = (params.orderNo ?? params.orderno ?? "").trim();
  // Signed token (`?t=…`, dipakai link WhatsApp) di-resolve di server:
  // token valid -> auto-lookup pesanan tanpa input manual. Token tidak
  // pernah dikirim balik ke client; hanya orderNo hasil verifikasi.
  const lookup = resolveTrackingLookup({ token: params.t, orderNo });
  const autoOrderNo = lookup.ok ? lookup.orderNo : "";
  const activities = await publicActivity().catch(() => []);
  let businessName = "Buna Laundry";
  let logoUrl = "";
  try {
    const settings = await getSettings();
    businessName = settings.businessName || businessName;
    logoUrl = settings.logoUrl;
  } catch {
    // DB mati: tetap tampil dengan identitas default.
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b" style={{ backgroundColor: "rgb(var(--surface))" }}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3 rounded-lg">
            <BrandMark className="h-9 w-9 shrink-0 text-sm" logoUrl={logoUrl} name={businessName} />
            <span>
              <span className="block text-sm font-semibold">{businessName}</span>
              <span className="block text-[11px] text-muted">Lacak Pesanan</span>
            </span>
          </Link>
          <Link
            href="/"
            className="btn btn-secondary btn-sm inline-flex items-center gap-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-xl">
          <span className="landing-eyebrow">Lacak Pesanan</span>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
            Pantau status cucian Anda.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Masukkan nomor pesanan untuk melihat status cucian, estimasi selesai, dan status pembayaran
            tanpa perlu login.
          </p>
        </div>

        <div className="mt-8">
          <TrackingForm initialOrderNo={autoOrderNo} tokenInvalid={lookup.ok ? false : lookup.error === "invalid_token"} token={params.t} />
        </div>
        <ActivityTicker activities={activities} />
      </main>

      <footer className="border-t py-6">
        <p className="text-center text-xs text-muted">
          © {new Date().getFullYear()} {businessName}. Hak cipta dilindungi.
        </p>
      </footer>
    </div>
  );
}
