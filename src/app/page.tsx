import type { Metadata } from "next";
import { getCurrentUser, homePathForRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { publicServiceHighlights, type PublicServiceHighlight } from "@/lib/services";
import { LandingNav } from "./landing/landing-nav";
import { Hero } from "./landing/hero";
import { Advantages } from "./landing/advantages";
import { Services } from "./landing/services";
import { PriceList } from "./landing/price-list";
import { HowItWorks } from "./landing/how-it-works";
import { TrackingCta } from "./landing/tracking-cta";
import { Faq } from "./landing/faq";
import { CtaBand } from "./landing/cta";
import { LandingFooter } from "./landing/footer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Buna Laundry | Jasa Laundry Bersih & Rapi",
  description:
    "Buna Laundry melayani cuci, setrika, express, hingga bedding dan sepatu. Harga jelas, mudah dipesan, dan status pesanan mudah dipantau.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "/",
    siteName: "Buna Laundry",
    title: "Buna Laundry | Jasa Laundry Bersih & Rapi",
    description:
      "Pakaian bersih dan rapi tanpa repot. Pilih layanan laundry yang sesuai, cek harga, dan pantau status pesanan.",
  },
  twitter: {
    card: "summary",
    title: "Buna Laundry | Jasa Laundry Bersih & Rapi",
    description:
      "Pakaian bersih dan rapi tanpa repot. Pilih layanan laundry yang sesuai, cek harga, dan pantau status pesanan.",
  },
};

const FALLBACK_SETTINGS = {
  businessName: "Buna Laundry",
  tagline: "Bersih, Wangi, Tepat Waktu",
  phone: "",
  whatsapp: "",
  email: "",
  address: "",
  logoUrl: "",
  heroImage: "",
};

/** Only digits, 8-15 characters (international format without "+") is a usable wa.me target. */
function whatsappHref(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}

/** WhatsApp link with a prefilled message. */
function whatsappMessageHref(raw: string, message: string): string | null {
  const base = whatsappHref(raw);
  if (!base) return null;
  return `${base}?text=${encodeURIComponent(message)}`;
}

type CatalogGroup = { category: string; services: PublicServiceHighlight[] };

function groupByCategory(services: PublicServiceHighlight[]): CatalogGroup[] {
  const map = new Map<string, PublicServiceHighlight[]>();
  for (const service of services) {
    const list = map.get(service.category) ?? [];
    list.push(service);
    map.set(service.category, list);
  }
  return [...map.entries()].map(([category, items]) => ({ category, services: items }));
}

async function loadLandingData() {
  let settings = FALLBACK_SETTINGS;
  try {
    const loaded = await getSettings();
    settings = {
      businessName: loaded.businessName || FALLBACK_SETTINGS.businessName,
      tagline: loaded.tagline || FALLBACK_SETTINGS.tagline,
      phone: loaded.phone.trim(),
      whatsapp: loaded.whatsapp.trim(),
      email: loaded.email.trim(),
      address: loaded.address.trim(),
      logoUrl: loaded.logoUrl.trim(),
      heroImage: loaded.heroImage.trim(),
    };
  } catch {
    settings = FALLBACK_SETTINGS;
  }

  let services: PublicServiceHighlight[] = [];
  try {
    services = await publicServiceHighlights(24);
  } catch {
    services = [];
  }

  return { settings, services };
}

/**
 * Landing page is the public root route for everyone, including signed-in
 * visitors. It sells the laundry service; staff still get a compact link back
 * to their dashboard instead of seeing a "login" button.
 */
export default async function LandingPage() {
  const user = await getCurrentUser().catch(() => null);
  const { settings, services } = await loadLandingData();
  const hasServices = services.length > 0;
  const dashboardHref = user ? homePathForRole(user.role) : null;
  const waHref = whatsappHref(settings.whatsapp);
  const orderMessageHref = whatsappMessageHref(
    settings.whatsapp,
    `Halo ${settings.businessName}, saya ingin memesan laundry. Boleh minta info layanan dan harganya?`,
  );
  const trackMessageHref = whatsappMessageHref(
    settings.whatsapp,
    `Halo ${settings.businessName}, saya ingin menanyakan status pesanan laundry saya.`,
  );

  return (
    <div className="min-h-screen">
      <LandingNav
        businessName={settings.businessName}
        tagline={settings.tagline}
        logoUrl={settings.logoUrl}
        hasServices={hasServices}
        whatsappHref={orderMessageHref ?? waHref}
        dashboardHref={dashboardHref}
      />
      <main>
        <Hero
          businessName={settings.businessName}
          hasServices={hasServices}
          whatsappHref={orderMessageHref ?? waHref}
          heroImage={settings.heroImage}
        />
        <Advantages />
        <Services services={services} whatsappHref={waHref} />
        <PriceList services={services} />
        <HowItWorks />
        <TrackingCta whatsappHref={trackMessageHref} />
        <Faq />
        <CtaBand
          businessName={settings.businessName}
          whatsappHref={orderMessageHref ?? waHref}
          phone={settings.phone}
        />
      </main>
      <LandingFooter
        businessName={settings.businessName}
        tagline={settings.tagline}
        logoUrl={settings.logoUrl}
        address={settings.address}
        phone={settings.phone}
        whatsapp={settings.whatsapp}
        email={settings.email}
        whatsappHref={waHref}
        hasServices={hasServices}
        dashboardHref={dashboardHref}
      />
    </div>
  );
}