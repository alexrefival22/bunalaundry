import { ArrowRight, MessageCircle, SearchCheck } from "lucide-react";

export function TrackingCta({ whatsappHref }: { whatsappHref: string | null }) {
  return (
    <section id="lacak" className="landing-section">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl bg-navy-900 px-6 py-10 text-white sm:px-10">
          <span className="landing-glow -right-16 -top-20 h-56 w-56" />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-blue-200">
                <SearchCheck className="h-3.5 w-3.5" />
                Lacak Pesanan
              </span>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
                Sudah punya pesanan?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/80">
                Pantau status cucian dan perkiraan selesainya dengan mudah menggunakan nomor pesanan Anda.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="/lacak" className="btn btn-primary px-5 py-2.5">
                Lacak Pesanan
                <ArrowRight className="h-4 w-4" />
              </a>
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary px-5 py-2.5"
                >
                  <MessageCircle className="h-4 w-4" />
                  Tanya via WhatsApp
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}