import { z } from "zod";
import { NOTIFICATION_EVENTS, ORDER_STATUSES, PLANS, ROLES, UNITS } from "./constants";

/**
 * Zod schemas for every API payload.
 *
 * Money fields are integers (rupiah) and totals are never accepted from the
 * client: only inputs such as quantity, unit price, fees and discount are.
 */

/**
 * Optional free text.
 *
 * `""`, `null` dan field yang tidak dikirim semuanya dinormalkan menjadi `null`.
 * `null` harus diterima karena form mengirim `null` untuk field opsional yang
 * dikosongkan (mis. `condition` pada item intake), dan `.optional()` saja hanya
 * menerima `undefined`.
 */
const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

export const phoneSchema = z
  .string()
  .trim()
  .max(24)
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine((value) => value === null || /^[\d+()\-\s]{6,24}$/.test(value), {
    message: "Nomor telepon tidak valid.",
  });

export const emailSchema = z
  .string()
  .trim()
  .max(160)
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value.toLowerCase() : null))
  .refine((value) => value === null || z.string().email().safeParse(value).success, {
    message: "Format email tidak valid.",
  });

export const moneySchema = z.coerce.number().int().min(0).max(2_000_000_000);

export const unitSchema = z
  .string()
  .trim()
  .refine((value) => UNITS.some((unit) => unit.value === value), { message: "Satuan tidak dikenal." });

// ---------------------------------------------------------------- auth

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format email tidak valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(200),
});

export const userCreateSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120),
  email: z.string().trim().toLowerCase().email("Format email tidak valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(200),
  role: z.enum(ROLES),
  partnerId: z.string().trim().min(1).optional().nullable(),
  active: z.boolean().optional().default(true),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  role: z.enum(ROLES),
  partnerId: z.string().trim().min(1).optional().nullable(),
  active: z.boolean(),
  password: z
    .string()
    .max(200)
    .optional()
    .transform((value) => (value && value.length >= 6 ? value : undefined)),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
  newPassword: z.string().min(6, "Kata sandi baru minimal 6 karakter.").max(200),
});

// ---------------------------------------------------------------- master data

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120),
  phone: phoneSchema,
  email: emailSchema,
  address: optionalText(400),
  notes: optionalText(500),
  active: z.boolean().optional().default(true),
});

/** PATCH semantics: field yang tidak dikirim tidak diubah. */
export const customerUpdateSchema = customerSchema.partial();

export const partnerSchema = z.object({
  name: z.string().trim().min(2, "Nama partner minimal 2 karakter.").max(140),
  picName: optionalText(120),
  phone: phoneSchema,
  email: emailSchema,
  address: optionalText(400),
  category: optionalText(60),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
  startDate: z.coerce.date().optional().nullable(),
  paymentTermDays: z.coerce.number().int().min(0).max(365).default(14),
  creditLimit: moneySchema.default(0),
  billingCycle: z.enum(["PER_TRANSACTION", "DAILY", "WEEKLY", "MONTHLY"]).default("MONTHLY"),
  notes: optionalText(500),
});

/** PATCH semantics: field yang tidak dikirim tidak diubah. */
export const partnerUpdateSchema = partnerSchema.partial();

/** Kategori item operasional partner (ItemCategory). */
export const categorySchema = z.object({
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter.").max(80),
  unit: z.string().trim().min(1).max(16).default("pcs"),
  notes: optionalText(240),
  active: z.boolean().optional().default(true),
});

/** Kode layanan: huruf, angka dan tanda hubung (mis. CUCI-KG). */
export const serviceCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Kode minimal 2 karakter.")
  .max(32, "Kode maksimal 32 karakter.")
  .regex(/^[A-Z0-9-]+$/, "Kode hanya boleh berisi huruf, angka, dan tanda hubung.");

export const serviceSchema = z.object({
  code: serviceCodeSchema.optional().nullable(),
  name: z.string().trim().min(2, "Nama layanan minimal 2 karakter.").max(120),
  category: z.string().trim().min(2, "Kategori wajib diisi.").max(60).default("Cuci"),
  unit: unitSchema,
  price: moneySchema,
  estimatedHours: z.coerce.number().int().min(1, "Estimasi minimal 1 jam.").max(720).default(48),
  description: optionalText(300),
  active: z.boolean().optional().default(true),
});

/** PATCH semantics: field yang tidak dikirim tidak diubah. */
export const serviceUpdateSchema = serviceSchema.partial();

export const treatmentSchema = z.object({
  name: z.string().trim().min(2, "Nama treatment minimal 2 karakter.").max(120),
  price: moneySchema,
  description: optionalText(300),
  active: z.boolean().optional().default(true),
});

export const treatmentUpdateSchema = treatmentSchema.partial();

