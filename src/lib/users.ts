/**
 * User (staf & akun partner) service layer.
 *
 * Business rules:
 * - Hanya Owner yang boleh membuat atau mengubah akun Owner lain.
 * - Pengguna tidak boleh menonaktifkan atau menurunkan role dirinya sendiri.
 * - Minimal satu Owner aktif harus selalu tersisa.
 * - Role PARTNER wajib terhubung ke satu partner; role staf tidak boleh punya partner.
 * - Mengganti password atau menonaktifkan akun menghapus semua sesi aktifnya.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { hashPassword } from "./password";
import { ROLE_LABELS, ROLES, type Role } from "./constants";
import type { SessionUser } from "./auth";
import type { userCreateSchema, userUpdateSchema } from "./validation";
import type { z } from "zod";

export type UserCreateInput = z.infer<typeof userCreateSchema>;
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  partnerId: string | null;
  partnerName: string | null;
  activeSessions: number;
  createdAt: Date;
  updatedAt: Date;
};

export type UserListResult = {
  rows: UserRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type UserSummary = {
  total: number;
  active: number;
  inactive: number;
  byRole: { role: Role; count: number }[];
  partners: number;
};

export type UserFilters = {
  q?: string | null;
  role?: string | null;
  status?: string | null;
  page?: number;
  pageSize?: number;
};

export function userWhere(filters: Pick<UserFilters, "q" | "role" | "status">): Prisma.UserWhereInput {
  const where: Prisma.UserWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { name: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
    ];
  }
  if (filters.role && ROLES.includes(filters.role as Role)) where.role = filters.role;
  if (filters.status === "active") where.active = true;
  if (filters.status === "inactive") where.active = false;
  return where;
}

export async function listUsers(filters: UserFilters = {}): Promise<UserListResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 100);
  const where = userWhere(filters);
  const now = new Date();

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        partnerId: true,
        partner: { select: { name: true } },
        createdAt: true,
        updatedAt: true,
        _count: { select: { sessions: { where: { expiresAt: { gt: now } } } } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role as Role,
      active: row.active,
      partnerId: row.partnerId,
      partnerName: row.partner?.name ?? null,
      activeSessions: row._count.sessions,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function userSummary(): Promise<UserSummary> {
  const [total, active, byRole, partners] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { active: true } }),
    prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
    prisma.partner.count({ where: { status: "ACTIVE" } }),
  ]);

  const counts = new Map(byRole.map((row) => [row.role, row._count._all]));
  return {
    total,
    active,
    inactive: total - active,
    byRole: ROLES.map((role) => ({ role, count: counts.get(role) ?? 0 })),
    partners,
  };
}


async function assertPartnerExists(partnerId: string): Promise<void> {
  const partner = await prisma.partner.findUnique({ where: { id: partnerId }, select: { id: true } });
  if (!partner) {
    throw new ApiError(422, "Partner yang dipilih tidak ditemukan.", { partnerId: ["Partner tidak ditemukan."] });
  }
}

/** Role dan partner harus konsisten: PARTNER butuh partner, staf tidak boleh punya. */
function normaliseScope(role: Role, partnerId: string | null | undefined): string | null {
  if (role !== "PARTNER") return null;
  if (!partnerId) {
    throw new ApiError(422, "Akun partner wajib dihubungkan ke partner.", { partnerId: ["Partner wajib dipilih."] });
  }
  return partnerId;
}

export async function createUser(
  input: UserCreateInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  if (input.role === "OWNER" && actor.role !== "OWNER") {
    throw new ApiError(403, "Hanya Owner yang dapat membuat akun Owner.");
  }

  const partnerId = normaliseScope(input.role, input.partnerId);
  if (partnerId) await assertPartnerExists(partnerId);

  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw new ApiError(409, "Email tersebut sudah dipakai akun lain.", { email: ["Email sudah terdaftar."] });
  }

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email,
      passwordHash: hashPassword(input.password),
      role: input.role,
      partnerId,
      active: input.active ?? true,
    },
    select: { id: true, name: true, email: true, role: true },
  });

  await writeAudit({
    user: actor,
    action: "USER_CREATE",
    entity: "User",
    entityId: user.id,
    after: { name: user.name, email: user.email, role: user.role },
    ip: meta.ip,
  });

  return { id: user.id };
}

export async function updateUser(
  id: string,
  input: UserUpdateInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string }> {
  const current = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, active: true, partnerId: true },
  });
  if (!current) throw new ApiError(404, "Pengguna tidak ditemukan.");

  const nextRole = input.role;
  if ((nextRole === "OWNER" || current.role === "OWNER") && actor.role !== "OWNER") {
    throw new ApiError(403, "Hanya Owner yang dapat mengubah akun Owner.");
  }

  const isSelf = actor.id === current.id;
  if (isSelf && (nextRole !== current.role || input.active === false)) {
    throw new ApiError(400, "Anda tidak dapat mengubah role atau menonaktifkan akun sendiri.");
  }

  const losesOwner = current.role === "OWNER" && (nextRole !== "OWNER" || input.active === false);
  if (losesOwner) {
    const otherOwners = await prisma.user.count({
      where: { role: "OWNER", active: true, id: { not: current.id } },
    });
    if (otherOwners === 0) {
      throw new ApiError(400, "Minimal satu Owner aktif harus tetap ada.");
    }
  }

  const partnerId = normaliseScope(nextRole, input.partnerId ?? current.partnerId);
  if (partnerId && partnerId !== current.partnerId) await assertPartnerExists(partnerId);

  const passwordHash = input.password ? hashPassword(input.password) : undefined;
  const deactivated = current.active && input.active === false;

  await prisma.user.update({
    where: { id },
    data: {
      name: input.name,
      role: nextRole,
      partnerId,
      active: input.active,
      ...(passwordHash ? { passwordHash } : {}),
    },
  });

  // Password baru atau akun nonaktif harus memaksa login ulang di semua perangkat.
  if (passwordHash || deactivated) {
    await prisma.session.deleteMany({ where: { userId: id } });
  }

  await writeAudit({
    user: actor,
    action: "USER_UPDATE",
    entity: "User",
    entityId: id,
    before: { name: current.name, role: current.role, active: current.active, partnerId: current.partnerId },
    after: {
      name: input.name,
      role: nextRole,
      active: input.active,
      partnerId,
      passwordChanged: Boolean(passwordHash),
    },
    ip: meta.ip,
  });

  return { id };
}

export function roleLabel(role: string): string {
  return ROLE_LABELS[role as Role] ?? role;
}
