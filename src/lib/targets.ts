/**
 * Target pendapatan (RevenueTarget) & realisasinya.
 *
 * Realisasi dihitung dari pembayaran bertipe PAYMENT pada rentang periode target,
 * bukan dari total pesanan, supaya angkanya sesuai uang yang benar-benar masuk.
 */
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { percent, wibDayRange, wibMonthKey, wibMonthRange, wibYearRange } from "./format";
import type { SessionUser } from "./auth";
import type { revenueTargetSchema } from "./validation";
import type { z } from "zod";

export type TargetInput = z.infer<typeof revenueTargetSchema>;
export type PeriodType = "DAILY" | "MONTHLY" | "YEARLY";

export type TargetRow = {
  id: string;
  periodType: PeriodType;
  periodKey: string;
  amount: number;
  note: string | null;
  createdByName: string;
  achieved: number;
  achievement: number;
  remaining: number;
  createdAt: Date;
};

export type TargetListResult = {
  rows: TargetRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type TargetSummary = {
  monthKey: string;
  monthTarget: number;
  monthAchieved: number;
  monthPercent: number;
  yearTarget: number;
  yearAchieved: number;
  yearPercent: number;
};

const PERIOD_PATTERN: Record<PeriodType, RegExp> = {
  DAILY: /^\d{4}-\d{2}-\d{2}$/,
  MONTHLY: /^\d{4}-\d{2}$/,
  YEARLY: /^\d{4}$/,
};

export function targetRange(periodType: PeriodType, periodKey: string): { start: Date; end: Date } {
  if (periodType === "DAILY") return wibDayRange(periodKey);
  if (periodType === "MONTHLY") return wibMonthRange(periodKey);
  return wibYearRange(periodKey);
}

async function achievedFor(periodType: PeriodType, periodKey: string): Promise<number> {
  const { start, end } = targetRange(periodType, periodKey);
  const result = await prisma.payment.aggregate({
    where: { type: "PAYMENT", paidAt: { gte: start, lt: end } },
    _sum: { amount: true },
  });
  return result._sum.amount ?? 0;
}

export async function listTargets(
  filters: { periodType?: string | null; page?: number; pageSize?: number } = {},
): Promise<TargetListResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 100);
  const where =
    filters.periodType === "DAILY" || filters.periodType === "MONTHLY" || filters.periodType === "YEARLY"
      ? { periodType: filters.periodType }
      : {};

  const [rows, total] = await Promise.all([
    prisma.revenueTarget.findMany({
      where,
      orderBy: [{ periodKey: "desc" }, { periodType: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.revenueTarget.count({ where }),
  ]);

  const withAchieved = await Promise.all(
    rows.map(async (row) => {
      const achieved = await achievedFor(row.periodType as PeriodType, row.periodKey);
      return {
        id: row.id,
        periodType: row.periodType as PeriodType,
        periodKey: row.periodKey,
        amount: row.amount,
        note: row.note,
        createdByName: row.createdBy.name,
        achieved,
        achievement: percent(achieved, row.amount),
        remaining: Math.max(row.amount - achieved, 0),
        createdAt: row.createdAt,
      };
    }),
  );

  return {
    rows: withAchieved,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function targetSummary(): Promise<TargetSummary> {
  const monthKey = wibMonthKey();
  const yearKey = monthKey.slice(0, 4);

  const [monthTarget, yearTarget, monthAchieved, yearAchieved] = await Promise.all([
    prisma.revenueTarget.findUnique({
      where: { periodType_periodKey: { periodType: "MONTHLY", periodKey: monthKey } },
      select: { amount: true },
    }),
    prisma.revenueTarget.findUnique({
      where: { periodType_periodKey: { periodType: "YEARLY", periodKey: yearKey } },
      select: { amount: true },
    }),
    achievedFor("MONTHLY", monthKey),
    achievedFor("YEARLY", yearKey),
  ]);

  return {
    monthKey,
    monthTarget: monthTarget?.amount ?? 0,
    monthAchieved,
    monthPercent: percent(monthAchieved, monthTarget?.amount ?? 0),
    yearTarget: yearTarget?.amount ?? 0,
    yearAchieved,
    yearPercent: percent(yearAchieved, yearTarget?.amount ?? 0),
  };
}

function assertPeriod(periodType: PeriodType, periodKey: string): void {
  if (!PERIOD_PATTERN[periodType].test(periodKey)) {
    const example = periodType === "DAILY" ? "2026-10-21" : periodType === "MONTHLY" ? "2026-10" : "2026";
    throw new ApiError(422, `Format periode harus ${example}.`, {
      periodKey: [`Format periode harus ${example}.`],
    });
  }
}

export async function createTarget(
  input: TargetInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const periodType = input.periodType as PeriodType;
  assertPeriod(periodType, input.periodKey);

  const existing = await prisma.revenueTarget.findUnique({
    where: { periodType_periodKey: { periodType, periodKey: input.periodKey } },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(409, "Target untuk periode tersebut sudah ada. Ubah target yang sudah dibuat.");
  }

  const target = await prisma.revenueTarget.create({
    data: {
      periodType,
      periodKey: input.periodKey,
      amount: input.amount,
      note: input.note,
      createdById: actor.id,
    },
    select: { id: true },
  });

  await writeAudit({
    user: actor,
    action: "TARGET_CREATE",
    entity: "RevenueTarget",
    entityId: target.id,
    after: { periodType, periodKey: input.periodKey, amount: input.amount },
    ip: meta.ip,
  });

  return target;
}

export async function updateTarget(
  id: string,
  amount: number,
  note: string | null,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const current = await prisma.revenueTarget.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Target tidak ditemukan.");

  await prisma.revenueTarget.update({ where: { id }, data: { amount, note } });
  await writeAudit({
    user: actor,
    action: "TARGET_UPDATE",
    entity: "RevenueTarget",
    entityId: id,
    before: { amount: current.amount, note: current.note },
    after: { amount, note },
    ip: meta.ip,
  });

  return { id };
}

export async function deleteTarget(
  id: string,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const current = await prisma.revenueTarget.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "Target tidak ditemukan.");

  await prisma.revenueTarget.delete({ where: { id } });
  await writeAudit({
    user: actor,
    action: "TARGET_DELETE",
    entity: "RevenueTarget",
    entityId: id,
    before: { periodType: current.periodType, periodKey: current.periodKey, amount: current.amount },
    ip: meta.ip,
  });

  return { id };
}
