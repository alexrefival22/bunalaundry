/**
 * Operasional partner: intake (laundry masuk) → dispatch (laundry keluar) →
 * rekonsiliasi (penyesuaian selisih).
 *
 * Model datanya berbasis batch: setiap IntakeBatch menyimpan item yang diterima
 * dari partner, setiap DispatchBatch menyimpan item yang dikirim kembali. Sisa
 * (outstanding) dihitung per baris item dari `intake + penyesuaian − dispatch`
 * sehingga satu batch bisa dikirim bertahap dan selisihnya bisa dicatat.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { nextDocNumber, type DocPrefixes } from "./numbering";
import { getSettings } from "./settings";
import { docPrefixes } from "./orders";
import { roundQty } from "./pricing";
import { formatQty, wibDateKey, wibDayRange, wibMonthKey, wibMonthRange } from "./format";
import { INTAKE_STATUSES, type IntakeStatus } from "./constants";
import type { SessionUser } from "./auth";
import type { adjustmentSchema, dispatchSchema, intakeSchema } from "./validation";
import type { z } from "zod";

type Tx = Prisma.TransactionClient;

export type IntakeInput = z.infer<typeof intakeSchema>;
export type DispatchInput = z.infer<typeof dispatchSchema>;
export type AdjustmentInput = z.infer<typeof adjustmentSchema>;

export type IntakeItemInput = IntakeInput["items"][number];
export type DispatchItemInput = DispatchInput["items"][number];

/** Baris item yang bisa dibandingkan lintas intake, dispatch dan penyesuaian. */
export type OpsLine = {
  categoryId: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  /** Berat timbangan baris (kg); null/undefined bila tidak ditimbang. */
  weightKg?: number | null;
};

export type OutstandingLine = OpsLine & {
  key: string;
  intakeQty: number;
  dispatchedQty: number;
  adjustedQty: number;
  outstandingQty: number;
  /** Berat sisa baris (kg), diprorata dari sisa kuantitas. Null bila tak ditimbang. */
  weightKg: number | null;
};

// ---------------------------------------------------------------- pure helpers

/** Identity satu baris item: kategori + nama + satuan (case-insensitive). */
export function lineKey(item: {
  categoryId?: string | null;
  itemName: string;
  unit?: string | null;
}): string {
  return [item.categoryId ?? "", item.itemName.trim().toLowerCase(), (item.unit ?? "").trim().toLowerCase()].join(
    "|",
  );
}

/** Penyesuaian tidak menyimpan satuan, jadi dicocokkan ke kategori + nama item. */
export function adjustmentKey(item: { categoryId?: string | null; itemName: string }): string {
  return [item.categoryId ?? "", item.itemName.trim().toLowerCase()].join("|");
}

/** Pembulatan 2 desimal untuk nilai bersandi (penyesuaian bisa negatif). */
function roundSigned(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(-1_000_000, Math.min(1_000_000, value)) * 100) / 100;
}

/** Menjumlahkan baris item yang sama (dipakai untuk dispatch bertahap). */
export function groupLines(lines: OpsLine[]): Map<string, OpsLine & { key: string }> {
  const map = new Map<string, OpsLine & { key: string }>();
  for (const line of lines) {
    const key = lineKey(line);
    const existing = map.get(key);
    if (existing) {
      existing.quantity = roundQty(existing.quantity + line.quantity);
      if (line.weightKg !== undefined && line.weightKg !== null) {
        existing.weightKg = roundQty((existing.weightKg ?? 0) + Math.max(0, line.weightKg));
      }
      continue;
    }
    map.set(key, {
      key,
      categoryId: line.categoryId ?? null,
      itemName: line.itemName.trim(),
      unit: line.unit,
      quantity: roundQty(line.quantity),
      weightKg: line.weightKg === undefined || line.weightKg === null ? null : roundQty(Math.max(0, line.weightKg)),
    });
  }
  return map;
}

/**
 * Berat sisa baris = berat intake × (sisa kuantitas ÷ kuantitas intake), supaya
 * batch yang dikirim bertahap tetap membawa berat yang proporsional.
 */
