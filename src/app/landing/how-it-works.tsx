const STEPS = [
  {
    title: "Pilih layanan",
    body: "Tentukan kebutuhan Anda — cuci kering, cuci setrika, express, atau perawatan khusus lainnya.",
  },
  {
    title: "Pesan atau serahkan cucian",
    body: "Hubungi kami lewat WhatsApp atau datang langsung. Tim kami mencatat layanan dan kebutuhan Anda.",
  },
  {
    title: "Pantau prosesnya",
    body: "Gunakan nomor pesanan untuk melihat status cucian dan perkiraan selesainya.",
  },
  {
    title: "Ambil dalam keadaan bersih & rapi",
    body: "Cucian selesai sesuai perkiraan dan siap diambil dalam keadaan bersih, wangi, dan terlipat rapi.",
  },
];

export function HowItWorks() {
  return (
    <section id="cara-kerja" className="landing-section border-b">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <span className="landing-eyebrow">Cara Kerja</span>
          <h2 className="landing-heading mt-4">Proses yang mudah dan jelas</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Empat langkah sederhana dari memilih layanan sampai cucian kembali ke tangan Anda.
          </p>
        </div>

        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="card p-5">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold"
                style={{ backgroundColor: "rgb(var(--brand))", color: "rgb(var(--on-brand))" }}
              >
                {index + 1}
              </span>
              <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}