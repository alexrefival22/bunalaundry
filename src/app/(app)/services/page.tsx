import { Layers, PackageCheck, Tags, Wallet } from "lucide-react";
import { ActiveBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { TabNav } from "@/components/ui/tabs";
import { requirePermission } from "@/lib/auth";
import { can, unitLabel } from "@/lib/constants";
import { formatIDR, formatNumber } from "@/lib/format";
import {
  listServices,
  listTreatments,
  serviceCategoriesInUse,
  serviceSummary,
} from "@/lib/services";
import { ServiceActions } from "./service-actions";
import { ServiceCreateButton } from "./service-create-button";
import { ServiceFilters } from "./service-filters";
import { TreatmentActions } from "./treatment-actions";
import { TreatmentCreateButton } from "./treatment-create-button";
import { TreatmentFilters } from "./treatment-filters";

export const metadata = { title: "Layanan & Harga" };
export const dynamic = "force-dynamic";

type SearchParams = {
  tab?: string;
  q?: string;
  category?: string;
  status?: string;
  page?: string;
  tq?: string;
  tstatus?: string;
  tpage?: string;
};

export default async function ServicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("services.view");
  const params = await searchParams;

  const tab = params.tab === "treatment" ? "treatment" : "layanan";
  const q = typeof params.q === "string" ? params.q : "";
  const category = typeof params.category === "string" ? params.category : "";
  const status = params.status === "active" || params.status === "inactive" ? params.status : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const tq = typeof params.tq === "string" ? params.tq : "";
  const tstatus = params.tstatus === "active" || params.tstatus === "inactive" ? params.tstatus : "";
  const tpage = Math.max(1, Number.parseInt(params.tpage ?? "1", 10) || 1);

  const [summary, categories] = await Promise.all([serviceSummary(), serviceCategoriesInUse()]);

  const serviceResult =
    tab === "layanan" ? await listServices({ q, category, status, page, pageSize: 20 }) : null;
  const treatmentResult =
    tab === "treatment" ? await listTreatments({ q: tq, status: tstatus, page: tpage, pageSize: 20 }) : null;
  const treatmentTotal = treatmentResult
    ? treatmentResult.total
    : (await listTreatments({ pageSize: 1 })).total;

  const canManage = can(user.role, "services.manage");
  const filtered = Boolean(q.trim() || category || status);
  const treatmentFiltered = Boolean(tq.trim() || tstatus);

  return (
    <>
      <PageHeader
        title="Layanan & Harga"
        description="Atur katalog layanan, harga per satuan, estimasi pengerjaan, dan treatment tambahan."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Layanan & Harga" }]}
        actions={
          canManage ? (
            tab === "treatment" ? (
              <TreatmentCreateButton canManage={canManage} />
            ) : (
              <ServiceCreateButton canManage={canManage} categories={categories} />
            )
          ) : null
        }
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total layanan"
          value={formatNumber(summary.total)}
          hint={`${formatNumber(summary.inactive)} nonaktif`}
          icon={<Layers className="h-4 w-4" />}
        />
        <StatCard
          label="Layanan aktif"
          value={formatNumber(summary.active)}
          hint="Tersedia di form pesanan"
          icon={<PackageCheck className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Kategori"
          value={formatNumber(summary.categories)}
          hint="Pengelompokan katalog"
          icon={<Tags className="h-4 w-4" />}
        />
        <StatCard
          label="Rata-rata harga"
          value={formatIDR(summary.averagePrice)}
          hint="Per satuan layanan"
          icon={<Wallet className="h-4 w-4" />}
          tone="neutral"
        />
      </StatGrid>

      <TabNav
        param="tab"
        active={tab}
        tabs={[
          { value: "layanan", label: "Layanan", count: summary.total },
          { value: "treatment", label: "Treatment", count: treatmentTotal },
        ]}
      />

      {tab === "layanan" && serviceResult ? (
        <Card>
          <CardHeader
            title="Katalog layanan"
            description={`${formatNumber(serviceResult.total)} layanan ${filtered ? "sesuai filter" : "terdaftar"}.`}
          />
          <CardBody className="space-y-3">
            <ServiceFilters
              initialQuery={q}
              initialCategory={category}
              initialStatus={status}
              categories={categories}
            />
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Layanan</Th>
                    <Th>Kategori</Th>
                    <Th>Satuan</Th>
                    <Th align="right">Harga</Th>
                    <Th align="right">Estimasi</Th>
                    <Th align="right">Dipakai</Th>
                    <Th>Status</Th>
                    <Th align="right">Aksi</Th>
                  </tr>
                </thead>
                <tbody>
                  {serviceResult.rows.length === 0 ? (
                    <EmptyRow
                      colSpan={8}
                      message={
                        filtered
                          ? "Tidak ada layanan yang cocok dengan filter."
                          : page > 1
                            ? "Tidak ada data di halaman ini."
                            : "Belum ada layanan. Tambahkan layanan pertama Anda."
                      }
                    />
                  ) : (
                    serviceResult.rows.map((row) => (
                      <tr key={row.id}>
                        <Td>
                          <p className="font-medium">{row.name}</p>
                          <p className="font-mono text-xs text-muted">{row.code}</p>
                        </Td>
                        <Td>
                          <span className="text-sm">{row.category}</span>
                        </Td>
                        <Td>
                          <span className="text-xs text-muted">{unitLabel(row.unit)}</span>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(row.price)}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatNumber(row.estimatedHours)} jam
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatNumber(row.orderItemCount)}
                        </Td>
                        <Td>
                          <ActiveBadge active={row.active} />
                        </Td>
                        <Td align="right">
                          <ServiceActions
                            service={{
                              id: row.id,
                              code: row.code,
                              name: row.name,
                              category: row.category,
                              unit: row.unit,
                              price: String(row.price),
                              estimatedHours: String(row.estimatedHours),
                              description: row.description ?? "",
                              active: row.active,
                            }}
                            categories={categories}
                            orderItemCount={row.orderItemCount}
                            canManage={canManage}
                          />
                        </Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </TableWrap>

            <Pagination page={serviceResult.page} pageSize={serviceResult.pageSize} total={serviceResult.total} />
          </CardBody>
        </Card>
      ) : null}


      {tab === "treatment" && treatmentResult ? (
        <Card>
          <CardHeader
            title="Treatment tambahan"
            description={`${formatNumber(treatmentResult.total)} treatment ${treatmentFiltered ? "sesuai filter" : "terdaftar"}.`}
          />
          <CardBody className="space-y-3">
            <TreatmentFilters initialQuery={tq} initialStatus={tstatus} />
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Treatment</Th>
                    <Th align="right">Harga</Th>
                    <Th align="right">Dipakai</Th>
                    <Th>Status</Th>
                    <Th align="right">Aksi</Th>
                  </tr>
                </thead>
                <tbody>
                  {treatmentResult.rows.length === 0 ? (
                    <EmptyRow
                      colSpan={5}
                      message={
                        treatmentFiltered
                          ? "Tidak ada treatment yang cocok dengan filter."
                          : tpage > 1
                            ? "Tidak ada data di halaman ini."
                            : "Belum ada treatment. Tambahkan treatment pertama Anda."
                      }
                    />
                  ) : (
                    treatmentResult.rows.map((row) => (
                      <tr key={row.id}>
                        <Td>
                          <p className="font-medium">{row.name}</p>
                          {row.description ? (
                            <p className="text-xs text-muted">{row.description}</p>
                          ) : null}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(row.price)}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatNumber(row.usageCount)}
                        </Td>
                        <Td>
                          <ActiveBadge active={row.active} />
                        </Td>
                        <Td align="right">
                          <TreatmentActions
                            treatment={{
                              id: row.id,
                              name: row.name,
                              price: String(row.price),
                              description: row.description ?? "",
                              active: row.active,
                            }}
                            usageCount={row.usageCount}
                            canManage={canManage}
                          />
                        </Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </TableWrap>

            <Pagination
              page={treatmentResult.page}
              pageSize={treatmentResult.pageSize}
              total={treatmentResult.total}
              param="tpage"
            />
          </CardBody>
        </Card>
      ) : null}
    </>
  );
}