export function prorateWeight(
  weightKg: number | null | undefined,
  outstandingQty: number,
  intakeQty: number,
): number | null {
  if (weightKg === undefined || weightKg === null || weightKg <= 0) return null;
  if (intakeQty <= 0) return null;
  const ratio = Math.max(0, Math.min(1, outstandingQty / intakeQty));
  return roundQty(weightKg * ratio);
}

/**
 * Sisa tiap baris item pada satu batch:
 * `outstanding = intake + penyesuaian − sudah dikirim`, tidak pernah negatif.
 */
export function computeOutstandingLines(params: {
  intake: OpsLine[];
  dispatched?: OpsLine[];
  adjustments?: { categoryId?: string | null; itemName: string; quantity: number }[];
}): OutstandingLine[] {
  const intakeMap = groupLines(params.intake);
  const dispatchMap = groupLines(params.dispatched ?? []);

  const adjustments = new Map<string, number>();
  for (const adjustment of params.adjustments ?? []) {
    const key = adjustmentKey(adjustment);
    adjustments.set(key, roundSigned((adjustments.get(key) ?? 0) + adjustment.quantity));
  }

  const rows: OutstandingLine[] = [...intakeMap.values()].map((line) => ({
    ...line,
    weightKg: line.weightKg ?? null,
    intakeQty: line.quantity,
    dispatchedQty: dispatchMap.get(line.key)?.quantity ?? 0,
    adjustedQty: 0,
    outstandingQty: 0,
  }));

  for (const [key, quantity] of adjustments) {
    // Bila satu nama item punya beberapa satuan, penyesuaian dibebankan ke baris
    // dengan kuantitas terbesar agar tidak menghasilkan sisa negatif.
    const matches = rows.filter((row) => adjustmentKey(row) === key).sort((a, b) => b.intakeQty - a.intakeQty);
    if (matches.length === 0) continue; // penyesuaian tanpa baris intake diabaikan
    matches[0].adjustedQty = roundSigned(matches[0].adjustedQty + quantity);
  }

  for (const row of rows) {
    row.outstandingQty = roundQty(Math.max(0, row.intakeQty + row.adjustedQty - row.dispatchedQty));
    row.weightKg = prorateWeight(row.weightKg, row.outstandingQty, row.intakeQty);
  }

  return rows;
}

export function findOutstandingLine(
  rows: OutstandingLine[],
  item: { categoryId?: string | null; itemName: string; unit?: string | null },
): OutstandingLine | null {
  const key = lineKey(item);
  return rows.find((row) => row.key === key) ?? null;
}

export function totalQuantity(lines: { quantity: number }[]): number {
  return roundQty(lines.reduce((sum, line) => sum + line.quantity, 0));
}

/**
 * Status batch diturunkan dari progres pengiriman, bukan diisi manual:
 * dikirim penuh → DISPATCHED, dikirim sebagian → PARTIALLY_DISPATCHED,
 * belum dikirim mengikuti status sebelumnya (RECEIVED/PROCESSING).
 */
export function intakeStatusFor(params: {
  current: string;
  intakeQty: number;
  dispatchedQty: number;
}): IntakeStatus {
  const target = roundQty(Math.max(0, params.intakeQty));
  const dispatched = roundQty(Math.max(0, params.dispatchedQty));
  if (dispatched <= 0) return params.current === "PROCESSING" ? "PROCESSING" : "RECEIVED";
  if (target <= 0 || dispatched >= target) return "DISPATCHED";
  return "PARTIALLY_DISPATCHED";
}

export function isIntakeStatus(value: string | null | undefined): value is IntakeStatus {
  return Boolean(value) && INTAKE_STATUSES.includes(value as IntakeStatus);
}
// ---------------------------------------------------------------- baris batch

const batchLinesInclude = {
  items: { select: { categoryId: true, itemName: true, unit: true, quantity: true, weightKg: true } },
  dispatches: { select: { items: { select: { categoryId: true, itemName: true, unit: true, quantity: true } } } },
  adjustments: { select: { categoryId: true, itemName: true, quantity: true } },
} satisfies Prisma.IntakeBatchInclude;

type BatchWithLines = Prisma.IntakeBatchGetPayload<{ include: typeof batchLinesInclude }>;

