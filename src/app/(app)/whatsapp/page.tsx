import Link from "next/link";
import { AlertTriangle, CheckCircle2, MessageCircle, Send, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can, NOTIFICATION_EVENT_LABELS, type NotificationEvent } from "@/lib/constants";
import { formatDateTime, formatNumber } from "@/lib/format";
import { listNotifications, notificationSummary } from "@/lib/notifications";
import { whatsappConfig, WHATSAPP_PROVIDER_LABELS } from "@/lib/whatsapp";
import { getSettings } from "@/lib/settings";
import { WhatsappFilters } from "./whatsapp-filters";
import { WhatsappTestForm } from "./whatsapp-test-form";

export const metadata = { title: "WhatsApp" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; status?: string; event?: string; page?: string };

const STATUS_TONES: Record<string, "success" | "info" | "danger" | "warning" | "neutral"> = {
  SENT: "success",
  SIMULATED: "info",
  FAILED: "danger",
  PENDING: "warning", QUEUED: "info", UNKNOWN: "warning", UNCERTAIN: "warning",
};

const STATUS_LABELS: Record<string, string> = {
  SENT: "Terkirim",
  SIMULATED: "Simulasi",
  FAILED: "Gagal",
  PENDING: "Menunggu", QUEUED: "Antrean gateway", UNKNOWN: "Belum pasti", UNCERTAIN: "Perlu verifikasi",
};

export default async function WhatsappPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("whatsapp.view");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const status =
    params.status && ["SENT", "SIMULATED", "FAILED", "PENDING", "QUEUED", "UNKNOWN", "UNCERTAIN"].includes(params.status) ? params.status : "";
  const event = params.event && params.event in NOTIFICATION_EVENT_LABELS ? params.event : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary, settings] = await Promise.all([
    listNotifications({ q, status, event, page, pageSize: 20 }),
    notificationSummary(),
    getSettings(),
  ]);
  const config = whatsappConfig(settings);

  const filtered = Boolean(q.trim() || status || event);
  const canSend = can(user.role, "whatsapp.send");
  const canOpenSettings = can(user.role, "settings.view");

  return (
    <>
      <PageHeader
        title="WhatsApp"
        description="Riwayat pengiriman notifikasi, status provider, dan uji kirim pesan."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "WhatsApp" }]}
        actions={
          canOpenSettings ? (
            <ButtonLink href="/settings" variant="secondary" size="sm">
              Atur template
            </ButtonLink>
          ) : null
        }
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total pesan"
          value={formatNumber(summary.total)}
          hint={`${formatNumber(summary.today)} pesan hari ini`}
          icon={<MessageCircle className="h-4 w-4" />}
        />
        <StatCard
          label="Terkirim"
          value={formatNumber(summary.sent)}
          hint="Diterima provider WhatsApp"
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Simulasi"
          value={formatNumber(summary.simulated)}
          hint="Tercatat tanpa dikirim"
          icon={<Send className="h-4 w-4" />}
          tone="neutral"
        />
        <StatCard
          label="Gagal"
          value={formatNumber(summary.failed + summary.pending)}
          hint={`${formatNumber(summary.failed)} gagal · ${formatNumber(summary.pending)} menunggu`}
          icon={<XCircle className="h-4 w-4" />}
          tone={summary.failed > 0 ? "danger" : "warning"}
        />
      </StatGrid>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Status provider"
            description="Konfigurasi dibaca dari variabel lingkungan; mode simulasi dapat diubah di Pengaturan."
          />
          <CardBody className="space-y-3">
            <div
              className="flex items-start gap-2 rounded-lg px-3 py-2 text-xs"
              style={{
                backgroundColor: config.configured ? "rgb(var(--success-soft))" : "rgb(var(--warning-soft))",
                color: config.configured ? "rgb(var(--success))" : "rgb(var(--warning))",
              }}
            >
              {config.configured ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div>
                <p className="font-semibold">
                  {config.configured ? "Provider WhatsApp terhubung" : "Provider WhatsApp belum dikonfigurasi"}
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {config.simulated
                    ? "Mode simulasi aktif: pesan dicatat sebagai SIMULATED tanpa dikirim keluar."
                    : "Mode simulasi nonaktif: pesan benar-benar dikirim ke nomor tujuan."}
                </p>
              </div>
            </div>
            <dl className="grid gap-2 text-xs sm:grid-cols-3">
              <div>
                <dt className="font-medium text-muted">Provider</dt>
                <dd className="mt-0.5">{WHATSAPP_PROVIDER_LABELS[config.provider]}</dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Nomor pengirim</dt>
                <dd className="mt-0.5">{config.sender || "Belum diisi"}</dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Variabel belum diisi</dt>
                <dd className="mt-0.5">{config.missing.length ? config.missing.join(", ") : "Lengkap"}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted">
              {config.provider === "gateway" ? "Konfigurasikan BUNA_SEND_TOKEN dan worker di server." : config.provider === "fonnte" || config.provider === "wablas"
                ? `Isi token ${WHATSAPP_PROVIDER_LABELS[config.provider]} di Pengaturan dan matikan mode simulasi untuk pengiriman nyata.`
                : "Isi WHATSAPP_PHONE_NUMBER_ID dan WHATSAPP_ACCESS_TOKEN di environment, lalu matikan mode simulasi untuk pengiriman nyata."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Uji kirim" description="Pastikan nomor & template bekerja sebelum dipakai produksi." />
          <CardBody>
            <WhatsappTestForm canSend={canSend} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Riwayat notifikasi"
          description={`${formatNumber(result.total)} pesan ${filtered ? "sesuai filter" : "tercatat"}, terbaru di atas.`}
        />
        <CardBody className="space-y-3">
          <WhatsappFilters
            initialQuery={q}
            initialStatus={status}
            initialEvent={event}
            events={Object.entries(NOTIFICATION_EVENT_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Waktu</Th>
                  <Th>Kejadian</Th>
                  <Th>Penerima</Th>
                  <Th>Pesan</Th>
                  <Th>Status</Th>
                  <Th>Pesanan</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={6}
                    message={
                      filtered
                        ? "Tidak ada notifikasi yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada notifikasi terkirim."
                    }
                  />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <span className="text-xs text-muted">{formatDateTime(row.createdAt)}</span>
                      </Td>
                      <Td>
                        <p className="text-sm">
                          {NOTIFICATION_EVENT_LABELS[row.event as NotificationEvent] ?? row.event}
                        </p>
                        {row.partnerName ? <p className="text-xs text-muted">{row.partnerName}</p> : null}
                      </Td>
                      <Td>
                        <span className="text-sm tabular-nums">{row.recipient || "—"}</span>
                      </Td>
                      <Td>
                        <details>
                          <summary className="max-w-[18rem] cursor-pointer truncate text-xs">
                            {row.message.replace(/\s+/g, " ").slice(0, 70)}
                            {row.message.length > 70 ? "…" : ""}
                          </summary>
                          <p className="mt-1 max-w-md whitespace-pre-wrap text-xs text-muted">{row.message}</p>
                          {row.error ? (
                            <p className="mt-1 text-xs" style={{ color: "rgb(var(--danger))" }}>
                              {row.error}
                            </p>
                          ) : null}
                        </details>
                      </Td>
                      <Td>
                        <Badge tone={STATUS_TONES[row.status] ?? "neutral"}>
                          {STATUS_LABELS[row.status] ?? row.status}
                        </Badge>
                      </Td>
                      <Td>
                        {row.orderId ? (
                          <Link href={`/orders/${row.orderId}`} className="text-xs hover:underline">
                            {row.orderNo}
                          </Link>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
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
