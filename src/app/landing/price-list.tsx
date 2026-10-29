import { Info } from "lucide-react";
import { unitLabel } from "@/lib/constants";
import { formatIDR, formatNumber } from "@/lib/format";
import type { PublicServiceHighlight } from "@/lib/services";
import { PriceCalculator } from "./price-calculator";

function shortUnit(unit: string): string {
  return unitLabel(unit).replace(/\s*\(.*\)$/, "");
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

export function PriceList({ services }: { services: PublicServiceHighlight[] }) {
  if (services.length === 0) return null;

  const groups = groupByCategory(services);

  return (
    <section id="harga" className="landing-section border-b">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <span className="landing-eyebrow">Daftar Harga</span>
          <h2 className="landing-heading mt-4">Harga transparan, tanpa kejutan</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Kenali perkiraan biaya sejak awal. Harga dihitung per satuan yang tercantum pada tiap layanan.
          </p>
        </div>

        <PriceCalculator services={services} />
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {groups.map((group) => (
            <div key={group.category} className="surface">
              <p className="border-b px-5 py-3 text-sm font-semibold">{group.category}</p>
              <ul>
                {group.services.map((service) => (
                  <li
                    key={service.id}
                    className="flex items-center justify-between gap-4 border-b px-5 py-4 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium">{service.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        per {shortUnit(service.unit)} · ± {formatNumber(service.estimatedHours)} jam
                      </p>
                    </div>
                    <p className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                      {formatIDR(service.price)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-4 flex items-start gap-2 text-xs text-muted">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Harga berlaku per satuan yang tercantum. Perkiraan selesai dapat berbeda sesuai kondisi cucian;
          konfirmasikan saat memesan.
        </p>
      </div>
    </section>
  );
}