/** Menghitung sisa item satu batch dari item, pengiriman dan penyesuaiannya. */
export function outstandingLinesOf(batch: BatchWithLines): OutstandingLine[] {
  return computeOutstandingLines({
    intake: batch.items.map((item) => ({
      categoryId: item.categoryId,
      itemName: item.itemName,
      unit: item.unit,
      quantity: item.quantity,
      weightKg: item.weightKg,
    })),
    dispatched: batch.dispatches.flatMap((dispatch) =>
      dispatch.items.map((item) => ({
        categoryId: item.categoryId,
        itemName: item.itemName,
        unit: item.unit,
        quantity: item.quantity,
      })),
    ),
    adjustments: batch.adjustments.map((adjustment) => ({
      categoryId: adjustment.categoryId,
      itemName: adjustment.itemName,
      quantity: adjustment.quantity,
    })),
  });
}

function statusFromLines(current: string, lines: OutstandingLine[]): IntakeStatus {
  const target = lines.reduce((sum, line) => sum + Math.max(0, line.intakeQty + line.adjustedQty), 0);
  const dispatched = lines.reduce((sum, line) => sum + line.dispatchedQty, 0);
  return intakeStatusFor({ current, intakeQty: target, dispatchedQty: dispatched });
}

/** Menyimpan kembali status batch setelah ada pengiriman/penyesuaian baru. */
async function syncIntakeStatus(tx: Tx, batchId: string): Promise<IntakeStatus> {
  const batch = await tx.intakeBatch.findUnique({ where: { id: batchId }, include: batchLinesInclude });
  if (!batch) return "RECEIVED";
  const status = statusFromLines(batch.status, outstandingLinesOf(batch));
  if (status !== batch.status) {
    await tx.intakeBatch.update({ where: { id: batchId }, data: { status } });
  }
  return status;
}

async function loadBatchLines(client: Tx | typeof prisma, batchId: string): Promise<BatchWithLines | null> {
  return client.intakeBatch.findUnique({ where: { id: batchId }, include: batchLinesInclude });
}
// ---------------------------------------------------------------- queries

export type IntakeFilters = {
  q?: string | null;
  partnerId?: string | null;
  status?: string | null;
  month?: string | null;
  page?: number;
  pageSize?: number;
};

export type IntakeRow = {
  id: string;
  receiptNo: string;
  partnerId: string;
  partnerName: string;
  partnerCode: string;
  receivedAt: Date;
  referenceNo: string | null;
  notes: string | null;
  status: string;
  itemCount: number;
  intakeQty: number;
  dispatchedQty: number;
  outstandingQty: number;
  orderCount: number;
  receivedByName: string;
};

export type IntakeListResult = {
  rows: IntakeRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export function intakeWhere(
  filters: Pick<IntakeFilters, "q" | "partnerId" | "status" | "month">,
): Prisma.IntakeBatchWhereInput {
  const where: Prisma.IntakeBatchWhereInput = {};
  if (filters.partnerId) where.partnerId = filters.partnerId;
  if (isIntakeStatus(filters.status)) where.status = filters.status;
  if (filters.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    const range = wibMonthRange(filters.month);
    where.receivedAt = { gte: range.start, lt: range.end };
  }
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { receiptNo: { contains: term, mode: "insensitive" } },
      { referenceNo: { contains: term, mode: "insensitive" } },
      { partner: { name: { contains: term, mode: "insensitive" } } },
      { items: { some: { itemName: { contains: term, mode: "insensitive" } } } },
    ];
  }
  return where;
}

