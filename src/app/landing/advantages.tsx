import { Clock3, SearchCheck, Shirt, Tags } from "lucide-react";

const ITEMS = [
  {
    icon: Clock3,
    title: "Hemat waktu & tenaga",
    body: "Cucian ditangani dari cuci, kering, hingga setrika rapi. Anda tinggal fokus pada kegiatan lain.",
  },
  {
    icon: Shirt,
    title: "Layanan sesuai kebutuhan",
    body: "Cuci, setrika, express, bedding, hingga sepatu — pilih layanan yang paling sesuai buat Anda.",
  },
  {
    icon: Tags,
    title: "Harga jelas & transparan",
    body: "Setiap layanan menampilkan harga dan satuannya, sehingga Anda tahu biaya sejak awal.",
  },
  {
    icon: SearchCheck,
    title: "Mudah dipantau",
    body: "Cek status dan perkiraan selesai cucian kapan saja cukup dengan nomor pesanan.",
  },
];

export function Advantages() {
  return (
    <section id="keunggulan" className="landing-section border-b">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <span className="landing-eyebrow">Kenapa Buna Laundry</span>
          <h2 className="landing-heading mt-4">Cucian bersih tanpa repot</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Kami hadir agar urusan mencuci jadi lebih ringan, dengan layanan yang jelas dan proses yang mudah.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="card p-5">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: "rgb(var(--brand-soft))", color: "rgb(var(--brand))" }}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}