export const partnerPriceSchema = z.object({
  items: z
    .array(
      z.object({
        serviceId: z.string().trim().min(1),
        price: moneySchema.nullable(),
      }),
    )
    .min(1, "Minimal satu layanan."),
});

// ---------------------------------------------------------------- orders

export const PAYMENT_METHOD_VALUES = ["CASH", "TRANSFER", "QRIS", "EWALLET", "OTHER"] as const;

export const orderItemSchema = z.object({
  serviceId: z.string().trim().min(1).optional().nullable(),
  categoryId: z.string().trim().min(1).optional().nullable(),
  serviceName: z.string().trim().min(1, "Nama item wajib diisi.").max(140),
  serviceUnit: unitSchema,
  quantity: z.coerce.number().positive("Jumlah harus lebih dari 0.").max(1_000_000),
  unitPrice: moneySchema,
  discount: moneySchema.default(0),
  /** Berat timbangan baris (kg); opsional untuk pesanan retail tanpa timbangan. */
  weightKg: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
  note: optionalText(240),
  treatments: z
    .array(
      z.object({
        treatmentId: z.string().trim().min(1).optional().nullable(),
        name: z.string().trim().min(1).max(140),
        price: moneySchema,
        quantity: z.coerce.number().int().min(1).max(50).default(1),
      }),
    )
    .max(20)
    .default([]),
});

const orderBase = {
  customerId: z.string().trim().min(1).optional().nullable(),
  partnerId: z.string().trim().min(1).optional().nullable(),
  // quick walk-in customer creation, used when no customerId is supplied
  customerName: optionalText(120),
  customerPhone: phoneSchema,
  items: z.array(orderItemSchema).min(1, "Minimal satu item layanan."),
  discountType: z.enum(["PERCENT", "FIXED"]).optional().nullable(),
  discountValue: moneySchema.default(0),
  discountReason: optionalText(200),
  pickupFee: moneySchema.default(0),
  deliveryFee: moneySchema.default(0),
  additionalFee: moneySchema.default(0),
  taxRate: z.coerce.number().int().min(0).max(100).default(0),
  estimatedDoneAt: z.coerce.date().optional().nullable(),
  notes: optionalText(500),
  internalNotes: optionalText(500),
};

export const orderCreateSchema = z
  .object({
    type: z.enum(["RETAIL", "PARTNER"]).default("RETAIL"),
    // Opsional: tautkan pesanan ke batch intake partner asal barang.
    intakeBatchId: z.string().trim().max(40).optional().nullable(),
    sendNotification: z.boolean().default(true),
    advancePayment: z
      .object({
        amount: moneySchema,
        method: z.enum(PAYMENT_METHOD_VALUES).default("CASH"),
        reference: optionalText(80),
        note: optionalText(200),
        sendNotification: z.boolean().optional().default(false),
      })
      .optional(),
    ...orderBase,
  })
  .refine((data) => (data.type === "PARTNER" ? Boolean(data.partnerId) : true), {
    message: "Partner wajib dipilih untuk pesanan partner.",
    path: ["partnerId"],
  })
  .refine((data) => (data.type === "RETAIL" ? Boolean(data.customerId || data.customerName) : true), {
    message: "Pelanggan wajib dipilih atau diisi.",
    path: ["customerId"],
  });

export const orderUpdateSchema = z.object({
  ...orderBase,
  internalNotes: optionalText(500),
});

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: optionalText(240),
  notify: z.boolean().default(true),
});

export const orderCancelSchema = z.object({
  reason: z.string().trim().min(3, "Alasan pembatalan minimal 3 karakter.").max(240),
});

export const paymentSchema = z.object({
  amount: moneySchema.refine((value) => value > 0, { message: "Nominal pembayaran harus lebih dari 0." }),
  method: z.enum(PAYMENT_METHOD_VALUES).default("CASH"),
  reference: optionalText(80),
  note: optionalText(200),
  paidAt: z.coerce.date().optional().nullable(),
  type: z.enum(["PAYMENT", "REFUND"]).default("PAYMENT"),
  sendNotification: z.boolean().optional().default(false),
});

// ---------------------------------------------------------------- finance

export const expenseSchema = z.object({
  date: z.coerce.date(),
  category: z.string().trim().min(2, "Kategori wajib diisi.").max(60),
  description: z.string().trim().min(2, "Keterangan minimal 2 karakter.").max(240),
  amount: moneySchema.refine((value) => value > 0, { message: "Nominal harus lebih dari 0." }),
  method: z.enum(PAYMENT_METHOD_VALUES).default("CASH"),
  note: optionalText(300),
});

export const revenueTargetSchema = z.object({
  periodType: z.enum(["DAILY", "MONTHLY", "YEARLY"]),
  periodKey: z
    .string()
    .trim()
    .regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, "Format periode harus 2026, 2026-10, atau 2026-10-21."),
  amount: moneySchema,
  note: optionalText(240),
});