export async function listIntakeBatches(filters: IntakeFilters = {}): Promise<IntakeListResult> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);
  const where = intakeWhere(filters);

  const [batches, total] = await Promise.all([
    prisma.intakeBatch.findMany({
      where,
      orderBy: { receivedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        ...batchLinesInclude,
        partner: { select: { id: true, name: true, code: true } },
        receivedBy: { select: { name: true } },
        _count: { select: { orders: true } },
      },
    }),
    prisma.intakeBatch.count({ where }),
  ]);

  return {
    rows: batches.map((batch) => {
      const lines = outstandingLinesOf(batch);
      return {
        id: batch.id,
        receiptNo: batch.receiptNo,
        partnerId: batch.partnerId,
        partnerName: batch.partner.name,
        partnerCode: batch.partner.code,
        receivedAt: batch.receivedAt,
        referenceNo: batch.referenceNo,
        notes: batch.notes,
        status: batch.status,
        itemCount: batch.items.length,
        intakeQty: totalQuantity(batch.items),
        dispatchedQty: totalQuantity(lines.map((line) => ({ quantity: line.dispatchedQty }))),
        outstandingQty: totalQuantity(lines.map((line) => ({ quantity: line.outstandingQty }))),
        orderCount: batch._count.orders,
        receivedByName: batch.receivedBy.name,
      };
    }),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}
export type IntakeBatchDetail = {
  batch: Omit<BatchWithLines, "items"> & {
    items: {
      id: string;
      categoryId: string | null;
      itemName: string;
      quantity: number;
      unit: string;
      weightKg: number | null;
      orderId: string | null;
      legacyReserved: boolean;
      condition: string | null;
      note: string | null;
    }[];
    partner: {
      id: string;
      name: string;
      code: string;
      phone: string | null;
      picName: string | null;
      paymentTermDays: number;
    };
    receivedBy: { id: string; name: string };
  };
  lines: OutstandingLine[];
  dispatches: {
    id: string;
    dispatchNo: string;
    dispatchedAt: Date;
    receivedByName: string | null;
    notes: string | null;
    handedOverBy: { id: string; name: string };
    items: { id: string; itemName: string; unit: string; quantity: number; note: string | null }[];
  }[];
  adjustments: {
    id: string;
    itemName: string;
    quantity: number;
    reason: string;
    createdAt: Date;
    createdBy: { id: string; name: string };
  }[];
  orders: {
    id: string;
    orderNo: string;
    status: string;
    total: number;
    dueAmount: number;
    receivedAt: Date;
  }[];
};

export async function getIntakeBatch(id: string): Promise<IntakeBatchDetail | null> {
  const batch = await prisma.intakeBatch.findUnique({
    where: { id },
    include: {
      ...batchLinesInclude,
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          categoryId: true,
          itemName: true,
          quantity: true,
          unit: true,
          weightKg: true,
          orderId: true,
          legacyReserved: true,
          condition: true,
          note: true,
        },
      },
      partner: {
        select: { id: true, name: true, code: true, phone: true, picName: true, paymentTermDays: true },
      },
      receivedBy: { select: { id: true, name: true } },
      dispatches: {
        orderBy: { dispatchedAt: "desc" },
        include: {
          handedOverBy: { select: { id: true, name: true } },
          items: { select: { id: true, itemName: true, unit: true, quantity: true, note: true } },
        },
      },
      adjustments: {
        orderBy: { createdAt: "desc" },
        include: { createdBy: { select: { id: true, name: true } } },
      },
      orders: {
        orderBy: { receivedAt: "desc" },
        select: { id: true, orderNo: true, status: true, total: true, dueAmount: true, receivedAt: true },
      },
    },
  });

  if (!batch) return null;

  return {
    batch,
    lines: outstandingLinesOf(batch),
    dispatches: batch.dispatches,
    adjustments: batch.adjustments,
    orders: batch.orders,
  };
}

export type DispatchFilters = {
  q?: string | null;
  partnerId?: string | null;
  month?: string | null;
  page?: number;
  pageSize?: number;
};

export type DispatchRow = {
  id: string;
  dispatchNo: string;
  partnerId: string;
  partnerName: string;
  intakeBatchId: string | null;
  receiptNo: string | null;
  dispatchedAt: Date;
  receivedByName: string | null;
  notes: string | null;
  handedOverByName: string;
  itemCount: number;
  totalQty: number;
  items: { itemName: string; unit: string; quantity: number }[];
};

