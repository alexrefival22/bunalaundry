/**
 * Buna Laundry — database seed.
 *
 * Run with `npm run db:seed` (tsx). The script is idempotent: master data is
 * upserted by its natural key (email, code, name) so it can be executed on a
 * fresh database as well as on an existing one without duplicating rows.
 *
 * Demo orders are only created when the Order table is empty, so production
 * data is never touched by a re-run.
 */

import type { Customer, Partner, Service } from "@prisma/client";
import { prisma } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import { computeOrderTotals } from "../src/lib/pricing";
import { settingDefaults } from "../src/lib/settings";

const DEMO_PASSWORD = "Buna12345!";

function wibDateKey(date: Date = new Date()): string {
  const wib = new Date(date.getTime() + 7 * 3_600_000);
  return wib.toISOString().slice(0, 10).replace(/-/g, "");
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

// ---------------------------------------------------------------- users

type SeedUser = {
  name: string;
  email: string;
  role: "OWNER" | "ADMIN" | "CASHIER" | "OPERATOR" | "PARTNER";
  phone: string;
};

const USERS: SeedUser[] = [
  { name: "Buna Owner", email: "owner@bunalaundry.id", role: "OWNER", phone: "081200000001" },
  { name: "Admin Operasional", email: "admin@bunalaundry.id", role: "ADMIN", phone: "081200000002" },
  { name: "Kasir Depan", email: "kasir@bunalaundry.id", role: "CASHIER", phone: "081200000003" },
  { name: "Operator Produksi", email: "operator@bunalaundry.id", role: "OPERATOR", phone: "081200000004" },
];

async function seedUsers(partnerId: string | null) {
  const users: Record<string, { id: string; name: string }> = {};

  for (const user of USERS) {
    const row = await prisma.user.upsert({
      where: { email: user.email },
      create: {
        name: user.name,
        email: user.email,
        passwordHash: hashPassword(DEMO_PASSWORD),
        role: user.role,
        phone: user.phone,
      },
      update: { name: user.name, role: user.role, phone: user.phone, active: true },
      select: { id: true, name: true },
    });
    users[user.role] = row;
  }

  const partnerUser = await prisma.user.upsert({
    where: { email: "partner@mitrasenja.id" },
    create: {
      name: "PIC Mitra Senja",
      email: "partner@mitrasenja.id",
      passwordHash: hashPassword(DEMO_PASSWORD),
      role: "PARTNER",
      phone: "081200000005",
      partnerId,
    },
    update: { role: "PARTNER", partnerId, active: true },
    select: { id: true, name: true },
  });
  users.PARTNER = partnerUser;

  return users;
}

// ---------------------------------------------------------------- settings

async function seedSettings() {
  const defaults = settingDefaults();
  const overrides: Record<string, string> = {
    "business.name": "Buna Laundry",
    "business.tagline": "Bersih, Wangi, Tepat Waktu",
    "business.phone": "0812-3456-7890",
    "business.whatsapp": "6281234567890",
    "business.email": "halo@bunalaundry.id",
    "business.address": "Jl. Melati No. 21, Kel. Sukamaju, Bandung",
    "invoice.paymentInfo": "Transfer BCA 1234567890 a.n. Buna Laundry\nQRIS tersedia di kasir.",
    "whatsapp.sender": "6281234567890",
  };

  const entries = Object.entries({ ...defaults, ...overrides });
  for (const [key, value] of entries) {
    await prisma.setting.upsert({
      where: { key },
      create: { key, value },
      update: {}, // keep values already configured by the user
    });
  }
}

// ---------------------------------------------------------------- catalogue

const CATEGORIES = [
  { name: "Kemeja", unit: "pcs" },
  { name: "Kaos", unit: "pcs" },
  { name: "Celana", unit: "pcs" },
  { name: "Jaket", unit: "pcs" },
  { name: "Selimut", unit: "pcs" },
  { name: "Seprai", unit: "pcs" },
  { name: "Handuk", unit: "pcs" },
  { name: "Pakaian Anak", unit: "pcs" },
  { name: "Sepatu", unit: "pasang" },
  { name: "Tas", unit: "pcs" },
];

type SeedService = {
  code: string;
  name: string;
  category: string;
  unit: "KG" | "PCS" | "PAIR" | "SET" | "METER";
  price: number;
  estimatedHours: number;
  description: string;
};

const SERVICES: SeedService[] = [
  { code: "CUCI-KG", name: "Cuci Kering", category: "Cuci", unit: "KG", price: 7000, estimatedHours: 48, description: "Cuci + pengeringan, dilipat rapi." },
  { code: "CUCISETRIKA-KG", name: "Cuci Setrika", category: "Cuci", unit: "KG", price: 10000, estimatedHours: 48, description: "Paket lengkap cuci, kering dan setrika." },
  { code: "SETRIKA-KG", name: "Setrika Saja", category: "Setrika", unit: "KG", price: 6000, estimatedHours: 24, description: "Untuk pakaian yang sudah bersih." },
  { code: "EXPRESS-KG", name: "Cuci Setrika Express", category: "Express", unit: "KG", price: 15000, estimatedHours: 8, description: "Selesai di hari yang sama." },
  { code: "SELIMUT-PCS", name: "Selimut", category: "Bedding", unit: "PCS", price: 25000, estimatedHours: 72, description: "Selimut tebal, cuci terpisah." },
  { code: "BEDCOVER-PCS", name: "Bed Cover", category: "Bedding", unit: "PCS", price: 35000, estimatedHours: 72, description: "Bed cover ukuran besar." },
  { code: "SEPRAI-SET", name: "Seprai Set", category: "Bedding", unit: "SET", price: 20000, estimatedHours: 48, description: "Seprai + sarung bantal." },
  { code: "SEPATU-PAIR", name: "Cuci Sepatu", category: "Sepatu", unit: "PAIR", price: 30000, estimatedHours: 72, description: "Deep clean sol dan upper." },
  { code: "GORDEN-METER", name: "Gorden", category: "Rumah Tangga", unit: "METER", price: 15000, estimatedHours: 96, description: "Dihitung per meter panjang." },
  { code: "JAS-PCS", name: "Jas / Blazer", category: "Premium", unit: "PCS", price: 40000, estimatedHours: 72, description: "Dry clean ringan, setrika uap." },
  { code: "BONEKA-PCS", name: "Boneka", category: "Rumah Tangga", unit: "PCS", price: 20000, estimatedHours: 48, description: "Dicuci higienis, dikeringkan mesin." },
  { code: "KARPET-METER", name: "Karpet", category: "Rumah Tangga", unit: "METER", price: 20000, estimatedHours: 96, description: "Karpet tipis, dihitung per meter." },
];

const TREATMENTS = [
  { name: "Pewangi Ekstra", price: 2000, description: "Tambahan parfum laundry." },
  { name: "Anti Bakteri", price: 3000, description: "Cairan antiseptik tambahan." },
  { name: "Parfum Premium", price: 5000, description: "Aroma tahan lama." },
  { name: "Setrika Uap", price: 2500, description: "Finishing uap untuk kain sensitif." },
  { name: "Lipat Rapi + Plastik", price: 1500, description: "Packing per potong." },
];

async function seedCatalogue() {
  for (const category of CATEGORIES) {
    await prisma.itemCategory.upsert({
      where: { name: category.name },
      create: category,
      update: { unit: category.unit, active: true },
    });
  }

  const services: Record<string, Service> = {};
  for (const service of SERVICES) {
    services[service.code] = await prisma.service.upsert({
      where: { code: service.code },
      create: { ...service, active: true },
      update: {
        name: service.name,
        category: service.category,
        unit: service.unit,
        price: service.price,
        estimatedHours: service.estimatedHours,
        active: true,
      },
    });
  }

  for (const treatment of TREATMENTS) {
    await prisma.treatment.upsert({
      where: { name: treatment.name },
      create: { ...treatment, active: true },
      update: { price: treatment.price, active: true },
    });
  }

  return services;
}



// ---------------------------------------------------------------- partners

type SeedPartner = {
  code: string;
  name: string;
  picName: string;
  phone: string;
  email: string;
  address: string;
  category: string;
  paymentTermDays: number;
  creditLimit: number;
  billingCycle: "PER_TRANSACTION" | "DAILY" | "WEEKLY" | "MONTHLY";
  /** percentage discount applied to the catalogue price */
  discount: number;
};

const PARTNERS: SeedPartner[] = [
  {
    code: "PTR-HOTEL-01",
    name: "Mitra Senja Hotel",
    picName: "Rina Kartika",
    phone: "6281200000101",
    email: "linen@mitrasenja.id",
    address: "Jl. Braga No. 88, Bandung",
    category: "Hotel",
    paymentTermDays: 14,
    creditLimit: 5_000_000,
    billingCycle: "MONTHLY",
    discount: 10,
  },
  {
    code: "PTR-KOS-02",
    name: "Kos Melati",
    picName: "Pak Hendra",
    phone: "6281200000102",
    email: "hendra@kosmelati.id",
    address: "Jl. Dipatiukur No. 12, Bandung",
    category: "Kos",
    paymentTermDays: 7,
    creditLimit: 1_000_000,
    billingCycle: "WEEKLY",
    discount: 5,
  },
];

function partnerPrice(basePrice: number, discountPercent: number): number {
  const discounted = basePrice * (1 - discountPercent / 100);
  return Math.max(500, Math.round(discounted / 500) * 500);
}

async function seedPartners(services: Record<string, Service>) {
  const partners: Record<string, Partner> = {};

  for (const entry of PARTNERS) {
    const { discount, ...data } = entry;
    const partner = await prisma.partner.upsert({
      where: { code: entry.code },
      create: { ...data, status: "ACTIVE", startDate: daysAgo(180) },
      update: { ...data, status: "ACTIVE" },
    });
    partners[entry.code] = partner;

    for (const service of Object.values(services)) {
      const price = partnerPrice(service.price, discount);
      await prisma.partnerServicePrice.upsert({
        where: { partnerId_serviceId: { partnerId: partner.id, serviceId: service.id } },
        create: { partnerId: partner.id, serviceId: service.id, price },
        update: { price },
      });
    }
  }

  return partners;
}

// ---------------------------------------------------------------- customers

const CUSTOMERS = [
  { code: "CUS-9001", name: "Ibu Siti Rahmawati", phone: "6281200000201", address: "Jl. Sukamaju No. 4, Bandung", notes: "Langganan paket cuci setrika." },
  { code: "CUS-9002", name: "Bapak Andi Pratama", phone: "6281200000202", address: "Jl. Cihampelas No. 77, Bandung", notes: null },
  { code: "CUS-9003", name: "Ibu Dewi Lestari", phone: "6281200000203", address: "Komplek Setiabudi Blok C3, Bandung", notes: "Alergi pewangi kuat." },
  { code: "CUS-9004", name: "Rudi Hartono", phone: "6281200000204", address: "Jl. Pasteur No. 19, Bandung", notes: null },
];

async function seedCustomers(): Promise<Customer[]> {
  const customers: Customer[] = [];
  for (const customer of CUSTOMERS) {
    customers.push(
      await prisma.customer.upsert({
        where: { code: customer.code },
        create: { ...customer, active: true },
        update: { name: customer.name, phone: customer.phone, address: customer.address },
      }),
    );
  }

  // keep the runtime sequence above the seeded codes so new rows never collide
  await prisma.counter.upsert({
    where: { key: "customer:code" },
    create: { key: "customer:code", value: 9004 },
    update: {},
  });

  return customers;
}

// ---------------------------------------------------------------- demo orders

type Totals = ReturnType<typeof computeOrderTotals>;

function itemData(items: Totals["items"]) {
  return items.map((item) => ({
    serviceId: item.serviceId,
    categoryId: item.categoryId,
    serviceName: item.serviceName,
    serviceUnit: item.serviceUnit,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discount: item.discount,
    lineTotal: item.lineTotal,
    note: item.note,
    treatments: {
      create: item.treatments.map((treatment) => ({
        treatmentId: treatment.treatmentId,
        name: treatment.name,
        price: treatment.price,
        quantity: treatment.quantity,
        total: treatment.total,
      })),
    },
  }));
}

async function seedDemoOrders(ctx: {
  services: Record<string, Service>;
  customers: Customer[];
  partners: Record<string, Partner>;
  ownerId: string;
  cashierId: string;
  operatorId: string;
}) {
  if ((await prisma.order.count()) > 0) return 0;

  const stamp = wibDateKey();
  const treatments = await prisma.treatment.findMany();
  const treatmentId = (name: string) => treatments.find((t) => t.name === name)?.id ?? null;
  const { services, customers, partners } = ctx;
  const senja = partners["PTR-HOTEL-01"];
  const melati = partners["PTR-KOS-02"];

  const partnerPriceFor = async (partnerId: string, serviceId: string, fallback: number) => {
    const row = await prisma.partnerServicePrice.findUnique({
      where: { partnerId_serviceId: { partnerId, serviceId } },
    });
    return row?.price ?? fallback;
  };

  const retail: Totals = computeOrderTotals({
    items: [
      {
        serviceId: services["CUCISETRIKA-KG"].id,
        serviceName: services["CUCISETRIKA-KG"].name,
        serviceUnit: "KG",
        quantity: 3.5,
        unitPrice: services["CUCISETRIKA-KG"].price,
        treatments: [{ treatmentId: treatmentId("Pewangi Ekstra"), name: "Pewangi Ekstra", price: 2000, quantity: 1 }],
      },
      {
        serviceId: services["SELIMUT-PCS"].id,
        serviceName: services["SELIMUT-PCS"].name,
        serviceUnit: "PCS",
        quantity: 1,
        unitPrice: services["SELIMUT-PCS"].price,
      },
    ],
    discount: { type: "PERCENT", value: 5 },
    deliveryFee: 5000,
  });

  await prisma.order.create({
    data: {
      orderNo: `BL-ORD-${stamp}-9001`,
      type: "RETAIL",
      customerId: customers[0].id,
      status: "READY",
      paymentStatus: "PAID",
      receivedAt: daysAgo(2),
      estimatedDoneAt: new Date(),
      subtotal: retail.subtotal,
      itemDiscount: retail.itemDiscount,
      discountType: "PERCENT",
      discountValue: 5,
      discountAmount: retail.discountAmount,
      discountReason: "Pelanggan langganan",
      pickupFee: retail.pickupFee,
      deliveryFee: retail.deliveryFee,
      additionalFee: retail.additionalFee,
      taxRate: retail.taxRate,
      taxAmount: retail.taxAmount,
      total: retail.total,
      paidAmount: retail.total,
      dueAmount: 0,
      notes: "Antar ke Jl. Sukamaju No. 4 setelah selesai.",
      createdById: ctx.cashierId,
      items: { create: itemData(retail.items) },
      statusHistory: {
        create: [
          { toStatus: "RECEIVED", changedById: ctx.cashierId, note: "Pesanan dibuat" },
          { fromStatus: "RECEIVED", toStatus: "READY", changedById: ctx.operatorId, note: "Selesai dilipat dan dikemas" },
        ],
      },
      payments: {
        create: {
          receiptNo: `BL-PAY-${stamp}-9001`,
          amount: retail.total,
          method: "CASH",
          paidAt: daysAgo(1),
          receivedById: ctx.cashierId,
        },
      },
    },
  });

  const partnerItems = [
    {
      serviceId: services["CUCI-KG"].id,
      serviceName: services["CUCI-KG"].name,
      serviceUnit: "KG",
      quantity: 12,
      unitPrice: await partnerPriceFor(senja.id, services["CUCI-KG"].id, services["CUCI-KG"].price),
    },
    {
      serviceId: services["SEPRAI-SET"].id,
      serviceName: services["SEPRAI-SET"].name,
      serviceUnit: "SET",
      quantity: 10,
      unitPrice: await partnerPriceFor(senja.id, services["SEPRAI-SET"].id, services["SEPRAI-SET"].price),
    },
  ];
  const partnerTotals = computeOrderTotals({ items: partnerItems });

  await prisma.order.create({
    data: {
      orderNo: `BL-ORD-${stamp}-9002`,
      type: "PARTNER",
      partnerId: senja.id,
      status: "WASHING",
      paymentStatus: "UNPAID",
      receivedAt: daysAgo(1),
      estimatedDoneAt: new Date(Date.now() + 2 * 86_400_000),
      subtotal: partnerTotals.subtotal,
      itemDiscount: partnerTotals.itemDiscount,
      discountAmount: partnerTotals.discountAmount,
      taxRate: partnerTotals.taxRate,
      taxAmount: partnerTotals.taxAmount,
      total: partnerTotals.total,
      paidAmount: 0,
      dueAmount: partnerTotals.total,
      notes: "Linen kamar lantai 3, pisahkan handuk.",
      createdById: ctx.cashierId,
      items: { create: itemData(partnerTotals.items) },
      statusHistory: {
        create: [
          { toStatus: "RECEIVED", changedById: ctx.cashierId, note: "Pesanan dibuat" },
          { fromStatus: "RECEIVED", toStatus: "QUEUED", changedById: ctx.operatorId },
          { fromStatus: "QUEUED", toStatus: "WASHING", changedById: ctx.operatorId, note: "Mulai dicuci" },
        ],
      },
    },
  });

  const completedItems = [
    {
      serviceId: services["SETRIKA-KG"].id,
      serviceName: services["SETRIKA-KG"].name,
      serviceUnit: "KG",
      quantity: 2,
      unitPrice: services["SETRIKA-KG"].price,
    },
    {
      serviceId: services["JAS-PCS"].id,
      serviceName: services["JAS-PCS"].name,
      serviceUnit: "PCS",
      quantity: 1,
      unitPrice: services["JAS-PCS"].price,
      treatments: [{ treatmentId: treatmentId("Setrika Uap"), name: "Setrika Uap", price: 2500, quantity: 1 }],
    },
  ];
  const completedTotals = computeOrderTotals({
    items: completedItems,
    discount: { type: "FIXED", value: 2000 },
  });

  await prisma.order.create({
    data: {
      orderNo: `BL-ORD-${stamp}-9003`,
      type: "RETAIL",
      customerId: customers[1].id,
      status: "COMPLETED",
      paymentStatus: "PAID",
      receivedAt: daysAgo(5),
      estimatedDoneAt: daysAgo(3),
      completedAt: daysAgo(3),
      pickedUpAt: daysAgo(3),
      subtotal: completedTotals.subtotal,
      itemDiscount: completedTotals.itemDiscount,
      discountType: "FIXED",
      discountValue: 2000,
      discountAmount: completedTotals.discountAmount,
      discountReason: "Komplain noda sebelumnya",
      taxRate: completedTotals.taxRate,
      taxAmount: completedTotals.taxAmount,
      total: completedTotals.total,
      paidAmount: completedTotals.total,
      dueAmount: 0,
      createdById: ctx.ownerId,
      items: { create: itemData(completedTotals.items) },
      statusHistory: {
        create: [
          { toStatus: "RECEIVED", changedById: ctx.ownerId, note: "Pesanan dibuat" },
          { fromStatus: "RECEIVED", toStatus: "READY", changedById: ctx.operatorId },
          { fromStatus: "READY", toStatus: "COMPLETED", changedById: ctx.cashierId, note: "Diambil pelanggan" },
        ],
      },
      payments: {
        create: {
          receiptNo: `BL-PAY-${stamp}-9002`,
          amount: completedTotals.total,
          method: "QRIS",
          paidAt: daysAgo(3),
          receivedById: ctx.cashierId,
        },
      },
    },
  });

  // seeded documents use the 9000-range, so the daily counters start above them
  await prisma.counter.upsert({
    where: { key: `order:${stamp}` },
    create: { key: `order:${stamp}`, value: 9003 },
    update: {},
  });
  await prisma.counter.upsert({
    where: { key: `payment:${stamp}` },
    create: { key: `payment:${stamp}`, value: 9002 },
    update: {},
  });

  return 3;
}

// ---------------------------------------------------------------- main

async function main() {
  console.log("→ Seeding settings, catalogue, partners, customers and users…");

  await seedSettings();
  const services = await seedCatalogue();
  const partners = await seedPartners(services);
  const customers = await seedCustomers();
  const users = await seedUsers(partners["PTR-HOTEL-01"].id);

  const orders = await seedDemoOrders({
    services,
    customers,
    partners,
    ownerId: users.OWNER.id,
    cashierId: users.CASHIER.id,
    operatorId: users.OPERATOR.id,
  });

  console.log(`   services: ${Object.keys(services).length}, partners: ${Object.keys(partners).length}`);
  console.log(`   customers: ${customers.length}, demo orders created: ${orders}`);
  console.log("\nLogin demo (semua memakai password yang sama):");
  console.table(
    [
      { role: "OWNER", email: "owner@bunalaundry.id" },
      { role: "ADMIN", email: "admin@bunalaundry.id" },
      { role: "CASHIER", email: "kasir@bunalaundry.id" },
      { role: "OPERATOR", email: "operator@bunalaundry.id" },
      { role: "PARTNER", email: "partner@mitrasenja.id" },
    ].map((row) => ({ ...row, password: DEMO_PASSWORD })),
  );
  console.log("\n⚠  Ganti password demo sebelum dipakai di produksi.");
}

main()
  .catch((error) => {
    console.error("Seed gagal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

