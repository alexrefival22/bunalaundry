import Link from "next/link";
import { Building2, FileText, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { formatDate, formatIDR } from "@/lib/format";
import { portalInvoices } from "@/lib/portal";

export const metadata = { title: "Invoice Saya" };
export const dynamic = "force-dynamic";

const TONES: Record<string, "warning" | "info" | "success" | "neutral"> = {
  UNPAID: "warning",
  PARTIAL: "info",
  PAID: "success",
  VOID: "neutral",
};

const LABELS: Record<string, string> = {
  UNPAID: "Belum dibayar",
  PARTIAL: "Dibayar sebagian",
  PAID: "Lunas",
  VOID: "Dibatalkan",
};

type SearchParams = { page?: string };

export default async function PortalInvoicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  if (!user.partnerId) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Akun belum terhubung ke partner"
        description="Hubungi admin Buna Laundry agar akun Anda dihubungkan dengan data partner."
      />
    );
  }

  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const result = await portalInvoices(user.partnerId, { page, pageSize: 20 });

  const outstanding = result.rows.reduce((sum, row) => sum + row.dueAmount, 0);
  const paid = result.rows.reduce((sum, row) => sum + row.paidAmount, 0);

  return (
    <>
      <PageHeader
        title="Invoice Saya"
        description="Tagihan rekap dari Buna Laundry sesuai siklus billing partner Anda."
        breadcrumb={[{ label: "Portal", href: "/portal" }, { label: "Invoice Saya" }]}
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total invoice"
          value={result.total}
          hint="Seluruh periode"
          icon={<FileText className="h-4 w-4" />}
          tone="neutral"
        />
        <StatCard
          label="Sudah dibayar"
          value={formatIDR(paid)}
          hint="Pada halaman ini"
          icon={<Wallet className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Sisa tagihan"
          value={formatIDR(outstanding)}
          hint="Pada halaman ini"
          icon={<Wallet className="h-4 w-4" />}
          tone={outstanding > 0 ? "warning" : "neutral"}
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar invoice partner"
          description={`${result.total} invoice, terbaru di atas.`}
        />
        <CardBody className="space-y-3">
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Periode</Th>
                  <Th>Jatuh tempo</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Dibayar</Th>
                  <Th align="right">Sisa</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow colSpan={7} message="Belum ada invoice partner. Invoice akan muncul setelah diterbitkan admin." />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <Link href={`/portal/invoices/${row.id}`} className="font-medium hover:underline">
                          {row.invoiceNo}
                        </Link>
                        <p className="text-xs text-muted">Terbit {formatDate(row.issuedAt)}</p>
                      </Td>
                      <Td>
                        <span className="text-xs">
                          {formatDate(row.periodStart)} – {formatDate(row.periodEnd)}
                        </span>
                      </Td>
                      <Td>
                        <span className="text-xs">{formatDate(row.dueAt)}</span>
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.total)}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.paidAmount)}
                      </Td>
                      <Td
                        align="right"
                        className="tabular-nums"
                        style={row.dueAmount > 0 ? { color: "rgb(var(--danger))" } : undefined}
                      >
                        {/* Invoice VOID sudah dibatalkan, jadi tidak punya sisa tagihan. */}
                        {row.status === "VOID" ? "—" : formatIDR(row.dueAmount)}
                      </Td>
                      <Td>
                        <Badge tone={TONES[row.status] ?? "neutral"}>{LABELS[row.status] ?? row.status}</Badge>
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
