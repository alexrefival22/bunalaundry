import Link from "next/link";
import { IntakeStatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatDateTime, formatQty } from "@/lib/format";
import type { OutstandingBatchRow } from "@/lib/partner-ops";
import { DispatchCreateButton } from "./dispatch-create-button";
import type { PartnerOptionLite } from "./intake-form";
import { ReconcileAdjustButton } from "./reconcile-adjust-button";

/** Daftar batch beserta sisa item yang perlu direkonsiliasi. */
export function OutstandingBatches({
  batches,
  partners,
}: {
  batches: OutstandingBatchRow[];
  partners: PartnerOptionLite[];
}) {
  if (batches.length === 0) {
    return (
      <Card>
        <CardHeader
          title="Tidak ada sisa item"
          description="Semua batch intake sudah dikirim lengkap. Selisih baru akan muncul di sini."
        />
        <CardBody>
          <p className="text-sm text-muted">
            Catat intake baru bila partner mengirim laundry lagi, atau sesuaikan item pada batch yang masih berjalan.
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {batches.map((batch) => (
        <Card key={batch.batchId}>
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                <Link href={`/partner-ops/${batch.batchId}`} className="hover:underline">
                  {batch.receiptNo}
                </Link>
                <IntakeStatusBadge status={batch.status} />
              </span>
            }
            description={`${batch.partnerName} · diterima ${formatDateTime(batch.receivedAt)} · sisa ${formatQty(batch.outstandingQty)} item`}
            actions={
              <DispatchCreateButton
                partners={partners}
                defaultIntakeBatchId={batch.batchId}
                defaultPartnerId={batch.partnerId}
                label="Kirim sisa"
                variant="secondary"
              />
            }
          />
          <CardBody>
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Item</Th>
                    <Th>Satuan</Th>
                    <Th align="right">Masuk</Th>
                    <Th align="right">Terkirim</Th>
                    <Th align="right">Penyesuaian</Th>
                    <Th align="right">Sisa</Th>
                    <Th align="right">Aksi</Th>
                  </tr>
                </thead>
                <tbody>
                  {batch.lines.length === 0 ? (
                    <EmptyRow colSpan={7} message="Tidak ada sisa item pada batch ini." />
                  ) : (
                    batch.lines.map((line) => (
                      <tr key={line.key}>
                        <Td>
                          <span className="text-sm">{line.itemName}</span>
                        </Td>
                        <Td>
                          <span className="text-xs">{line.unit}</span>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatQty(line.intakeQty)}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatQty(line.dispatchedQty)}
                        </Td>
                        <Td
                          align="right"
                          className="tabular-nums"
                          style={line.adjustedQty !== 0 ? { color: "rgb(var(--warning))" } : undefined}
                        >
                          {line.adjustedQty === 0 ? "—" : `${line.adjustedQty > 0 ? "+" : ""}${formatQty(line.adjustedQty)}`}
                        </Td>
                        <Td align="right" className="tabular-nums font-medium">
                          {formatQty(line.outstandingQty)}
                        </Td>
                        <Td align="right">
                          <ReconcileAdjustButton
                            partnerId={batch.partnerId}
                            intakeBatchId={batch.batchId}
                            receiptNo={batch.receiptNo}
                            categoryId={line.categoryId}
                            itemName={line.itemName}
                            unit={line.unit}
                            outstandingQty={line.outstandingQty}
                          />
                        </Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </TableWrap>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}