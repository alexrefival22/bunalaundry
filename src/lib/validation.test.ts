import { describe, expect, it } from "vitest";
import {
  adjustmentSchema,
  dispatchSchema,
  expenseSchema,
  intakeSchema,
  invoiceIssueSchema,
  orderCreateSchema,
  partnerInvoiceSchema,
  partnerInvoiceVoidSchema,
  partnerPaymentSchema,
  partnerUpdateSchema,
  revenueTargetSchema,
  settingsUpdateSchema,
  userUpdateSchema,
  whatsappTestSchema,
} from "./validation";

const ORDER_ITEM = {
  serviceName: "Cuci Setrika",
  serviceUnit: "KG",
  quantity: 2,
  unitPrice: 25_000,
};

describe("expenseSchema", () => {
  it("menerima pengeluaran valid", () => {
    const parsed = expenseSchema.safeParse({
      date: "2026-10-21",
      category: "Listrik & Air",
      description: "Token listrik",
      amount: 200_000,
    });
    expect(parsed.success).toBe(true);
  });

  it("menolak nominal nol atau negatif", () => {
    const parsed = expenseSchema.safeParse({
      date: "2026-10-21",
      category: "Listrik & Air",
      description: "Token listrik",
      amount: 0,
    });
    expect(parsed.success).toBe(false);
  });
});

describe("revenueTargetSchema", () => {
  it.each(["2026", "2026-10", "2026-10-21"])("menerima periode %s", (periodKey) => {
    const parsed = revenueTargetSchema.safeParse({ periodType: "MONTHLY", periodKey, amount: 1_000_000 });
    expect(parsed.success).toBe(true);
  });

  it("menolak format periode yang tidak dikenal", () => {
    const parsed = revenueTargetSchema.safeParse({ periodType: "MONTHLY", periodKey: "2026/10", amount: 1_000_000 });
    expect(parsed.success).toBe(false);
  });
});

describe("settingsUpdateSchema", () => {
  it("menerima nilai string, angka, dan boolean", () => {
    const parsed = settingsUpdateSchema.safeParse({
      values: { "business.name": "Buna Laundry", "business.taxRate": 11, "whatsapp.enabled": false },
    });
    expect(parsed.success).toBe(true);
  });

  it("menolak payload kosong", () => {
    const parsed = settingsUpdateSchema.safeParse({ values: {} });
    expect(parsed.success).toBe(false);
  });
});

describe("partnerUpdateSchema", () => {
  it("tidak mengisi default saat field tidak dikirim (PATCH semantics)", () => {
    const parsed = partnerUpdateSchema.parse({ name: "Hotel Baru" });
    expect(parsed.name).toBe("Hotel Baru");
    expect(parsed.status).toBeUndefined();
    expect(parsed.paymentTermDays).toBeUndefined();
    expect(parsed.creditLimit).toBeUndefined();
  });

  it("mengubah status saja tetap valid", () => {
    const parsed = partnerUpdateSchema.safeParse({ status: "INACTIVE" });
    expect(parsed.success).toBe(true);
  });
});

describe("userUpdateSchema", () => {
  it("mengabaikan password yang terlalu pendek", () => {
    const parsed = userUpdateSchema.parse({ name: "Admin Baru", role: "ADMIN", active: true, password: "123" });
    expect(parsed.password).toBeUndefined();
  });

  it("mempertahankan password minimal 6 karakter", () => {
    const parsed = userUpdateSchema.parse({ name: "Admin Baru", role: "ADMIN", active: true, password: "rahasia123" });
    expect(parsed.password).toBe("rahasia123");
  });
});

describe("orderCreateSchema", () => {
  it("mewajibkan partner untuk pesanan tipe PARTNER", () => {
    const parsed = orderCreateSchema.safeParse({ type: "PARTNER", items: [ORDER_ITEM] });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path.includes("partnerId"))).toBe(true);
    }
  });

  it("menerima pesanan retail dengan nama pelanggan baru", () => {
    const parsed = orderCreateSchema.safeParse({
      type: "RETAIL",
      customerName: "Ibu Sari",
      items: [ORDER_ITEM],
    });
    expect(parsed.success).toBe(true);
  });

  it("menerima intakeBatchId opsional untuk pesanan partner", () => {
    const parsed = orderCreateSchema.safeParse({
      type: "PARTNER",
      partnerId: "ptr-1",
      intakeBatchId: "batch-1",
      items: [ORDER_ITEM],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.intakeBatchId).toBe("batch-1");
  });

  it("mengabaikan intakeBatchId kosong", () => {
    const parsed = orderCreateSchema.safeParse({
      type: "RETAIL",
      customerName: "Ibu Sari",
      intakeBatchId: "",
      items: [ORDER_ITEM],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.intakeBatchId).toBe("");
  });

  it("menerima pesanan pelanggan lama dengan customerName & customerPhone null", () => {
    const parsed = orderCreateSchema.safeParse({
      type: "RETAIL",
      customerId: "cus-1",
      customerName: null,
      customerPhone: null,
      items: [ORDER_ITEM],
    });
    expect(parsed.success).toBe(true);
  });

  it("menolak pesanan tanpa item", () => {
    const parsed = orderCreateSchema.safeParse({ type: "RETAIL", customerName: "Ibu Sari", items: [] });
    expect(parsed.success).toBe(false);
  });
});

describe("skema lain", () => {
  it("invoiceIssueSchema default tidak mengirim notifikasi", () => {
    expect(invoiceIssueSchema.parse({}).sendNotification).toBe(false);
  });

  it("whatsappTestSchema menolak nomor terlalu pendek", () => {
    expect(whatsappTestSchema.safeParse({ to: "123", message: "Halo" }).success).toBe(false);
  });
});