/** Ubah nominal/catatan target yang sudah ada (periode tidak berubah). */
export const targetUpdateSchema = z.object({
  amount: moneySchema,
  note: optionalText(240),
});

/** Terbitkan invoice untuk satu pesanan. */
export const invoiceIssueSchema = z.object({
  sendNotification: z.boolean().default(false),
  notes: optionalText(300),
});


// ---------------------------------------------------------------- partner ops

const partnerItemBase = {
  categoryId: z.string().trim().min(1).optional().nullable(),
  itemName: z.string().trim().min(2, "Nama item minimal 2 karakter.").max(140),
  quantity: z.coerce.number().min(0).max(1_000_000),
  unit: z.string().trim().min(1).max(16).default("pcs"),
  note: optionalText(240),
};

export const intakeSchema = z.object({
  partnerId: z.string().trim().min(1, "Partner wajib dipilih."),
  receivedAt: z.coerce.date().optional().nullable(),
  referenceNo: optionalText(80),
  notes: optionalText(500),
  items: z
    .array(
      z.object({
        ...partnerItemBase,
        weightKg: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
        condition: optionalText(80),
      }),
    )
    .min(1, "Minimal satu item intake."),
});

export const dispatchSchema = z.object({
  partnerId: z.string().trim().min(1, "Partner wajib dipilih."),
  intakeBatchId: z.string().trim().min(1).optional().nullable(),
  dispatchedAt: z.coerce.date().optional().nullable(),
  receivedByName: optionalText(120),
  notes: optionalText(500),
  items: z.array(z.object({ ...partnerItemBase })).min(1, "Minimal satu item pengiriman."),
});

export const adjustmentSchema = z.object({
  partnerId: z.string().trim().min(1, "Partner wajib dipilih."),
  intakeBatchId: z.string().trim().min(1).optional().nullable(),
  categoryId: z.string().trim().min(1).optional().nullable(),
  itemName: z.string().trim().min(2, "Nama item minimal 2 karakter.").max(140),
  quantity: z.coerce
    .number()
    .refine((value) => value !== 0, { message: "Selisih tidak boleh 0." })
    .refine((value) => Math.abs(value) <= 1_000_000, { message: "Selisih terlalu besar." }),
  reason: z.string().trim().min(3, "Alasan minimal 3 karakter.").max(240),
});

export const partnerInvoiceSchema = z
  .object({
    partnerId: z.string().trim().min(1, "Partner wajib dipilih."),
    sendNotification: z.boolean().default(true),
    periodStart: z.coerce.date(),
    periodEnd: z.coerce.date(),
    /** Jenis diskon invoice: persen dari subtotal atau nominal rupiah. */
    discountType: z.enum(["PERCENT", "FIXED"]).optional().nullable(),
    discount: moneySchema.default(0),
    notes: optionalText(500),
    orderIds: z.array(z.string().trim().min(1)).optional(),
  })
  .refine((data) => data.discountType !== "PERCENT" || data.discount <= 100, {
    message: "Diskon persen maksimal 100%.",
    path: ["discount"],
  });

export const partnerPaymentSchema = z.object({
  sendNotification: z.boolean().default(false),
  amount: moneySchema.refine((value) => value > 0, { message: "Nominal harus lebih dari 0." }),
  method: z.enum(PAYMENT_METHOD_VALUES).default("CASH"),
  reference: optionalText(80),
  note: optionalText(200),
  paidAt: z.coerce.date().optional().nullable(),
});

/** Pembatalan invoice partner tanpa pembayaran (VOID). */
export const partnerInvoiceVoidSchema = z.object({
  reason: z.string().trim().min(3, "Alasan minimal 3 karakter.").max(240),
});

// ---------------------------------------------------------------- messaging

export const whatsappSendSchema = z.object({
  event: z.enum(NOTIFICATION_EVENTS),
  orderId: z.string().trim().min(1).optional().nullable(),
  to: optionalText(24),
  message: z.string().trim().min(1, "Pesan tidak boleh kosong.").max(4000).optional(),
  force: z.boolean().default(false),
});

export const whatsappTestSchema = z.object({
  to: z.string().trim().min(6, "Nomor tujuan wajib diisi.").max(24),
  message: z.string().trim().min(1, "Pesan tidak boleh kosong.").max(1000),
});

// ---------------------------------------------------------------- settings

/**
 * Pengaturan disimpan sebagai pasangan key/value (tabel Setting).
 * API hanya menerima nilai skalar; key yang tidak dikenal diabaikan oleh
 * saveSettings sehingga klien tidak bisa menyisipkan baris baru.
 */
export const settingsUpdateSchema = z
  .object({
    values: z.record(z.union([z.string().max(20_000), z.number(), z.boolean()])),
  })
  .refine((data) => Object.keys(data.values).length > 0, {
    message: "Tidak ada pengaturan yang dikirim.",
  });
