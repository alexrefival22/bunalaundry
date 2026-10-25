import { redirect } from "next/navigation";
import { getCurrentUser, homePathForRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { BrandMark } from "../landing/brand-mark";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Masuk",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homePathForRole(user.role));

  const settings = await getSettings();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.1fr_1fr]">
      <section
        className="hidden flex-col justify-between p-10 lg:flex"
        style={{ backgroundColor: "rgb(var(--surface))", borderRight: "1px solid rgb(var(--border))" }}
      >
        <div className="flex items-center gap-3">
          <BrandMark className="h-11 w-11 text-lg" logoUrl={settings.logoUrl} name={settings.businessName} />
          <div>
            <p className="text-base font-semibold">{settings.businessName}</p>
            <p className="text-xs text-muted">{settings.tagline || "Sistem Manajemen Laundry"}</p>
          </div>
        </div>

        <div className="max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight">
            Kelola pesanan, partner, dan keuangan laundry dalam satu tempat.
          </h1>
          <p className="mt-3 text-sm text-muted">
            Pesanan &amp; antrian produksi, pelanggan dan partner korporat, penagihan, invoice ber-QR, laporan,
            target omzet, hingga notifikasi WhatsApp.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-muted">
            {[
              "Harga server-authoritative - tidak bisa dimanipulasi dari browser",
              "Kredit partner & limit piutang terkontrol",
              "Invoice PDF dengan tautan publik bertanda tangan",
              "Laporan harian sampai tahunan + ekspor Excel",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "rgb(var(--brand))" }} />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-muted">
          {settings.address || "Buna Laundry"} © {new Date().getFullYear()}
        </p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark className="h-10 w-10 text-base" logoUrl={settings.logoUrl} name={settings.businessName} />
            <div>
              <p className="text-sm font-semibold">{settings.businessName}</p>
              <p className="text-[11px] text-muted">{settings.tagline}</p>
            </div>
          </div>

          <LoginForm />
        </div>
      </section>
    </div>
  );
}