"use client";

import { useState } from "react";
import { CheckCircle2, SearchCheck, Shirt, Sparkles } from "lucide-react";

/**
 * Visual hero memakai gambar yang diunggah dari Pengaturan (`heroImage`),
 * lalu fallback ke `/images/hero.png`, dan terakhir ke komposisi ikon baju
 * supaya halaman tidak pernah menampilkan gambar rusak.
 */
export function HeroVisual({ heroImage }: { heroImage?: string }) {
  const [failed, setFailed] = useState(false);
  const src = heroImage?.trim() || "/images/hero.png";

  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md">
      <span className="landing-glow -left-6 -top-8 h-40 w-40" />
      <span className="landing-glow -bottom-10 right-0 h-48 w-48" />

      <div
        className="relative aspect-[4/3] overflow-hidden rounded-3xl border"
        style={{ backgroundColor: "rgb(var(--brand-soft))", borderColor: "rgb(var(--border))" }}
      >
        {failed ? (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <Shirt className="h-24 w-24 sm:h-28 sm:w-28" style={{ color: "rgb(var(--brand))" }} />
            <p className="mt-4 inline-flex items-center justify-center gap-2 text-sm font-medium">
              <Sparkles className="h-4 w-4" style={{ color: "rgb(var(--brand))" }} />
              Bersih, wangi, dan rapi
            </p>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt="Cucian bersih dan rapi di Buna Laundry"
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        )}
      </div>

      <div className="card absolute -top-3 right-4 flex items-center gap-2 px-3 py-2 shadow-lift">
        <CheckCircle2 className="h-4 w-4" style={{ color: "rgb(var(--brand))" }} />
        <span className="text-xs font-medium">Hasil rapi & terlipat</span>
      </div>
      <div className="card absolute -bottom-4 left-4 flex items-center gap-2 px-3 py-2 shadow-lift">
        <SearchCheck className="h-4 w-4" style={{ color: "rgb(var(--brand))" }} />
        <span className="text-xs font-medium">Status mudah dipantau</span>
      </div>
    </div>
  );
}