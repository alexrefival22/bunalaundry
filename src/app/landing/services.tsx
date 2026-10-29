import { ArrowRight, Clock3, MessageCircle, Sparkles } from "lucide-react";
import { unitLabel } from "@/lib/constants";
import { formatIDR, formatNumber } from "@/lib/format";
import type { PublicServiceHighlight } from "@/lib/services";
import { ServiceCarousel } from "./service-carousel";

type ServicesProps = {
  services: PublicServiceHighlight[];
  whatsappHref: string | null;
};

function shortUnit(unit: string): string {
  return unitLabel(unit).replace(/\s*\(.*\)$/, "");
}

export function Services({ services, whatsappHref }: ServicesProps) {
  return (
    <section id="layanan" className="landing-section border-b">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="landing-eyebrow">Layanan</span>
            <h2 className="landing-heading mt-4">Pilihan layanan sesuai kebutuhan</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Dari cuci harian hingga perawatan khusus, pilih layanan yang paling pas untuk pakaian Anda.
            </p>
          </div>
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Tanya Layanan
            </a>
          ) : null}
        </div>

        {services.length === 0 ? (
          <div className="card-muted mt-8 px-5 py-10 text-center">
            <Sparkles className="mx-auto h-6 w-6 text-muted" />
            <p className="mt-3 text-sm font-medium">Daftar layanan sedang disiapkan</p>
            <p className="mt-1 text-xs text-muted">
              Hubungi kami untuk informasi layanan dan harga terbaru.
            </p>
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm mt-5"
              >
                Hubungi Kami
              </a>
            ) : null}
          </div>
        ) : (
          <ServiceCarousel>
            {services.map((service) => (
              <li key={service.id} className="card flex min-w-0 flex-col p-5">
                <span className="badge badge-info self-start">{service.category}</span>
                <h3 className="mt-3 break-words text-base font-semibold">{service.name}</h3>
                <p className="mt-2 flex-1 break-words text-sm leading-relaxed text-muted">
                  {service.description?.trim() || `Layanan ${service.category.toLowerCase()} untuk kebutuhan sehari-hari.`}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 className="h-3.5 w-3.5" />
                    ± {formatNumber(service.estimatedHours)} jam
                  </span>
                  <span>per {shortUnit(service.unit)}</span>
                </div>
                <p className="mt-3 text-lg font-semibold tabular-nums">
                  {formatIDR(service.price)}
                  <span className="text-sm font-normal text-muted"> /{shortUnit(service.unit)}</span>
                </p>
              </li>
            ))}
          </ServiceCarousel>
        )}

        {services.length > 0 ? (
          <div className="mt-8 text-center">
            <a href="#harga" className="btn btn-secondary px-5 py-2.5">
              Lihat Semua Harga
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        ) : null}
      </div>
    </section>
  );
}
