/**
 * Partner (klien B2B) service layer.
 * Tahap 4 menambahkan alur intake → dispatch → rekonsiliasi → invoice partner.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { nextCode } from "./numbering";
import type { SessionUser } from "./auth";
import type { partnerSchema } from "./validation";
import type { z } from "zod";

export type PartnerInput = z.infer<typeof partnerSchema>;

export type PartnerOption = { id: string; name: string; code: string; itemTypes: { id: string; name: string }[]; serviceCategories: { id: string; name: string }[] };

/** Pilihan partner aktif untuk form (akun partner, pesanan, intake, dll). */
export async function partnerOptions(): Promise<PartnerOption[]> {
  return prisma.partner.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true, itemTypes: { where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }, serviceCategories: { where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } } },
  });
}

export type PartnerPriceMap = Record<string, Record<string, number>>;

/**
 * Peta harga khusus partner `{ partnerId: { serviceId: harga } }` untuk form pesanan.
 * Harga ini dipakai server saat membuat pesanan partner (lihat resolvePrices).
 */
export async function partnerPriceMap(): Promise<PartnerPriceMap> {
  const rows = await prisma.partnerServicePrice.findMany({
    select: { partnerId: true, serviceId: true, price: true },
  });
  const map: PartnerPriceMap = {};
  for (const row of rows) {
    (map[row.partnerId] ??= {})[row.serviceId] = row.price;
  }
  return map;
}

export type PartnerRow = {
  id: string;
  code: string;
  name: string;
  picName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  category: string | null;
  status: string;
  startDate: Date | null;
  paymentTermDays: number;
  creditLimit: number;
  billingCycle: string;
  notes: string | null;
  orderCount: number;
  activeOrders: number;
  outstanding: number;
  lastOrderAt: Date | null;
};

export type PartnerListResult = {
  rows: PartnerRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type PartnerSummary = {
  total: number;
  active: number;
  inactive: number;
  outstanding: number;
  withDebt: number;
  newThisMonth: number;
};

export type PartnerFilters = {
  q?: string | null;
  status?: string | null;
  page?: number;
  pageSize?: number;
};

export function partnerWhere(filters: Pick<PartnerFilters, "q" | "status">): Prisma.PartnerWhereInput {
  const where: Prisma.PartnerWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { name: { contains: term, mode: "insensitive" } },
      { code: { contains: term, mode: "insensitive" } },
      { picName: { contains: term, mode: "insensitive" } },
      { phone: { contains: term } },
    ];
  }
  if (filters.status === "ACTIVE" || filters.status === "INACTIVE") where.status = filters.status;
  return where;
}

export async function listPartners(filters: PartnerFilters = {}): Promise<PartnerListResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 100);
  const where = partnerWhere(filters);

  const [rows, total] = await Promise.all([
    prisma.partner.findMany({
      where,
      orderBy: [{ status: "asc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        orders: {
          where: { status: { not: "CANCELLED" } },
          select: { status: true, dueAmount: true, receivedAt: true },
        },
      },
    }),
    prisma.partner.count({ where }),
  ]);

  return {
    rows: rows.map((row) => {
      const activeOrders = row.orders.filter((order) => order.status !== "COMPLETED").length;
      const outstanding = row.orders.reduce((sum, order) => sum + order.dueAmount, 0);
      const lastOrderAt = row.orders.reduce<Date | null>(
        (latest, order) => (!latest || order.receivedAt > latest ? order.receivedAt : latest),
        null,
      );
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        picName: row.picName,
        phone: row.phone,
        email: row.email,
        address: row.address,
        category: row.category,
        status: row.status,
        startDate: row.startDate,
        paymentTermDays: row.paymentTermDays,
        creditLimit: row.creditLimit,
        billingCycle: row.billingCycle,
        notes: row.notes,
        orderCount: row.orders.length,
        activeOrders,
        outstanding,
        lastOrderAt,
      };
    }),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function createPartner(
  input: PartnerInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string; code: string }> {
  const partner = await prisma.$transaction(async (tx) => {
    const code = await nextCode(tx, "partner");
    return tx.partner.create({
      data: {
        code,
        name: input.name,
        picName: input.picName,
        phone: input.phone,
        email: input.email,
        address: input.address,
        category: input.category,
        status: input.status,
        startDate: input.startDate ?? null,
        paymentTermDays: input.paymentTermDays,
        creditLimit: input.creditLimit,
        billingCycle: input.billingCycle,
        notes: input.notes,
      },
      select: { id: true, code: true, name: true },
    });
  });

  await writeAudit({
    user: actor,
    action: "PARTNER_CREATE",
    entity: "Partner",
    entityId: partner.id,
    after: { code: partner.code, name: partner.name },
    ip: meta.ip,
  });

  return { id: partner.id, code: partner.code };
}

