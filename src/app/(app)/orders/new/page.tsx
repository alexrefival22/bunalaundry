import { notFound } from "next/navigation";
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

  if (params.intakeBatchId && !batch) notFound();

  const prefillItems: OrderPrefillItem[] = batch?.batch.items.map((item) => ({
    id: item.id, itemName: item.itemName, unit: item.unit, quantity: item.quantity,
    categoryId: item.categoryId, weightKg: item.weightKg, assigned: Boolean(item.orderId) || item.legacyReserved, legacyReserved: item.legacyReserved, note: item.note,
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
