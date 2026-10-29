"use client";

import { useState } from "react";
import { Calculator } from "lucide-react";
import type { PublicServiceHighlight } from "@/lib/services";
import { estimateService, quantityRules } from "@/lib/public-price";
import { formatIDR } from "@/lib/format";
import { unitLabel } from "@/lib/constants";
import { Input, Select } from "@/components/ui/field";

export function PriceCalculator({ services }: { services: PublicServiceHighlight[] }) {
  const [selected, setSelected] = useState(services[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const service = services.find((item) => item.id === selected) ?? services[0];
  if (!service) return null;
  const rules = quantityRules(service.unit);
  const value = quantity.trim() ? Number(quantity) : NaN;
  const total = estimateService(service, value);
  const priceAvailable = estimateService(service, 1) !== null;
  return (
    <div className="card mt-8 p-5 sm:p-7">
      <h3 className="flex items-center gap-2 text-lg font-semibold"><Calculator size={21} /> Cek estimasi harga</h3>
      <p className="mt-2 text-sm text-muted">Pilih layanan, lalu geser jumlah cucian Anda.</p>
      <div className="mt-6 grid items-start gap-6 md:grid-cols-2">
        <div className="space-y-5">
          <div><label htmlFor="estimate-service" className="mb-2 block text-sm font-medium">Layanan</label>
            <Select id="estimate-service" value={service.id} onChange={(event) => { setSelected(event.target.value); setQuantity("1"); }}>
              {services.map((item) => <option key={item.id} value={item.id}>{item.name} — {unitLabel(item.unit)}</option>)}
            </Select>
            <p className="mt-2 text-sm text-muted">{priceAvailable ? `${formatIDR(service.price)} / ${unitLabel(service.unit)}` : "Harga belum tersedia. Silakan hubungi kami."}</p>
          </div>
          <div><label htmlFor="estimate-quantity" className="mb-2 block text-sm font-medium">Jumlah ({unitLabel(service.unit)})</label>
            <Input id="estimate-quantity" type="number" inputMode={rules.step === 1 ? "numeric" : "decimal"} min={rules.min} max={rules.max} step={rules.step} value={quantity}
              aria-invalid={total === null} aria-describedby="estimate-help" onChange={(event) => setQuantity(event.target.value)} />
            <input aria-label={`Geser jumlah ${unitLabel(service.unit)}`} type="range" className="mt-4 w-full accent-current" min={0} max={rules.max} step={rules.sliderStep}
              value={Number.isFinite(value) ? Math.max(0, Math.min(rules.max, value)) : 0}
              onChange={(event) => setQuantity(String(Math.max(rules.sliderStep, Number(event.target.value))))} />
            <p id="estimate-help" className="mt-1 text-xs text-muted">{rules.min}–{rules.max} {unitLabel(service.unit)}. {rules.step === 1 ? "Gunakan jumlah bulat." : "Input manual mendukung dua angka desimal."}</p>
          </div>
        </div>
        <div className="card-muted p-6">
          <p className="text-sm text-muted">Estimasi biaya layanan</p>
          <output className="mt-3 block text-3xl font-semibold tabular-nums" aria-live="polite" aria-atomic="true">{total === null ? "—" : formatIDR(total)}</output>
          {total === null && <p className="mt-2 text-sm text-muted">Pilih layanan dengan harga tersedia dan masukkan jumlah yang valid.</p>}
          <p className="mt-4 text-xs leading-relaxed text-muted">Estimasi harga dasar retail, bukan invoice final. Belum termasuk treatment, diskon, pajak, biaya antar/jemput, atau biaya tambahan. Jumlah akhir mengikuti hasil penimbangan dan konfirmasi petugas. Untuk jumlah di atas {rules.max}, hubungi kami.</p>
        </div>
      </div>
    </div>
  );
}
