"use client";

import { useState } from "react";
import type { PublicActivity } from "@/lib/public-activity";

export function ActivityTicker({ activities }: { activities: PublicActivity[] }) {
  const [paused, setPaused] = useState(false);
  const animate = activities.length >= 3;
  const cards = (duplicate = false) => <ul className="activity-group" aria-hidden={duplicate || undefined}>
    {activities.map((item, index) => <li key={index} className="card w-64 shrink-0 p-5">
      <span className="badge badge-info">{item.status}</span>
      <p className="mt-3 font-semibold">{item.service}</p>
      <p className="mt-2 text-sm text-muted">Rentang cucian: {item.quantity}</p>
      <p className="mt-3 text-xs text-muted">Kelompok aktivitas anonim</p>
    </li>)}
  </ul>;
  return <section className="mt-12 border-t pt-8" aria-labelledby="activity-title">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h2 id="activity-title" className="text-xl font-semibold">Aktivitas laundry</h2>
      {animate && <button className="btn btn-secondary btn-sm" type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "Lanjutkan gerakan" : "Jeda gerakan"}</button>}
    </div>
    <p className="mt-2 max-w-2xl text-sm text-muted">Ringkasan anonim dari aktivitas tujuh hari terakhir, diperbarui berkala. Setiap kelompok mewakili sedikitnya lima pelanggan berbeda. Nama, nomor pesanan, dan invoice tidak ditampilkan; kategori serta jumlah cucian digeneralisasi untuk menjaga privasi.</p>
    {activities.length === 0 ? <div className="card-muted mt-5 p-6 text-sm text-muted">Belum ada cukup aktivitas untuk ditampilkan dengan aman. Gunakan formulir di atas untuk melacak pesanan Anda.</div> :
      <div className={`activity-window mt-5 ${animate ? "activity-animated" : ""}`} tabIndex={0} aria-label="Ringkasan aktivitas anonim" data-paused={paused}>
        <div className="activity-track">{cards()}{animate && cards(true)}</div>
      </div>}
  </section>;
}
