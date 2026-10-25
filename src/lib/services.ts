/**
 * Katalog layanan (Service) & treatment (Treatment).
 *
 * Aturan bisnis:
 * - Setiap layanan punya kode unik (mis. CUCI-KG). Bila kode tidak diisi, kode
 *   dibuat otomatis dari nama layanan lalu diberi akhiran angka bila bentrok.
 * - Layanan/treatment yang sudah dipakai pada pesanan tidak boleh dihapus agar
 *   riwayat transaksi tetap utuh; nonaktifkan saja.
 * - Harga selalu integer rupiah.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import type { SessionUser } from "./auth";
import type { serviceSchema, treatmentSchema } from "./validation";
import type { z } from "zod";

type Tx = Prisma.TransactionClient;

export type ServiceInput = z.infer<typeof serviceSchema>;
export type ServiceUpdateInput = Partial<ServiceInput>;
export type TreatmentInput = z.infer<typeof treatmentSchema>;
export type TreatmentUpdateInput = Partial<TreatmentInput>;

export type ServiceRow = {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  estimatedHours: number;
  active: boolean;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  orderItemCount: number;
  partnerPriceCount: number;
};

export type ServiceListResult = {
  rows: ServiceRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type ServiceSummary = {
  total: number;
  active: number;
  inactive: number;
  categories: number;
  averagePrice: number;
};

export type ServiceFilters = {
  q?: string | null;
  category?: string | null;
  status?: string | null;
  page?: number;
  pageSize?: number;
};

export function serviceWhere(
  filters: Pick<ServiceFilters, "q" | "category" | "status">,
): Prisma.ServiceWhereInput {
  const where: Prisma.ServiceWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { name: { contains: term } },
      { code: { contains: term } },
      { description: { contains: term } },
    ];
  }
  const category = filters.category?.trim();
  if (category) where.category = category;
  if (filters.status === "active") where.active = true;
  if (filters.status === "inactive") where.active = false;
  return where;
}

const SERVICE_SELECT = {
  id: true,
  code: true,
  name: true,
  category: true,
  unit: true,
  price: true,
  estimatedHours: true,
  active: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { orderItems: true, partnerPrices: true } },
} satisfies Prisma.ServiceSelect;

type ServiceRecord = Prisma.ServiceGetPayload<{ select: typeof SERVICE_SELECT }>;

function toServiceRow(record: ServiceRecord): ServiceRow {
  const { _count, ...rest } = record;
  return { ...rest, orderItemCount: _count.orderItems, partnerPriceCount: _count.partnerPrices };
}

// ---------------------------------------------------------------- queries

export async function listServices(filters: ServiceFilters = {}): Promise<ServiceListResult> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);
  const where = serviceWhere(filters);

  const [records, total] = await Promise.all([
    prisma.service.findMany({
      where,
      select: SERVICE_SELECT,
      orderBy: [{ active: "desc" }, { category: "asc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.service.count({ where }),
  ]);

  return {
    rows: records.map(toServiceRow),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getService(id: string): Promise<ServiceRow | null> {
  const record = await prisma.service.findUnique({ where: { id }, select: SERVICE_SELECT });
  return record ? toServiceRow(record) : null;
}

export async function serviceSummary(): Promise<ServiceSummary> {
  const [total, active, categories, aggregate] = await Promise.all([
    prisma.service.count(),
    prisma.service.count({ where: { active: true } }),
    prisma.service.groupBy({ by: ["category"] }),
    prisma.service.aggregate({ _avg: { price: true } }),
  ]);

  return {
    total,
    active,
    inactive: total - active,
    categories: categories.length,
    averagePrice: Math.round(aggregate._avg.price ?? 0),
  };
}

export async function serviceCategoriesInUse(): Promise<string[]> {
  const rows = await prisma.service.groupBy({ by: ["category"], orderBy: { category: "asc" } });
  return rows.map((row) => row.category);
}

/** Daftar ringkas untuk form pesanan (hanya layanan aktif). */
export async function serviceOptions(category?: string | null) {
  return prisma.service.findMany({
    where: { active: true, ...(category ? { category } : {}) },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      category: true,
      unit: true,
      price: true,
      estimatedHours: true,
    },
  });
}

export type PublicServiceHighlight = {
  id: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  estimatedHours: number;
  description: string | null;
};