export async function updatePartner(
  id: string,
  input: Partial<PartnerInput>,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const current = await prisma.partner.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Partner tidak ditemukan.");

  const data: Prisma.PartnerUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.picName !== undefined) data.picName = input.picName;
  if (input.phone !== undefined) data.phone = input.phone;
  if (input.email !== undefined) data.email = input.email;
  if (input.address !== undefined) data.address = input.address;
  if (input.category !== undefined) data.category = input.category;
  if (input.status !== undefined) data.status = input.status;
  if (input.startDate !== undefined) data.startDate = input.startDate;
  if (input.paymentTermDays !== undefined) data.paymentTermDays = input.paymentTermDays;
  if (input.creditLimit !== undefined) data.creditLimit = input.creditLimit;
  if (input.billingCycle !== undefined) data.billingCycle = input.billingCycle;
  if (input.notes !== undefined) data.notes = input.notes;

  if (Object.keys(data).length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

  await prisma.partner.update({ where: { id }, data });

  await writeAudit({
    user: actor,
    action: "PARTNER_UPDATE",
    entity: "Partner",
    entityId: id,
    before: { name: current.name, status: current.status, creditLimit: current.creditLimit },
    after: data,
    ip: meta.ip,
  });

  return { id };
}

/** Nonaktifkan/aktifkan partner tanpa menghapus riwayat pesanan & invoice. */
export async function setPartnerStatus(
  id: string,
  status: "ACTIVE" | "INACTIVE",
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const partner = await prisma.partner.findUnique({ where: { id }, select: { id: true, name: true, status: true } });
  if (!partner) throw new ApiError(404, "Partner tidak ditemukan.");
  if (partner.status === status) return { id };

  if (status === "INACTIVE") {
    const unpaid = await prisma.order.count({
      where: { partnerId: id, status: { not: "CANCELLED" }, dueAmount: { gt: 0 } },
    });
    if (unpaid > 0) {
      throw new ApiError(
        409,
        `Partner masih memiliki ${unpaid} pesanan dengan tagihan belum lunas. Lunasi atau batalkan terlebih dahulu.`,
      );
    }
  }

  await prisma.partner.update({ where: { id }, data: { status } });
  await writeAudit({
    user: actor,
    action: "PARTNER_STATUS",
    entity: "Partner",
    entityId: id,
    before: { status: partner.status },
    after: { status },
    ip: meta.ip,
  });

  return { id };
}

export async function partnerSummary(): Promise<PartnerSummary> {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [total, active, outstandingRows, newThisMonth] = await Promise.all([
    prisma.partner.count(),
    prisma.partner.count({ where: { status: "ACTIVE" } }),
    prisma.order.groupBy({
      by: ["partnerId"],
      where: { type: "PARTNER", status: { not: "CANCELLED" }, dueAmount: { gt: 0 } },
      _sum: { dueAmount: true },
    }),
    prisma.partner.count({ where: { createdAt: { gte: monthStart } } }),
  ]);

  return {
    total,
    active,
    inactive: total - active,
    outstanding: outstandingRows.reduce((sum, row) => sum + (row._sum.dueAmount ?? 0), 0),
    withDebt: outstandingRows.length,
    newThisMonth,
  };
}

