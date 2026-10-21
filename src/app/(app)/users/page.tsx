import { ShieldCheck, UserCheck, UserCog, Users } from "lucide-react";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { ROLE_LABELS, type Role } from "@/lib/constants";
import { formatDate, formatNumber } from "@/lib/format";
import { partnerOptions } from "@/lib/partners";
import { listUsers, userSummary } from "@/lib/users";
import { UserActions } from "./user-actions";
import { UserCreateButton } from "./user-create-button";
import { UserFilters } from "./user-filters";

export const metadata = { title: "Pengguna" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; role?: string; status?: string; page?: string };

const ROLE_TONES: Record<Role, "info" | "progress" | "success" | "neutral" | "warning"> = {
  OWNER: "info",
  ADMIN: "progress",
  CASHIER: "success",
  OPERATOR: "neutral",
  PARTNER: "warning",
};

export default async function UsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const currentUser = await requirePermission("users.manage");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const role = params.role && params.role in ROLE_LABELS ? params.role : "";
  const status = params.status === "active" || params.status === "inactive" ? params.status : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary, partners] = await Promise.all([
    listUsers({ q, role, status, page, pageSize: 20 }),
    userSummary(),
    partnerOptions(),
  ]);

  const filtered = Boolean(q.trim() || role || status);

  return (
    <>
      <PageHeader
        title="Pengguna"
        description="Kelola akses staf dan akun portal partner. Role menentukan izin yang tersedia di seluruh aplikasi."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pengguna" }]}
        actions={<UserCreateButton partners={partners} actorRole={currentUser.role} />}
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total pengguna"
          value={formatNumber(summary.total)}
          hint={`${formatNumber(summary.active)} aktif · ${formatNumber(summary.inactive)} nonaktif`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Owner"
          value={formatNumber(summary.byRole.find((row) => row.role === "OWNER")?.count ?? 0)}
          hint="Akses penuh ke seluruh modul"
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Admin & kasir"
          value={formatNumber(
            (summary.byRole.find((row) => row.role === "ADMIN")?.count ?? 0) +
              (summary.byRole.find((row) => row.role === "CASHIER")?.count ?? 0),
          )}
          hint="Operasional harian dan pembayaran"
          icon={<UserCog className="h-4 w-4" />}
        />
        <StatCard
          label="Akun partner"
          value={formatNumber(summary.byRole.find((row) => row.role === "PARTNER")?.count ?? 0)}
          hint={`${formatNumber(summary.partners)} partner aktif`}
          icon={<UserCheck className="h-4 w-4" />}
          tone="neutral"
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar pengguna"
          description={`${formatNumber(result.total)} pengguna ${filtered ? "sesuai filter" : "terdaftar"}.`}
        />
        <CardBody className="space-y-3">
          <UserFilters initialQuery={q} initialRole={role} initialStatus={status} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Pengguna</Th>
                  <Th>Role</Th>
                  <Th>Partner</Th>
                  <Th align="right">Sesi aktif</Th>
                  <Th>Dibuat</Th>
                  <Th>Status</Th>
                  <Th align="right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={7}
                    message={
                      filtered
                        ? "Tidak ada pengguna yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada pengguna."
                    }
                  />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <p className="font-medium">
                          {row.name}
                          {row.id === currentUser.id ? (
                            <span className="ml-1.5 text-xs text-muted">(Anda)</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted">{row.email}</p>
                      </Td>
                      <Td>
                        <Badge tone={ROLE_TONES[row.role] ?? "neutral"}>{ROLE_LABELS[row.role] ?? row.role}</Badge>
                      </Td>
                      <Td>
                        {row.partnerName ? (
                          <span className="text-sm">{row.partnerName}</span>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatNumber(row.activeSessions)}
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">{formatDate(row.createdAt)}</span>
                      </Td>
                      <Td>
                        <ActiveBadge active={row.active} />
                      </Td>
                      <Td align="right">
                        <UserActions
                          user={{
                            id: row.id,
                            name: row.name,
                            email: row.email,
                            role: row.role,
                            partnerId: row.partnerId ?? "",
                            active: row.active,
                          }}
                          partners={partners}
                          actorRole={currentUser.role}
                          isSelf={row.id === currentUser.id}
                        />
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableWrap>

          <Pagination page={result.page} pageSize={result.pageSize} total={result.total} />
        </CardBody>
      </Card>
    </>
  );
}