const INTAKE_ITEM = { itemName: "Sprei King", quantity: 4, unit: "PCS" };

describe("intakeSchema / dispatchSchema", () => {
  it("menerima intake valid dan mengisi default satuan", () => {
    const parsed = intakeSchema.safeParse({
      partnerId: "ptr-1",
      items: [{ itemName: "Sarung Bantal", quantity: 2 }],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.items[0].unit).toBe("pcs");
      expect(parsed.data.receivedAt ?? null).toBeNull();
    }
  });

  it("menolak intake tanpa item", () => {
    expect(intakeSchema.safeParse({ partnerId: "ptr-1", items: [] }).success).toBe(false);
  });

  it("menolak kuantitas negatif pada intake", () => {
    const parsed = intakeSchema.safeParse({
      partnerId: "ptr-1",
      items: [{ ...INTAKE_ITEM, quantity: -1 }],
    });
    expect(parsed.success).toBe(false);
  });

  it("menerima item intake dengan kondisi & berat null (payload form intake)", () => {
    const parsed = intakeSchema.safeParse({
      partnerId: "ptr-1",
      receivedAt: "2026-10-21T03:00:00.000Z",
      referenceNo: "",
      notes: "",
      items: [
        {
          itemName: "Sprei King",
          quantity: 4,
          unit: "PCS",
          weightKg: null,
          condition: null,
          note: "",
        },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.items[0].condition).toBeNull();
      expect(parsed.data.items[0].weightKg).toBeNull();
      expect(parsed.data.items[0].note).toBeNull();
      expect(parsed.data.referenceNo).toBeNull();
      expect(parsed.data.notes).toBeNull();
    }
  });

  it("menormalkan kondisi berupa string kosong menjadi null", () => {
    const parsed = intakeSchema.safeParse({
      partnerId: "ptr-1",
      items: [{ ...INTAKE_ITEM, condition: "" }],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.items[0].condition).toBeNull();
  });

  it("menerima dispatch tanpa batch intake (nullable)", () => {
    const parsed = dispatchSchema.safeParse({ partnerId: "ptr-1", items: [INTAKE_ITEM] });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.intakeBatchId ?? null).toBeNull();
  });

  it("menolak dispatch tanpa item", () => {
    expect(dispatchSchema.safeParse({ partnerId: "ptr-1", items: [] }).success).toBe(false);
  });
});

describe("adjustmentSchema", () => {
  it("menerima selisih negatif dengan alasan", () => {
    const parsed = adjustmentSchema.safeParse({
      partnerId: "ptr-1",
      intakeBatchId: "int-1",
      itemName: "Sprei King",
      quantity: -1,
      reason: "Hilang saat proses",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.quantity).toBe(-1);
  });

  it("menolak selisih 0", () => {
    const parsed = adjustmentSchema.safeParse({
      partnerId: "ptr-1",
      itemName: "Sprei King",
      quantity: 0,
      reason: "Salah hitung",
    });
    expect(parsed.success).toBe(false);
  });

  it("menolak alasan terlalu pendek", () => {
    const parsed = adjustmentSchema.safeParse({
      partnerId: "ptr-1",
      itemName: "Sprei King",
      quantity: 1,
      reason: "no",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("partnerInvoiceSchema / partnerPaymentSchema / partnerInvoiceVoidSchema", () => {
  it("mengisi default diskon 0 dan mengubah tanggal menjadi Date", () => {
    const parsed = partnerInvoiceSchema.parse({
      partnerId: "ptr-1",
      periodStart: "2026-10-01",
      periodEnd: "2026-10-31",
    });
    expect(parsed.discount).toBe(0);
    expect(parsed.periodStart).toBeInstanceOf(Date);
    expect(parsed.orderIds).toBeUndefined();
  });

  it("menolak diskon negatif", () => {
    const parsed = partnerInvoiceSchema.safeParse({
      partnerId: "ptr-1",
      periodStart: "2026-10-01",
      periodEnd: "2026-10-31",
      discount: -5_000,
    });
    expect(parsed.success).toBe(false);
  });

  it("partnerPaymentSchema menolak nominal 0 dan default metode CASH", () => {
    expect(partnerPaymentSchema.safeParse({ amount: 0 }).success).toBe(false);
    expect(partnerPaymentSchema.parse({ amount: 150_000 }).method).toBe("CASH");
  });

  it("menerima diskon persen sampai 100% dan menolak di atasnya", () => {
    const base = { partnerId: "ptr-1", periodStart: "2026-10-01", periodEnd: "2026-10-31" };

    expect(partnerInvoiceSchema.safeParse({ ...base, discountType: "PERCENT", discount: 100 }).success).toBe(true);
    expect(partnerInvoiceSchema.safeParse({ ...base, discountType: "PERCENT", discount: 101 }).success).toBe(false);
    expect(partnerInvoiceSchema.safeParse({ ...base, discountType: "FIXED", discount: 250_000 }).success).toBe(true);
    expect(partnerInvoiceSchema.safeParse({ ...base, discountType: "LAINNYA", discount: 10 }).success).toBe(false);
  });

  it("partnerInvoiceVoidSchema mewajibkan alasan minimal 3 karakter", () => {
    expect(partnerInvoiceVoidSchema.safeParse({ reason: "no" }).success).toBe(false);
    expect(partnerInvoiceVoidSchema.safeParse({ reason: "Salah periode" }).success).toBe(true);
  });
});
