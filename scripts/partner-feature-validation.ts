/** Run only against a disposable local database after prisma migrate deploy. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/db";
import { createIntake, getIntakeBatch } from "../src/lib/partner-ops";
import { createOrder } from "../src/lib/orders";
import { billableOrders, createPartnerInvoice, getPartnerInvoice } from "../src/lib/partner-invoices";
import { intakeSchema, orderCreateSchema, partnerInvoiceSchema } from "../src/lib/validation";
import { groupInvoiceOrders } from "../src/lib/partner-invoice-groups";
import { renderPartnerInvoicePdf } from "../src/lib/partner-invoice-pdf";
import { PDFDocument } from "pdf-lib";
import type { SessionUser } from "../src/lib/auth";

async function main() {
  const url = new URL(process.env.DATABASE_URL || "");
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/buna_partner_update", "Use only the isolated local buna_partner_update test database.");
  await prisma.setting.upsert({ where: { key: "whatsapp.enabled" }, create: { key: "whatsapp.enabled", value: "false" }, update: { value: "false" } });
  const suffix = randomUUID();
  const user = await prisma.user.create({ data: { name: "Test owner", email: `${suffix}@test.invalid`, passwordHash: "unused", role: "OWNER" } });
  const actor: SessionUser = { ...user, role: "OWNER", partnerName: null };
  const partner = await prisma.partner.create({ data: { code: `P-${suffix}`, name: "Partner test" } });
  const other = await prisma.partner.create({ data: { code: `X-${suffix}`, name: "Partner lain" } });
  const hotel = await prisma.partnerServiceCategory.create({ data: { partnerId: partner.id, name: "Hotel" } });
  const restaurant = await prisma.partnerServiceCategory.create({ data: { partnerId: partner.id, name: "Restaurant" } });
  const foreign = await prisma.partnerServiceCategory.create({ data: { partnerId: other.id, name: "Hotel" } });
  await prisma.partnerItemType.createMany({ data: ["Sprei", "Taplak", "Handuk"].map((name) => ({ name, partnerId: partner.id })) });
  const service = await prisma.service.create({ data: { code: `S-${suffix}`, name: "Cuci linen", unit: "KG", price: 10_000 } });
  await prisma.partnerServicePrice.create({ data: { partnerId: partner.id, serviceId: service.id, price: 8_000 } });
  const intakeInput = intakeSchema.parse({ partnerId: partner.id, receivedAt: "2026-10-15T08:00:00+07:00", items: [
    { itemName: "Sprei", quantity: 100, unit: "PCS", weightKg: 30 },
    { itemName: "Taplak", quantity: 50, unit: "PCS", weightKg: 20 },
    { itemName: "Handuk", quantity: 10, unit: "PAIR", weightKg: 5 },
  ] });
  await assert.rejects(createIntake({ ...intakeInput, partnerId: other.id }, actor), /jenis barang/);
  const intake = await createIntake(intakeInput, actor);
  const batch = await getIntakeBatch(intake.id);
  assert(batch);
  const sprei = batch.batch.items.find((i) => i.itemName === "Sprei")!;
  const taplak = batch.batch.items.find((i) => i.itemName === "Taplak")!;
  const handuk = batch.batch.items.find((i) => i.itemName === "Handuk")!;
  const orderInput = (ids: string[], categoryId = hotel.id) => orderCreateSchema.parse({
    type: "PARTNER", partnerId: partner.id, intakeBatchId: intake.id, serviceCategoryId: categoryId, intakeItemIds: ids, sendNotification: false,
    items: [{ serviceId: service.id, serviceName: "Browser name", serviceUnit: "KG", quantity: 30, unitPrice: 1, weightKg: 30 }],
  });
  await assert.rejects(createOrder(orderInput([sprei.id], foreign.id), actor), /Kategori layanan/);
  await assert.rejects(createOrder(orderInput([]), actor), /Pilih minimal/);
  await assert.rejects(createOrder(orderInput([sprei.id, sprei.id]), actor), /duplikasi/);
  await assert.rejects(createOrder(orderInput(["foreign-item"]), actor), /Sebagian barang/);
  const hotelOrder = await createOrder(orderInput([sprei.id]), actor);
  assert.equal(hotelOrder.order.serviceCategoryName, "Hotel");
  assert.equal(hotelOrder.order.items[0].weightKg, 30);
  assert.equal(hotelOrder.order.items[0].unitPrice, 8_000);
  assert.equal(hotelOrder.order.intakeItems[0].quantity, 100);
  await assert.rejects(createOrder(orderInput([sprei.id]), actor), /Sebagian barang/);
  const restaurantOrder = await createOrder(orderInput([taplak.id], restaurant.id), actor);
  const concurrent = await Promise.allSettled([createOrder(orderInput([handuk.id]), actor), createOrder(orderInput([handuk.id]), actor)]);
  assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1, "Only one concurrent claim succeeds");
  assert.equal(await prisma.order.count({ where: { intakeBatchId: intake.id } }), 3, "Failed claims must roll back the entire order");
  const from = new Date("2026-10-01T00:00:00+07:00");
  const to = new Date("2026-10-31T23:59:59+07:00");
  assert.equal((await billableOrders(partner.id, from, to)).length, 3, "Invoice period follows intake date, not new order date");
  await assert.rejects(createPartnerInvoice(partnerInvoiceSchema.parse({ partnerId: partner.id, periodStart: "2025-01-01", periodEnd: "2025-01-31", orderIds: [hotelOrder.order.id] }), actor), /Tidak ada pesanan|Sebagian pesanan/);
  const invoice = await createPartnerInvoice(partnerInvoiceSchema.parse({ partnerId: partner.id, periodStart: from, periodEnd: to, orderIds: [hotelOrder.order.id, restaurantOrder.order.id] }), actor);
  const detail = await getPartnerInvoice(invoice.id);
  assert(detail);
  assert.equal(groupInvoiceOrders(detail.orders).length, 2);
  assert.equal(groupInvoiceOrders(detail.orders).reduce((sum, g) => sum + g.subtotal, 0), detail.invoice.subtotal);
  await prisma.partnerServiceCategory.update({ where: { id: hotel.id }, data: { name: "Renamed hotel" } });
  assert.equal((await getPartnerInvoice(invoice.id))!.orders[0].serviceCategoryName, "Hotel");
  const pdf = await renderPartnerInvoicePdf({ detail, statusLabel: "Belum lunas", business: { name: "Buna", address: "", phone: "", email: "", accentColor: "#1d68d8", paymentInfo: "", terms: "", footer: "", logoUrl: "", showLogo: false } });
  assert((await PDFDocument.load(pdf)).getPageCount() >= 1);
  const remaining = await billableOrders(partner.id, from, to);
  assert.equal(remaining.length, 1, "Invoiced categories cannot be billed again");
  // Also verify selecting just one category works.
  const singleInvoice = await createPartnerInvoice(partnerInvoiceSchema.parse({ partnerId: partner.id, periodStart: from, periodEnd: to, orderIds: [remaining[0].id] }), actor);
  assert.equal(groupInvoiceOrders((await getPartnerInvoice(singleInvoice.id))!.orders).length, 1);
  console.log("PASS: partner scope, whole-line selection, duplicate/concurrent claims, rollback, authoritative pricing, weight, intake periods, category invoices, frozen snapshots and PDF.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
