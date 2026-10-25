import { ArrowUpRight, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { BrandMark } from "./brand-mark";

type LandingFooterProps = {
  businessName: string;
  tagline: string;
  logoUrl: string | null;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  whatsappHref: string | null;
  hasServices: boolean;
  dashboardHref: string | null;
};

export function LandingFooter({
  businessName,
  tagline,
  logoUrl,
  address,
  phone,
  whatsapp,
  email,
  whatsappHref,
  hasServices,
  dashboardHref,
}: LandingFooterProps) {
  const navLinks = [
    { href: "#beranda", label: "Beranda" },
    { href: "#layanan", label: "Layanan" },
    ...(hasServices ? [{ href: "#harga", label: "Harga" }] : []),
    { href: "#cara-kerja", label: "Cara Kerja" },
    { href: "/lacak", label: "Lacak Pesanan" },
  ];

  const contactItems = [
    address
      ? { key: "address", icon: MapPin, content: <span className="break-words text-muted">{address}</span> }
      : null,
    phone
      ? {
          key: "phone",
          icon: Phone,
          content: (
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="break-all hover:underline">
              {phone}
            </a>
          ),
        }
      : null,
    whatsappHref
      ? {
          key: "whatsapp",
          icon: MessageCircle,
          content: (
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="break-all hover:underline">
              WhatsApp {whatsapp}
            </a>
          ),
        }
      : null,
    email
      ? {
          key: "email",
          icon: Mail,
          content: (
            <a href={`mailto:${email}`} className="break-all hover:underline">
              {email}
            </a>
          ),
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <footer id="kontak" className="landing-section mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <BrandMark className="h-10 w-10 shrink-0 text-base" logoUrl={logoUrl} name={businessName} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{businessName}</p>
              <p className="truncate text-xs text-muted">{tagline || "Bersih, Wangi, Tepat Waktu"}</p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
            Layanan laundry harian untuk pakaian, bedding, sepatu, dan kebutuhan rumah tangga — bersih,
            wangi, dan rapi.
          </p>
        </div>

        <nav aria-label="Navigasi footer" className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Navigasi</p>
          <ul className="mt-3 space-y-2 text-sm">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="hover:underline">
                  {link.label}
                </a>
              </li>
            ))}
            {dashboardHref ? (
              <li>
                <a
                  href={dashboardHref}
                  className="inline-flex items-center gap-1 font-medium"
                  style={{ color: "rgb(var(--brand))" }}
                >
                  Buka Dashboard
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </li>
            ) : null}
          </ul>
        </nav>

        {contactItems.length > 0 ? (
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Kontak</p>
            <ul className="mt-3 space-y-2 text-sm">
              {contactItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key} className="flex items-start gap-2">
                    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                    {item.content}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="mt-10 border-t pt-6 text-xs text-muted">
        © {new Date().getFullYear()} {businessName}. Hak cipta dilindungi.
      </p>
    </footer>
  );
}