export type DispatchListResult = {
  rows: DispatchRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export async function listDispatchBatches(filters: DispatchFilters = {}): Promise<DispatchListResult> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);

  const where: Prisma.DispatchBatchWhereInput = {};
  if (filters.partnerId) where.partnerId = filters.partnerId;
  if (filters.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    const range = wibMonthRange(filters.month);
    where.dispatchedAt = { gte: range.start, lt: range.end };
  }
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { dispatchNo: { contains: term, mode: "insensitive" } },
      { receivedByName: { contains: term, mode: "insensitive" } },
      { partner: { name: { contains: term, mode: "insensitive" } } },
      { items: { some: { itemName: { contains: term, mode: "insensitive" } } } },
    ];
  }

  const [rows, total] = await Promise.all([
    prisma.dispatchBatch.findMany({
      where,
      orderBy: { dispatchedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        partner: { select: { id: true, name: true } },
        handedOverBy: { select: { name: true } },
        intakeBatch: { select: { receiptNo: true } },
        items: { select: { itemName: true, unit: true, quantity: true } },
      },
    }),
    prisma.dispatchBatch.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      dispatchNo: row.dispatchNo,
      partnerId: row.partnerId,
      partnerName: row.partner.name,
      intakeBatchId: row.intakeBatchId,
      receiptNo: row.intakeBatch?.receiptNo ?? null,
      dispatchedAt: row.dispatchedAt,
      receivedByName: row.receivedByName,
      notes: row.notes,
      handedOverByName: row.handedOverBy.name,
      itemCount: row.items.length,
      totalQty: totalQuantity(row.items),
      items: row.items.map((item) => ({ itemName: item.itemName, unit: item.unit, quantity: item.quantity })),
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}
export type OutstandingBatchRow = {
  batchId: string;
  receiptNo: string;
  partnerId: string;
  partnerName: string;
  receivedAt: Date;
  status: string;
  referenceNo: string | null;
  lines: OutstandingLine[];
  outstandingQty: number;
};

/** Batch yang masih punya sisa item — dipakai tab rekonsiliasi. */
export async function outstandingOverview(
  filters: { partnerId?: string | null; limit?: number } = {},
): Promise<OutstandingBatchRow[]> {
  const limit = Math.min(Math.max(Math.trunc(filters.limit ?? 50), 1), 200);
  const batches = await prisma.intakeBatch.findMany({
    where: {
      ...(filters.partnerId ? { partnerId: filters.partnerId } : {}),
      status: { in: ["RECEIVED", "PROCESSING", "PARTIALLY_DISPATCHED", "DISPATCHED"] },
    },
    orderBy: { receivedAt: "asc" },
    take: limit * 3,
    include: {
      ...batchLinesInclude,
      partner: { select: { name: true } },
    },
  });

  return batches
    .map((batch) => {
      const lines = outstandingLinesOf(batch).filter((line) => line.outstandingQty > 0);
      return {
        batchId: batch.id,
        receiptNo: batch.receiptNo,
        partnerId: batch.partnerId,
        partnerName: batch.partner.name,
        receivedAt: batch.receivedAt,
        status: batch.status,
        referenceNo: batch.referenceNo,
        lines,
        outstandingQty: totalQuantity(lines.map((line) => ({ quantity: line.outstandingQty }))),
      };
    })
    .filter((row) => row.lines.length > 0)
    .slice(0, limit);
}

export type AdjustmentFilters = {
  partnerId?: string | null;
  page?: number;
  pageSize?: number;
};

export type AdjustmentRow = {
  id: string;
  partnerId: string;
  partnerName: string;
  intakeBatchId: string | null;
  receiptNo: string | null;
  categoryId: string | null;
  itemName: string;
  quantity: number;
  reason: string;
  createdAt: Date;
  createdByName: string;
};

export type AdjustmentListResult = {
  rows: AdjustmentRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export async function listAdjustments(filters: AdjustmentFilters = {}): Promise<AdjustmentListResult> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);
  const where: Prisma.ReconciliationAdjustmentWhereInput = filters.partnerId
    ? { partnerId: filters.partnerId }
    : {};

  const [rows, total] = await Promise.all([
    prisma.reconciliationAdjustment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        partner: { select: { name: true } },
        batch: { select: { receiptNo: true } },
        createdBy: { select: { name: true } },
      },
    }),
    prisma.reconciliationAdjustment.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      partnerId: row.partnerId,
      partnerName: row.partner.name,
      intakeBatchId: row.intakeBatchId,
      receiptNo: row.batch?.receiptNo ?? null,
      categoryId: row.categoryId,
      itemName: row.itemName,
      quantity: row.quantity,
      reason: row.reason,
      createdAt: row.createdAt,
      createdByName: row.createdBy.name,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export type OpsSummary = {
  intakeToday: number;
  intakeMonth: number;
  dispatchesToday: number;
  adjustmentsMonth: number;
  openBatches: number;
};

