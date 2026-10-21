import { redirect } from "next/navigation";
import { getCurrentUser, homePathForRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { LoginForm } from "./login-form";

export const metadata = { title: "Masuk" };

const DEMO_PASSWORD = "Buna12345!";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homePathForRole(user.role));

  const settings = await getSettings();
  const demoAccounts =
    process.env.NODE_ENV === "production"
      ? []
      : [
          { label: "Owner", email: "owner@bunalaundry.id", password: DEMO_PASSWORD },
          { label: "Admin", email: "admin@bunalaundry.id", password: DEMO_PASSWORD },
          { label: "Kasir", email: "kasir@bunalaundry.id", password: DEMO_PASSWORD },
          { label: "Operator", email: "operator@bunalaundry.id", password: DEMO_PASSWORD },
          { label: "Partner", email: "partner@mitrasenja.id", password: DEMO_PASSWORD },
        ];

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.1fr_1fr]">
      <section
        className="hidden flex-col justify-between p-10 lg:flex"
        style={{ backgroundColor: "rgb(var(--surface))", borderRight: "1px solid rgb(var(--border))" }}
      >
        <div className="flex items-center gap-3">
          <span
            className="flex h-11 w-11 items-center justify-center rounded-xl text-lg font-bold"
            style={{ backgroundColor: "rgb(var(--brand))", color: "rgb(var(--on-brand))" }}
          >
            B
          </span>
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
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-base font-bold"
              style={{ backgroundColor: "rgb(var(--brand))", color: "rgb(var(--on-brand))" }}
            >
              B
            </span>
            <div>
              <p className="text-sm font-semibold">{settings.businessName}</p>
              <p className="text-[11px] text-muted">{settings.tagline}</p>
            </div>
          </div>

          <LoginForm demoAccounts={demoAccounts} />
        </div>
      </section>
    </div>
  );
}