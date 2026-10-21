/**
 * Customer (pelanggan retail) service layer.
 *
 * Business rules:
 * - Setiap pelanggan mendapat kode unik berurutan (CUS-0001) dari Counter.
 * - Pelanggan yang sudah punya pesanan tidak boleh dihapus, cukup dinonaktifkan.
 * - Ringkasan belanja (total, sisa tagihan, pesanan aktif) dihitung dari Order.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { nextCode } from "./numbering";
import { ACTIVE_ORDER_STATUSES } from "./constants";
import type { SessionUser } from "./auth";
import type { customerSchema } from "./validation";
import type { z } from "zod";

export type CustomerInput = z.infer<typeof customerSchema>;
export type CustomerUpdateInput = Partial<CustomerInput>;

export type OrderStat = {
  orderCount: number;
  activeOrders: number;
  totalSpent: number;
  dueAmount: number;
  lastOrderAt: Date | null;
};

export type CustomerRow = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
} & OrderStat;

export type CustomerListResult = {
  rows: CustomerRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type CustomerSummary = {
  total: number;
  active: number;
  newThisMonth: number;
  withDebt: number;
  dueAmount: number;
};

export type CustomerFilters = {
  q?: string | null;
  status?: string | null;
  page?: number;
  pageSize?: number;
};

export function customerWhere(filters: Pick<CustomerFilters, "q" | "status">): Prisma.CustomerWhereInput {
  const where: Prisma.CustomerWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { name: { contains: term } },
      { code: { contains: term } },
      { phone: { contains: term } },
      { email: { contains: term } },
    ];
  }
  if (filters.status === "active") where.active = true;
  if (filters.status === "inactive") where.active = false;
  return where;
}

const EMPTY_STAT: OrderStat = {
  orderCount: 0,
  activeOrders: 0,
  totalSpent: 0,
  dueAmount: 0,
  lastOrderAt: null,
};

/** Aggregates per-customer order totals for a set of customer ids. */
async function orderStatsFor(customerIds: string[]): Promise<Map<string, OrderStat>> {
  const map = new Map<string, OrderStat>();
  if (customerIds.length === 0) return map;

  const [totals, active] = await Promise.all([
    prisma.order.groupBy({
      by: ["customerId"],
      where: { customerId: { in: customerIds } },
      _count: { _all: true },
      _sum: { total: true, dueAmount: true },
      _max: { receivedAt: true },
    }),
    prisma.order.groupBy({
      by: ["customerId"],
      where: { customerId: { in: customerIds }, status: { in: [...ACTIVE_ORDER_STATUSES] } },
      _count: { _all: true },
    }),
  ]);

  for (const row of totals) {
    if (!row.customerId) continue;
    map.set(row.customerId, {
      ...EMPTY_STAT,
      orderCount: row._count._all,
      totalSpent: row._sum.total ?? 0,
      dueAmount: row._sum.dueAmount ?? 0,
      lastOrderAt: row._max.receivedAt ?? null,
    });
  }
  for (const row of active) {
    if (!row.customerId) continue;
    const current = map.get(row.customerId) ?? { ...EMPTY_STAT };
    map.set(row.customerId, { ...current, activeOrders: row._count._all });
  }

  return map;
}

// ---------------------------------------------------------------- queries

export async function listCustomers(filters: CustomerFilters = {}): Promise<CustomerListResult> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);
  const where = customerWhere(filters);

  const [rows, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.customer.count({ where }),
  ]);

  const stats = await orderStatsFor(rows.map((row) => row.id));

  return {
    rows: rows.map((row) => ({ ...row, ...(stats.get(row.id) ?? EMPTY_STAT) })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getCustomer(id: string): Promise<CustomerRow | null> {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) return null;
  const stats = await orderStatsFor([customer.id]);
  return { ...customer, ...(stats.get(customer.id) ?? EMPTY_STAT) };
}

export async function customerSummary(): Promise<CustomerSummary> {
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [total, active, newThisMonth, debt] = await Promise.all([
    prisma.customer.count(),
    prisma.customer.count({ where: { active: true } }),
    prisma.customer.count({ where: { createdAt: { gte: startOfMonth } } }),
    prisma.order.groupBy({
      by: ["customerId"],
      where: { dueAmount: { gt: 0 } },
      _sum: { dueAmount: true },
    }),
  ]);

  return {
    total,
    active,
    newThisMonth,
    withDebt: debt.length,
    dueAmount: debt.reduce((sum, row) => sum + (row._sum.dueAmount ?? 0), 0),
  };
}

/** Lightweight options list for order/payment forms. */
export async function customerOptions(term?: string | null, limit = 20) {
  return prisma.customer.findMany({
    where: { active: true, ...customerWhere({ q: term ?? null }) },
    orderBy: { name: "asc" },
    take: Math.min(Math.max(limit, 1), 50),
    select: { id: true, code: true, name: true, phone: true },
  });
}

// ---------------------------------------------------------------- mutations

export async function createCustomer(
  input: CustomerInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const created = await prisma.$transaction(async (tx) => {
    const code = await nextCode(tx, "customer");
    return tx.customer.create({
      data: {
        code,
        name: input.name,
        phone: input.phone ?? null,
        email: input.email ?? null,
        address: input.address ?? null,
        notes: input.notes ?? null,
        active: input.active ?? true,
      },
    });
  });

  await writeAudit({
    user,
    action: "customer.create",
    entity: "Customer",
    entityId: created.id,
    after: { code: created.code, name: created.name, phone: created.phone },
    ip: meta.ip ?? null,
  });

  return created;
}

export async function updateCustomer(
  id: string,
  input: CustomerUpdateInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const before = await prisma.customer.findUnique({ where: { id } });
  if (!before) throw new ApiError(404, "Pelanggan tidak ditemukan.");

  const updated = await prisma.customer.update({
    where: { id },
    data: {
      name: input.name,
      phone: input.phone,
      email: input.email,
      address: input.address,
      notes: input.notes,
      active: input.active,
    },
  });

  await writeAudit({
    user,
    action: "customer.update",
    entity: "Customer",
    entityId: id,
    before: { name: before.name, phone: before.phone, email: before.email, active: before.active },
    after: { name: updated.name, phone: updated.phone, email: updated.email, active: updated.active },
    ip: meta.ip ?? null,
  });

  return updated;
}

export async function setCustomerActive(
  id: string,
  active: boolean,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const before = await prisma.customer.findUnique({ where: { id } });
  if (!before) throw new ApiError(404, "Pelanggan tidak ditemukan.");
  if (before.active === active) return before;

  const updated = await prisma.customer.update({ where: { id }, data: { active } });
  await writeAudit({
    user,
    action: active ? "customer.activate" : "customer.deactivate",
    entity: "Customer",
    entityId: id,
    before: { active: before.active },
    after: { active: updated.active, name: updated.name },
    ip: meta.ip ?? null,
  });
  return updated;
}

export async function deleteCustomer(
  id: string,
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ deleted: true }> {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: { _count: { select: { orders: true } } },
  });
  if (!customer) throw new ApiError(404, "Pelanggan tidak ditemukan.");
  if (customer._count.orders > 0) {
    throw new ApiError(
      409,
      `Pelanggan ${customer.name} punya ${customer._count.orders} pesanan. Nonaktifkan saja agar riwayat tetap tersimpan.`,
    );
  }

  await prisma.customer.delete({ where: { id } });
  await writeAudit({
    user,
    action: "customer.delete",
    entity: "Customer",
    entityId: id,
    before: { code: customer.code, name: customer.name, phone: customer.phone },
    ip: meta.ip ?? null,
  });

  return { deleted: true };
}