export async function opsSummary(): Promise<OpsSummary> {
  const today = wibDayRange(wibDateKey());
  const month = wibMonthRange(wibMonthKey());

  const [intakeToday, intakeMonth, dispatchesToday, adjustmentsMonth, openBatches] = await Promise.all([
    prisma.intakeBatch.count({ where: { receivedAt: { gte: today.start, lt: today.end } } }),
    prisma.intakeBatch.count({ where: { receivedAt: { gte: month.start, lt: month.end } } }),
    prisma.dispatchBatch.count({ where: { dispatchedAt: { gte: today.start, lt: today.end } } }),
    prisma.reconciliationAdjustment.count({ where: { createdAt: { gte: month.start, lt: month.end } } }),
    prisma.intakeBatch.count({
      where: { status: { in: ["RECEIVED", "PROCESSING", "PARTIALLY_DISPATCHED"] } },
    }),
  ]);

  return { intakeToday, intakeMonth, dispatchesToday, adjustmentsMonth, openBatches };
}
// ---------------------------------------------------------------- mutations

async function requireActivePartner(partnerId: string): Promise<{ id: string; name: string }> {
  const partner = await prisma.partner.findUnique({
    where: { id: partnerId },
    select: { id: true, name: true, status: true },
  });
  if (!partner) throw new ApiError(404, "Partner tidak ditemukan.");
  if (partner.status !== "ACTIVE") {
    throw new ApiError(409, `Partner ${partner.name} sedang nonaktif sehingga tidak bisa dipakai untuk operasional.`);
  }
  return { id: partner.id, name: partner.name };
}

type NormalisedItem = {
  categoryId: string | null;
  itemName: string;
  quantity: number;
  unit: string;
  weightKg: number | null;
  condition: string | null;
  note: string | null;
};

/** Satuan diseragamkan (huruf besar) agar baris intake & dispatch bisa dicocokkan. */
function normaliseItem(item: IntakeItemInput | DispatchItemInput): NormalisedItem {
  const candidate = item as Partial<IntakeItemInput>;
  return {
    categoryId: item.categoryId ?? null,
    itemName: item.itemName.trim(),
    quantity: roundQty(item.quantity),
    unit: (item.unit ?? "PCS").trim().toUpperCase() || "PCS",
    weightKg: candidate.weightKg ?? null,
    condition: candidate.condition ?? null,
    note: item.note ?? null,
  };
}

function assertPositiveQuantities(items: NormalisedItem[]): void {
  const invalid = items.find((item) => item.quantity <= 0);
  if (invalid) {
    throw new ApiError(422, `Jumlah item "${invalid.itemName}" harus lebih dari 0.`);
  }
}

async function assertCategories(items: NormalisedItem[]): Promise<void> {
  const ids = [...new Set(items.map((item) => item.categoryId).filter(Boolean))] as string[];
  if (ids.length === 0) return;
  const found = await prisma.itemCategory.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw new ApiError(422, "Kategori item tidak ditemukan.");
}

