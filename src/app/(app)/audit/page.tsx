import { Activity, CalendarClock, ScrollText, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { auditSummary, listAuditLogs } from "@/lib/audit";
import { formatDateTime, formatNumber } from "@/lib/format";
import { AuditFilters } from "./audit-filters";

export const metadata = { title: "Audit Log" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; entity?: string; page?: string };

/** JSON tersimpan sudah string; tampilkan rapi tanpa pernah melempar error. */
function prettyJson(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function actionTone(action: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (action.includes("DELETE") || action.includes("CANCEL") || action.includes("VOID")) return "danger";
  if (action.includes("CREATE") || action.includes("ISSUE")) return "success";
  if (action.includes("UPDATE") || action.includes("STATUS") || action.includes("PAYMENT")) return "info";
  if (action.includes("LOGIN")) return "neutral";
  return "warning";
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("audit.view");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const entity = typeof params.entity === "string" ? params.entity : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listAuditLogs({ q, entity, page, pageSize: 25 }),
    auditSummary(),
  ]);

  const filtered = Boolean(q.trim() || entity);
  const topEntity = summary.entities[0];
  const topAction = summary.actions[0];

  return (
    <>
      <PageHeader
        title="Audit Log"
        description="Jejak aktivitas penting: pembuatan pesanan, pembayaran, perubahan pengaturan, dan aksi sensitif lainnya."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Audit Log" }]}
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total entri"
          value={formatNumber(summary.total)}
          hint="Seluruh riwayat tersimpan"
          icon={<ScrollText className="h-4 w-4" />}
        />
        <StatCard
          label="Hari ini"
          value={formatNumber(summary.today)}
          hint="Aktivitas sejak 00:00 WIB"
          icon={<CalendarClock className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Entitas tersering"
          value={topEntity ? topEntity.entity : "—"}
          hint={topEntity ? `${formatNumber(topEntity.count)} entri` : "Belum ada aktivitas"}
          icon={<Activity className="h-4 w-4" />}
          tone="neutral"
        />
        <StatCard
          label="Aksi tersering"
          value={topAction ? topAction.action : "—"}
          hint={topAction ? `${formatNumber(topAction.count)} entri` : "Belum ada aktivitas"}
          icon={<ShieldAlert className="h-4 w-4" />}
          tone="warning"
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Riwayat aktivitas"
          description={`${formatNumber(result.total)} entri ${filtered ? "sesuai filter" : "tercatat"}, terbaru di atas.`}
        />
        <CardBody className="space-y-3">
          <AuditFilters
            initialQuery={q}
            initialEntity={entity}
            entities={summary.entities.map((row) => row.entity)}
          />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Waktu</Th>
                  <Th>Aktor</Th>
                  <Th>Aksi</Th>
                  <Th>Entitas</Th>
                  <Th>Detail</Th>
                  <Th>IP</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={6}
                    message={
                      filtered
                        ? "Tidak ada aktivitas yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada aktivitas tercatat."
                    }
                  />
                ) : (
                  result.rows.map((row) => {
                    const before = prettyJson(row.before);
                    const after = prettyJson(row.after);
                    const meta = prettyJson(row.meta);
                    const hasDetail = Boolean(before || after || meta);
                    return (
                      <tr key={row.id}>
                        <Td>
                          <span className="text-xs text-muted">{formatDateTime(row.createdAt)}</span>
                        </Td>
                        <Td>
                          <p className="text-sm font-medium">{row.actorName}</p>
                          {row.userEmail ? <p className="text-xs text-muted">{row.userEmail}</p> : null}
                        </Td>
                        <Td>
                          <Badge tone={actionTone(row.action)}>{row.action}</Badge>
                        </Td>
                        <Td>
                          <p className="text-sm">{row.entity}</p>
                          {row.entityId ? (
                            <p className="max-w-[12rem] truncate text-xs text-muted" title={row.entityId}>
                              {row.entityId}
                            </p>
                          ) : null}
                        </Td>
                        <Td>
                          {hasDetail ? (
                            <details>
                              <summary
                                className="cursor-pointer text-xs font-medium"
                                style={{ color: "rgb(var(--brand))" }}
                              >
                                Lihat detail
                              </summary>
                              <div className="mt-1 space-y-1">
                                {before ? (
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase text-muted">Sebelum</p>
                                    <pre className="max-h-40 overflow-auto rounded bg-[rgb(var(--surface-muted))] p-2 text-[11px]">
                                      {before}
                                    </pre>
                                  </div>
                                ) : null}
                                {after ? (
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase text-muted">Sesudah</p>
                                    <pre className="max-h-40 overflow-auto rounded bg-[rgb(var(--surface-muted))] p-2 text-[11px]">
                                      {after}
                                    </pre>
                                  </div>
                                ) : null}
                                {meta ? (
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase text-muted">Meta</p>
                                    <pre className="max-h-40 overflow-auto rounded bg-[rgb(var(--surface-muted))] p-2 text-[11px]">
                                      {meta}
                                    </pre>
                                  </div>
                                ) : null}
                              </div>
                            </details>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </Td>
                        <Td>
                          <span className="text-xs text-muted">{row.ip ?? "—"}</span>
                        </Td>
                      </tr>
                    );
                  })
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
