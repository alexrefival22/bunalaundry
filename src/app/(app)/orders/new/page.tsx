import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth";
import { customerOptions } from "@/lib/customers";
import { getIntakeBatch } from "@/lib/partner-ops";
import { partnerOptions, partnerPriceMap } from "@/lib/partners";
import { getSettings } from "@/lib/settings";
import { serviceOptions, treatmentOptions } from "@/lib/services";
import { OrderForm, type OrderPrefillItem } from "../order-form";

export const metadata = { title: "Pesanan Baru" };
export const dynamic = "force-dynamic";

type SearchParams = {
  searchParams: Promise<{ partnerId?: string; intakeBatchId?: string }>;
};

export default async function NewOrderPage({ searchParams }: SearchParams) {
  const user = await requirePermission("orders.create");
  const params = await searchParams;

  const [customers, services, treatments, settings, partners, prices, batch] = await Promise.all([
    customerOptions(null, 50),
    serviceOptions(),
    treatmentOptions(),
    getSettings(),
    partnerOptions(),
    partnerPriceMap(),
    params.intakeBatchId ? getIntakeBatch(params.intakeBatchId) : Promise.resolve(null),
  ]);

  // Prefill dari batch intake: sisa barang yang belum dikirim menjadi baris item.
  const prefillItems: OrderPrefillItem[] =
    batch?.lines
      .filter((line) => line.outstandingQty > 0)
      .map((line) => ({
        itemName: line.itemName,
        unit: line.unit,
        quantity: line.outstandingQty,
        categoryId: line.categoryId,
        weightKg: line.weightKg,
      })) ?? [];

  const partnerId = batch?.batch.partnerId ?? params.partnerId ?? "";

  return (
    <>
      <PageHeader
        title="Pesanan baru"
        description="Catat pesanan retail maupun pesanan partner (B2B), hitung total, dan terima uang muka dalam satu langkah."
        breadcrumb={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Pesanan", href: "/orders" },
          { label: "Pesanan baru" },
        ]}
      />
      <OrderForm
        customers={customers}
        partners={partners}
        partnerPrices={prices}
        services={services}
        treatments={treatments}
        defaults={{
          taxRate: settings.taxRate,
          pickupFee: settings.pickupFee,
          deliveryFee: settings.deliveryFee,
        }}
        prefill={{
          partnerId,
          intakeBatchId: batch?.batch.id,
          intakeBatchNo: batch?.batch.receiptNo,
          items: prefillItems,
        }}
        canOverride={user.role === "OWNER" || user.role === "ADMIN"}
      />
    </>
  );
}
