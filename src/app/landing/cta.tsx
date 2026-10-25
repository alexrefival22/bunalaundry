import { ArrowRight, MessageCircle, Phone } from "lucide-react";

type CtaBandProps = {
  businessName: string;
  whatsappHref: string | null;
  phone: string;
};

export function CtaBand({ businessName, whatsappHref, phone }: CtaBandProps) {
  const href = whatsappHref ?? "#kontak";
  const label = whatsappHref ? "Pesan Sekarang" : "Hubungi Kami";
  const external = Boolean(whatsappHref);

  return (
    <section id="mulai" className="landing-section border-b">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl px-6 py-10 sm:px-10" style={{ backgroundColor: "rgb(var(--brand-soft))" }}>
          <span className="landing-glow -right-16 -top-20 h-56 w-56" />
          <div className="relative max-w-2xl">
            <h2 className="landing-heading">Cucian Menumpuk? Saatnya Serahkan kepada {businessName}.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Biarkan kami menangani cucian Anda. Pilih layanan, serahkan cucian, dan ambil dalam keadaan bersih dan rapi.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="btn btn-primary px-5 py-2.5"
              >
                {whatsappHref ? <MessageCircle className="h-4 w-4" /> : null}
                {label}
                {!whatsappHref ? <ArrowRight className="h-4 w-4" /> : null}
              </a>
              {!whatsappHref && phone ? (
                <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="btn btn-secondary px-5 py-2.5">
                  <Phone className="h-4 w-4" />
                  Telepon Kami
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}