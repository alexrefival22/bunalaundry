import { prisma } from "./db";
import type { Prisma } from "@prisma/client";
import type { SessionUser } from "./auth";
import { wibDateKey, wibDayRange } from "./format";

type AuditEntry = {
  user?: SessionUser | null;
  actorName?: string;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  meta?: unknown;
  ip?: string | null;
};

const SENSITIVE_KEY = /password|token|secret|authorization|api[_-]?key/i;

/** JSON-safe serialiser that redacts credentials. Never throws. */
function serialise(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  try {
    const json = JSON.stringify(value, (key, val) => (SENSITIVE_KEY.test(key) ? "[REDACTED]" : val));
    if (!json) return null;
    return json.length > 4000 ? `${json.slice(0, 4000)}…` : json;
  } catch {
    return null;
  }
}

/**
 * Records an important business action. Audit failures must never break the
 * operation that triggered them, so errors are logged and swallowed.
 */
export type AuditRow = {
  id: string;
  createdAt: Date;
  actorName: string;
  action: string;
  entity: string;
  entityId: string | null;
  before: string | null;
  after: string | null;
  meta: string | null;
  ip: string | null;
  userEmail: string | null;
};

export type AuditListResult = {
  rows: AuditRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type AuditFilters = {
  q?: string | null;
  entity?: string | null;
  action?: string | null;
  page?: number;
  pageSize?: number;
};

export type AuditSummary = {
  total: number;
  today: number;
  entities: { entity: string; count: number }[];
  actions: { action: string; count: number }[];
};

/** Read-only query used by the audit page and its API. */
export async function listAuditLogs(filters: AuditFilters = {}): Promise<AuditListResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 25, 1), 100);

  const where: Prisma.AuditLogWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { actorName: { contains: term, mode: "insensitive" } },
      { action: { contains: term, mode: "insensitive" } },
      { entity: { contains: term, mode: "insensitive" } },
      { entityId: { contains: term, mode: "insensitive" } },
    ];
  }
  if (filters.entity?.trim()) where.entity = filters.entity.trim();
  if (filters.action?.trim()) where.action = filters.action.trim();

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { user: { select: { email: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      actorName: row.actorName,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId,
      before: row.before,
      after: row.after,
      meta: row.meta,
      ip: row.ip,
      userEmail: row.user?.email ?? null,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function auditSummary(): Promise<AuditSummary> {
  const startOfDay = wibDayRange(wibDateKey()).start;
  const [total, today, entities, actions] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.count({ where: { createdAt: { gte: startOfDay } } }),
    prisma.auditLog.groupBy({ by: ["entity"], _count: { _all: true }, orderBy: { _count: { entity: "desc" } }, take: 6 }),
    prisma.auditLog.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { _count: { action: "desc" } }, take: 6 }),
  ]);

  return {
    total,
    today,
    entities: entities.map((row) => ({ entity: row.entity, count: row._count._all })),
    actions: actions.map((row) => ({ action: row.action, count: row._count._all })),
  };
}

/**
 * Records an important business action. Audit failures must never break the
 * operation that triggered them, so errors are logged and swallowed.
 */
export async function writeAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: entry.user?.id ?? null,
        actorName: entry.user?.name ?? entry.actorName ?? "Sistem",
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        before: serialise(entry.before),
        after: serialise(entry.after),
        meta: serialise(entry.meta),
        ip: entry.ip ?? null,
      },
    });
  } catch (error) {
    console.error("[audit] failed to write log:", error instanceof Error ? error.message : error);
  }
}