/** Mencatat laundry yang masuk dari partner (batch intake baru). */
export async function createIntake(
  input: IntakeInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string; receiptNo: string }> {
  const partner = await requireActivePartner(input.partnerId);
  const items = input.items.map(normaliseItem);
  assertPositiveQuantities(items);
  await assertCategories(items);
  const names = await prisma.partnerItemType.findMany({ where: { partnerId: partner.id, active: true }, select: { name: true } });
  const allowedNames = new Set(names.map((row) => row.name));
  if (items.some((item) => !allowedNames.has(item.itemName))) throw new ApiError(422, "Pilih jenis barang aktif yang terdaftar pada partner ini.");

  const settings = await getSettings();
  const prefixes: DocPrefixes = docPrefixes(settings);
  const receivedAt = input.receivedAt ?? new Date();

  const batch = await prisma.$transaction(
    async (tx) => {
      const receiptNo = await nextDocNumber(tx, "intake", { prefixes, date: receivedAt });
      return tx.intakeBatch.create({
        data: {
          receiptNo,
          partnerId: partner.id,
          receivedAt,
          referenceNo: input.referenceNo ?? null,
          notes: input.notes ?? null,
          status: "RECEIVED",
          receivedById: actor.id,
          items: {
            create: items.map((item) => ({
              categoryId: item.categoryId,
              itemName: item.itemName,
              quantity: item.quantity,
              unit: item.unit,
              weightKg: item.weightKg,
              condition: item.condition,
              note: item.note,
            })),
          },
        },
      });
    },
    { timeout: 20_000 },
  );

  await writeAudit({
    user: actor,
    action: "intake.create",
    entity: "IntakeBatch",
    entityId: batch.id,
    after: {
      receiptNo: batch.receiptNo,
      partner: partner.name,
      itemCount: items.length,
      totalQty: totalQuantity(items),
    },
    ip: meta.ip,
  });

  return { id: batch.id, receiptNo: batch.receiptNo };
}

/** Tandai batch sedang dikerjakan (RECEIVED → PROCESSING). */
export async function markIntakeProcessing(
  id: string,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string; status: string }> {
  const batch = await prisma.intakeBatch.findUnique({
    where: { id },
    select: { id: true, receiptNo: true, status: true },
  });
  if (!batch) throw new ApiError(404, "Batch intake tidak ditemukan.");
  if (batch.status !== "RECEIVED") {
    throw new ApiError(409, "Hanya batch yang masih berstatus diterima yang dapat mulai diproses.");
  }

  await prisma.intakeBatch.update({ where: { id }, data: { status: "PROCESSING" } });
  await writeAudit({
    user: actor,
    action: "intake.processing",
    entity: "IntakeBatch",
    entityId: id,
    before: { status: batch.status },
    after: { status: "PROCESSING" },
    ip: meta.ip,
  });

  return { id, status: "PROCESSING" };
}
/**
 * Mengirim laundry kembali ke partner. Bila terhubung ke batch intake, jumlah
 * tiap item divalidasi tidak melebihi sisa batch tersebut dan status batch
 * otomatis diperbarui (dikirim sebagian / selesai dikirim).
 */
export async function createDispatch(
  input: DispatchInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string; dispatchNo: string }> {
  const partner = await requireActivePartner(input.partnerId);
  const items = input.items.map(normaliseItem);
  assertPositiveQuantities(items);
  await assertCategories(items);

  const settings = await getSettings();
  const prefixes: DocPrefixes = docPrefixes(settings);
  const dispatchedAt = input.dispatchedAt ?? new Date();

  const dispatch = await prisma.$transaction(
    async (tx) => {
      let intakeBatchId: string | null = null;

      if (input.intakeBatchId) {
        await tx.$queryRaw`SELECT id FROM "IntakeBatch" WHERE id = ${input.intakeBatchId} FOR UPDATE`;
        const batch = await loadBatchLines(tx, input.intakeBatchId);
        if (!batch) throw new ApiError(404, "Batch intake tidak ditemukan.");
        if (batch.partnerId !== partner.id) {
          throw new ApiError(400, "Batch intake tersebut milik partner lain.");
        }

        const lines = outstandingLinesOf(batch);
        if (lines.length === 0) {
          throw new ApiError(409, `Batch ${batch.receiptNo} tidak memiliki item intake.`);
        }

        for (const item of groupLines(items).values()) {
          const line = findOutstandingLine(lines, item);
          if (!line) {
            throw new ApiError(422, `Item "${item.itemName}" tidak ada pada batch ${batch.receiptNo}.`);
          }
          if (item.quantity > line.outstandingQty) {
            throw new ApiError(
              409,
              `Jumlah "${item.itemName}" (${formatQty(item.quantity)} ${item.unit}) melebihi sisa intake ` +
                `${formatQty(line.outstandingQty)} ${line.unit}.`,
            );
          }
        }

        intakeBatchId = batch.id;
      }

      const dispatchNo = await nextDocNumber(tx, "dispatch", { prefixes, date: dispatchedAt });
      const created = await tx.dispatchBatch.create({
        data: {
          dispatchNo,
          partnerId: partner.id,
          intakeBatchId,
          dispatchedAt,
          handedOverById: actor.id,
          receivedByName: input.receivedByName ?? null,
          notes: input.notes ?? null,
          items: {
            create: items.map((item) => ({
              categoryId: item.categoryId,
              itemName: item.itemName,
              quantity: item.quantity,
              unit: item.unit,
              note: item.note,
            })),
          },
        },
      });

      if (intakeBatchId) await syncIntakeStatus(tx, intakeBatchId);
      return created;
    },
    { timeout: 20_000 },
  );

  await writeAudit({
    user: actor,
    action: "dispatch.create",
    entity: "DispatchBatch",
    entityId: dispatch.id,
    after: {
      dispatchNo: dispatch.dispatchNo,
      partner: partner.name,
      intakeBatchId: dispatch.intakeBatchId,
      itemCount: items.length,
      totalQty: totalQuantity(items),
    },
    ip: meta.ip,
  });

  return { id: dispatch.id, dispatchNo: dispatch.dispatchNo };
}

