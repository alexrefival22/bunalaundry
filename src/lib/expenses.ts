/**
 * Pengeluaran operasional (Expense).
 * Dipakai laporan laba-rugi sederhana: pendapatan pembayaran − pengeluaran.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { wibDateKey, wibDayRange, wibMonthKey, wibMonthRange } from "./format";
import type { SessionUser } from "./auth";
import type { expenseSchema } from "./validation";
import type { z } from "zod";

export type ExpenseInput = z.infer<typeof expenseSchema>;

export type ExpenseRow = {
  id: string;
  date: Date;
  category: string;
  description: string;
  amount: number;
  method: string;
  note: string | null;
  createdByName: string;
  createdAt: Date;
};

export type ExpenseListResult = {
  rows: ExpenseRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  sum: number;
};

export type ExpenseSummary = {
  monthKey: string;
  monthTotal: number;
  monthCount: number;
  todayTotal: number;
  totalAll: number;
  byCategory: { category: string; total: number; count: number }[];
};

export type ExpenseFilters = {
  q?: string | null;
  category?: string | null;
  month?: string | null;
  page?: number;
  pageSize?: number;
};

export function expenseWhere(filters: Pick<ExpenseFilters, "q" | "category" | "month">): Prisma.ExpenseWhereInput {
  const where: Prisma.ExpenseWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { description: { contains: term, mode: "insensitive" } },
      { note: { contains: term, mode: "insensitive" } },
    ];
  }
  if (filters.category?.trim()) where.category = filters.category.trim();
  if (filters.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    const { start, end } = wibMonthRange(filters.month);
    where.date = { gte: start, lt: end };
  }
  return where;
}

export async function listExpenses(filters: ExpenseFilters = {}): Promise<ExpenseListResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 100);
  const where = expenseWhere(filters);

  const [rows, total, aggregate] = await Promise.all([
    prisma.expense.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.expense.count({ where }),
    prisma.expense.aggregate({ where, _sum: { amount: true } }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      date: row.date,
      category: row.category,
      description: row.description,
      amount: row.amount,
      method: row.method,
      note: row.note,
      createdByName: row.createdBy.name,
      createdAt: row.createdAt,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    sum: aggregate._sum.amount ?? 0,
  };
}

export async function expenseSummary(monthKey: string = wibMonthKey()): Promise<ExpenseSummary> {
  const monthRange = wibMonthRange(monthKey);
  const todayRange = wibDayRange(wibDateKey());

  const [monthAgg, todayAgg, allAgg, byCategory] = await Promise.all([
    prisma.expense.aggregate({
      where: { date: { gte: monthRange.start, lt: monthRange.end } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.expense.aggregate({
      where: { date: { gte: todayRange.start, lt: todayRange.end } },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({ _sum: { amount: true } }),
    prisma.expense.groupBy({
      by: ["category"],
      where: { date: { gte: monthRange.start, lt: monthRange.end } },
      _sum: { amount: true },
      _count: { _all: true },
      orderBy: { _sum: { amount: "desc" } },
    }),
  ]);

  return {
    monthKey,
    monthTotal: monthAgg._sum.amount ?? 0,
    monthCount: monthAgg._count._all,
    todayTotal: todayAgg._sum.amount ?? 0,
    totalAll: allAgg._sum.amount ?? 0,
    byCategory: byCategory.map((row) => ({
      category: row.category,
      total: row._sum.amount ?? 0,
      count: row._count._all,
    })),
  };
}

export async function createExpense(
  input: ExpenseInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const expense = await prisma.expense.create({
    data: {
      date: input.date,
      category: input.category,
      description: input.description,
      amount: input.amount,
      method: input.method,
      note: input.note,
      createdById: actor.id,
    },
    select: { id: true },
  });

  await writeAudit({
    user: actor,
    action: "EXPENSE_CREATE",
    entity: "Expense",
    entityId: expense.id,
    after: { category: input.category, amount: input.amount, date: input.date },
    ip: meta.ip,
  });

  return expense;
}

export async function deleteExpense(
  id: string,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const current = await prisma.expense.findUnique({
    where: { id },
    select: { id: true, category: true, description: true, amount: true, date: true },
  });
  if (!current) throw new ApiError(404, "Pengeluaran tidak ditemukan.");

  await prisma.expense.delete({ where: { id } });
  await writeAudit({
    user: actor,
    action: "EXPENSE_DELETE",
    entity: "Expense",
    entityId: id,
    before: current,
    ip: meta.ip,
  });

  return { id };
}
