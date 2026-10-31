import type { Metadata, Viewport } from "next";
import "./globals.css";
import { themeInitScript } from "@/lib/theme";
import { faviconLogo, faviconVersion } from "@/lib/favicon-data";

const baseMetadata: Metadata = {
  title: {
    default: "Buna Laundry - Sistem Manajemen Laundry",
    template: "%s · Buna Laundry",
  },
  description:
    "Sistem manajemen laundry: pesanan, pelanggan, partner/korporat, penagihan, laporan, target dan notifikasi WhatsApp.",
  applicationName: "Buna Laundry",
  manifest: "/manifest.webmanifest",
};

export async function generateMetadata(): Promise<Metadata> {
  const logo = await faviconLogo().catch(() => "");
  return { ...baseMetadata, icons: { icon: [{ url: `/api/favicon?v=${faviconVersion(logo)}`, type: "image/png", sizes: "64x64" }] } };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09111e" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen font-sans text-sm antialiased">{children}</body>
    </html>
  );
}
