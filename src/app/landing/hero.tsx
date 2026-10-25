import { ArrowRight, CheckCircle2, MessageCircle } from "lucide-react";
import { HeroVisual } from "./hero-visual";

type HeroProps = {
  businessName: string;
  hasServices: boolean;
  whatsappHref: string | null;
  heroImage: string;
};

export function Hero({ businessName, hasServices, whatsappHref, heroImage }: HeroProps) {
  const primaryHref = whatsappHref ?? (hasServices ? "#harga" : "#kontak");
  const primaryExternal = Boolean(whatsappHref);
  const primaryLabel = whatsappHref ? "Pesan Laundry" : hasServices ? "Lihat Daftar Harga" : "Hubungi Kami";

  return (
    <section id="beranda" className="landing-section relative overflow-hidden border-b">
      <span className="landing-glow -left-24 top-0 h-72 w-72" />
      <span className="landing-glow right-0 top-24 h-80 w-80 opacity-60" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
        <div className="max-w-xl">
          <span className="landing-eyebrow">Bersih, wangi, dan rapi</span>
          <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Urusan Cucian, Biar Kami yang Tangani.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-muted">
            Nikmati pakaian bersih dan rapi tanpa repot. Temukan layanan laundry yang sesuai dengan
            kebutuhanmu bersama {businessName}.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href={primaryHref}
              {...(primaryExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="btn btn-primary px-5 py-2.5"
            >
              {whatsappHref ? <MessageCircle className="h-4 w-4" /> : null}
              {primaryLabel}
              {!whatsappHref ? <ArrowRight className="h-4 w-4" /> : null}
            </a>
            {whatsappHref && hasServices ? (
              <a href="#harga" className="btn btn-secondary px-5 py-2.5">
                Lihat Daftar Harga
              </a>
            ) : null}
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            {["Harga jelas & transparan", "Status pesanan mudah dipantau"].map((item) => (
              <li key={item} className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" style={{ color: "rgb(var(--brand))" }} />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <HeroVisual heroImage={heroImage} />
      </div>
    </section>
  );
}