/**
 * Rekonsiliasi: mencatat selisih (hilang/rusak/temuan) sebagai angka bertanda.
 * Angka negatif mengurangi sisa item, angka positif menambahnya.
 */
export async function createAdjustment(
  input: AdjustmentInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string; outstandingQty: number | null }> {
  const partner = await requireActivePartner(input.partnerId);

  if (!input.intakeBatchId && input.quantity < 0) {
    throw new ApiError(422, "Penyesuaian negatif harus dikaitkan dengan batch intake.");
  }

  let outstandingAfter: number | null = null;
  let batchReceiptNo: string | null = null;
  const adjustment = await prisma.$transaction(
    async (tx) => {
      if (input.intakeBatchId) await tx.$queryRaw`SELECT id FROM "IntakeBatch" WHERE id = ${input.intakeBatchId} FOR UPDATE`;
      const batch = input.intakeBatchId ? await loadBatchLines(tx, input.intakeBatchId) : null;
      if (input.intakeBatchId && !batch) throw new ApiError(404, "Batch intake tidak ditemukan.");
      if (batch && batch.partnerId !== partner.id) {
        throw new ApiError(400, "Batch intake tersebut milik partner lain.");
      }

      if (batch) {
        const lines = outstandingLinesOf(batch);
        const matches = lines
          .filter((line) => adjustmentKey(line) === adjustmentKey({ categoryId: input.categoryId, itemName: input.itemName }))
          .sort((a, b) => b.outstandingQty - a.outstandingQty);
        const line = matches[0];
        if (!line) {
          throw new ApiError(422, `Item "${input.itemName}" tidak ada pada batch ${batch.receiptNo}.`);
        }
        if (line.outstandingQty + input.quantity < 0) {
          throw new ApiError(
            409,
            `Penyesuaian melebihi sisa "${line.itemName}" (${formatQty(line.outstandingQty)} ${line.unit}).`,
          );
        }
        outstandingAfter = roundSigned(line.outstandingQty + input.quantity);
      }

      batchReceiptNo = batch?.receiptNo ?? null;
      const created = await tx.reconciliationAdjustment.create({
        data: {
          partnerId: partner.id,
          intakeBatchId: batch?.id ?? null,
          categoryId: input.categoryId ?? null,
          itemName: input.itemName.trim(),
          quantity: roundSigned(input.quantity),
          reason: input.reason,
          createdById: actor.id,
        },
      });
      if (batch) await syncIntakeStatus(tx, batch.id);
      return created;
    },
    { timeout: 20_000 },
  );

  await writeAudit({
    user: actor,
    action: "reconcile.adjust",
    entity: "ReconciliationAdjustment",
    entityId: adjustment.id,
    after: {
      partner: partner.name,
      receiptNo: batchReceiptNo,
      itemName: adjustment.itemName,
      quantity: adjustment.quantity,
      reason: adjustment.reason,
    },
    ip: meta.ip,
  });

  return { id: adjustment.id, outstandingQty: outstandingAfter };
}