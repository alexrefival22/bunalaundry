"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Bagaimana cara memesan laundry?",
    a: "Anda bisa menghubungi kami melalui WhatsApp atau datang langsung. Tim kami akan mencatat jenis layanan dan kebutuhan cucian Anda.",
  },
  {
    q: "Bagaimana cara mengetahui harga layanan?",
    a: "Harga setiap layanan tercantum pada Daftar Harga di halaman ini, lengkap dengan satuan dan perkiraan waktu pengerjaannya.",
  },
  {
    q: "Bagaimana cara melacak status pesanan?",
    a: "Buka halaman Lacak Pesanan dan masukkan nomor pesanan yang tertera pada nota atau konfirmasi Anda. Status dan perkiraan selesai akan langsung ditampilkan.",
  },
  {
    q: "Bagaimana mengetahui estimasi selesai cucian?",
    a: "Setiap layanan memiliki perkiraan waktu pengerjaan. Perkiraan yang pasti akan dikonfirmasi saat Anda memesan, karena bisa berbeda tergantung kondisi cucian.",
  },
];

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="landing-section border-b">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="text-center">
          <span className="landing-eyebrow">Pertanyaan Umum</span>
          <h2 className="landing-heading mt-4">Yang sering ditanyakan</h2>
        </div>

        <div className="mt-8 space-y-3">
          {FAQS.map((faq, index) => {
            const open = openIndex === index;
            return (
              <div key={faq.q} className="card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenIndex(open ? null : index)}
                  aria-expanded={open}
                  aria-controls={`faq-panel-${index}`}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-semibold sm:text-base">{faq.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
                  />
                </button>
                <div
                  id={`faq-panel-${index}`}
                  hidden={!open}
                  className="border-t px-5 py-4 text-sm leading-relaxed text-muted"
                >
                  {faq.a}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}