/**
 * Ringkasan katalog untuk halaman publik (landing page).
 * Hanya layanan aktif dan hanya kolom katalog — tidak pernah menyentuh pesanan,
 * pelanggan, pembayaran, partner, atau invoice. Tidak menulis apa pun.
 */
export async function publicServiceHighlights(limit = 6): Promise<PublicServiceHighlight[]> {
  return prisma.service.findMany({
    where: { active: true },
    orderBy: [{ category: "asc" }, { price: "asc" }],
    take: Math.min(Math.max(Math.trunc(Number.isFinite(limit) ? limit : 6), 1), 24),
    select: {
      id: true,
      name: true,
      category: true,
      unit: true,
      price: true,
      estimatedHours: true,
      description: true,
    },
  });
}

// ---------------------------------------------------------------- mutations

function slugCode(name: string): string {
  const base = name
    .toUpperCase()
    .normalize("NFKD")
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return base || "LAYANAN";
}

async function uniqueServiceCode(tx: Tx, base: string): Promise<string> {
  let candidate = base;
  let suffix = 2;
  while (await tx.service.findUnique({ where: { code: candidate }, select: { id: true } })) {
    candidate = `${base.slice(0, 20)}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export async function createService(
  input: ServiceInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const created = await prisma.$transaction(async (tx) => {
    if (input.code) {
      const exists = await tx.service.findUnique({ where: { code: input.code }, select: { id: true } });
      if (exists) throw new ApiError(409, `Kode layanan ${input.code} sudah dipakai.`);
    }
    const code = input.code ?? (await uniqueServiceCode(tx, slugCode(input.name)));

    return tx.service.create({
      data: {
        code,
        name: input.name,
        category: input.category,
        unit: input.unit,
        price: input.price,
        estimatedHours: input.estimatedHours,
        description: input.description ?? null,
        active: input.active ?? true,
      },
    });
  });

  await writeAudit({
    user,
    action: "service.create",
    entity: "Service",
    entityId: created.id,
    after: { code: created.code, name: created.name, price: created.price, unit: created.unit },
    ip: meta.ip ?? null,
  });

  return created;
}

export async function updateService(
  id: string,
  input: ServiceUpdateInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const before = await prisma.service.findUnique({ where: { id } });
  if (!before) throw new ApiError(404, "Layanan tidak ditemukan.");

  if (input.code && input.code !== before.code) {
    const clash = await prisma.service.findUnique({ where: { code: input.code }, select: { id: true } });
    if (clash && clash.id !== id) throw new ApiError(409, `Kode layanan ${input.code} sudah dipakai.`);
  }

  const updated = await prisma.service.update({
    where: { id },
    data: {
      code: input.code ?? undefined,
      name: input.name,
      category: input.category,
      unit: input.unit,
      price: input.price,
      estimatedHours: input.estimatedHours,
      description: input.description,
      active: input.active,
    },
  });

  await writeAudit({
    user,
    action: "service.update",
    entity: "Service",
    entityId: id,
    before: { code: before.code, name: before.name, price: before.price, active: before.active },
    after: { code: updated.code, name: updated.name, price: updated.price, active: updated.active },
    ip: meta.ip ?? null,
  });

  return updated;
}

export async function setServiceActive(
  id: string,
  active: boolean,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const before = await prisma.service.findUnique({ where: { id } });
  if (!before) throw new ApiError(404, "Layanan tidak ditemukan.");
  if (before.active === active) return before;

  const updated = await prisma.service.update({ where: { id }, data: { active } });
  await writeAudit({
    user,
    action: active ? "service.activate" : "service.deactivate",
    entity: "Service",
    entityId: id,
    before: { active: before.active },
    after: { active: updated.active, name: updated.name, code: updated.code },
    ip: meta.ip ?? null,
  });
  return updated;
}

export async function deleteService(
  id: string,
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ deleted: true }> {
  const service = await prisma.service.findUnique({
    where: { id },
    include: { _count: { select: { orderItems: true } } },
  });
  if (!service) throw new ApiError(404, "Layanan tidak ditemukan.");
  if (service._count.orderItems > 0) {
    throw new ApiError(
      409,
      `Layanan ${service.name} sudah dipakai pada ${service._count.orderItems} item pesanan. Nonaktifkan saja agar riwayat tetap tersimpan.`,
    );
  }

  await prisma.service.delete({ where: { id } });
  await writeAudit({
    user,
    action: "service.delete",
    entity: "Service",
    entityId: id,
    before: { code: service.code, name: service.name, price: service.price },
    ip: meta.ip ?? null,
  });

  return { deleted: true };
}

// ---------------------------------------------------------------- treatments

export type TreatmentRow = {
  id: string;
  name: string;
  price: number;
  description: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  usageCount: number;
};

export type TreatmentListResult = {
  rows: TreatmentRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type TreatmentFilters = {
  q?: string | null;
  status?: string | null;
  page?: number;
  pageSize?: number;
};

export function treatmentWhere(
  filters: Pick<TreatmentFilters, "q" | "status">,
): Prisma.TreatmentWhereInput {
  const where: Prisma.TreatmentWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [{ name: { contains: term } }, { description: { contains: term } }];
  }
  if (filters.status === "active") where.active = true;
  if (filters.status === "inactive") where.active = false;
  return where;
}

export async function listTreatments(filters: TreatmentFilters = {}): Promise<TreatmentListResult> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);
  const where = treatmentWhere(filters);

  const [records, total] = await Promise.all([
    prisma.treatment.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { _count: { select: { orderItemTreatments: true } } },
    }),
    prisma.treatment.count({ where }),
  ]);

  return {
    rows: records.map(({ _count, ...row }) => ({ ...row, usageCount: _count.orderItemTreatments })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** Daftar ringkas treatment aktif untuk form pesanan. */
export async function treatmentOptions() {
  return prisma.treatment.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, price: true },
  });
}

export async function createTreatment(
  input: TreatmentInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const created = await prisma.treatment.create({
    data: {
      name: input.name,
      price: input.price,
      description: input.description ?? null,
      active: input.active ?? true,
    },
  });

  await writeAudit({
    user,
    action: "treatment.create",
    entity: "Treatment",
    entityId: created.id,
    after: { name: created.name, price: created.price },
    ip: meta.ip ?? null,
  });

  return created;
}

export async function updateTreatment(
  id: string,
  input: TreatmentUpdateInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const before = await prisma.treatment.findUnique({ where: { id } });
  if (!before) throw new ApiError(404, "Treatment tidak ditemukan.");

  const updated = await prisma.treatment.update({
    where: { id },
    data: {
      name: input.name,
      price: input.price,
      description: input.description,
      active: input.active,
    },
  });

  await writeAudit({
    user,
    action: "treatment.update",
    entity: "Treatment",
    entityId: id,
    before: { name: before.name, price: before.price, active: before.active },
    after: { name: updated.name, price: updated.price, active: updated.active },
    ip: meta.ip ?? null,
  });

  return updated;
}

export async function setTreatmentActive(
  id: string,
  active: boolean,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const before = await prisma.treatment.findUnique({ where: { id } });
  if (!before) throw new ApiError(404, "Treatment tidak ditemukan.");
  if (before.active === active) return before;

  const updated = await prisma.treatment.update({ where: { id }, data: { active } });
  await writeAudit({
    user,
    action: active ? "treatment.activate" : "treatment.deactivate",
    entity: "Treatment",
    entityId: id,
    before: { active: before.active },
    after: { active: updated.active, name: updated.name },
    ip: meta.ip ?? null,
  });
  return updated;
}

export async function deleteTreatment(
  id: string,
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ deleted: true }> {
  const treatment = await prisma.treatment.findUnique({
    where: { id },
    include: { _count: { select: { orderItemTreatments: true } } },
  });
  if (!treatment) throw new ApiError(404, "Treatment tidak ditemukan.");
  if (treatment._count.orderItemTreatments > 0) {
    throw new ApiError(
      409,
      `Treatment ${treatment.name} sudah dipakai pada ${treatment._count.orderItemTreatments} item pesanan. Nonaktifkan saja.`,
    );
  }

  await prisma.treatment.delete({ where: { id } });
  await writeAudit({
    user,
    action: "treatment.delete",
    entity: "Treatment",
    entityId: id,
    before: { name: treatment.name, price: treatment.price },
    ip: meta.ip ?? null,
  });

  return { deleted: true };
}

