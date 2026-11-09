-- Additive migration: historical invoices and amounts are unchanged.
CREATE TABLE "PartnerItemType" (
 "id" TEXT NOT NULL, "partnerId" TEXT NOT NULL, "name" TEXT NOT NULL,
 "active" BOOLEAN NOT NULL DEFAULT true, CONSTRAINT "PartnerItemType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PartnerItemType_partnerId_name_key" ON "PartnerItemType"("partnerId", "name");
ALTER TABLE "PartnerItemType" ADD CONSTRAINT "PartnerItemType_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "PartnerServiceCategory" (
 "id" TEXT NOT NULL, "partnerId" TEXT NOT NULL, "name" TEXT NOT NULL,
 "active" BOOLEAN NOT NULL DEFAULT true, CONSTRAINT "PartnerServiceCategory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PartnerServiceCategory_partnerId_name_key" ON "PartnerServiceCategory"("partnerId", "name");
ALTER TABLE "PartnerServiceCategory" ADD CONSTRAINT "PartnerServiceCategory_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Order" ADD COLUMN "serviceCategoryId" TEXT, ADD COLUMN "serviceCategoryName" TEXT;
ALTER TABLE "Order" ADD CONSTRAINT "Order_serviceCategoryId_fkey" FOREIGN KEY ("serviceCategoryId") REFERENCES "PartnerServiceCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IntakeItem" ADD COLUMN "orderId" TEXT, ADD COLUMN "legacyReserved" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "IntakeItem_orderId_idx" ON "IntakeItem"("orderId");
ALTER TABLE "IntakeItem" ADD CONSTRAINT "IntakeItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Seed partner-specific names from existing intake history, deduplicating casing.
INSERT INTO "PartnerItemType" ("id", "partnerId", "name")
SELECT 'pit_' || md5(b."partnerId" || ':' || lower(trim(i."itemName"))), b."partnerId", min(trim(i."itemName"))
FROM "IntakeItem" i JOIN "IntakeBatch" b ON b.id = i."batchId"
WHERE length(trim(i."itemName")) > 0
GROUP BY b."partnerId", lower(trim(i."itemName"));
-- Old orders did not record individual allocations. Reserve their batch items
-- conservatively instead of guessing which order owns each item or billing twice.
UPDATE "IntakeItem" i SET "legacyReserved" = true
WHERE EXISTS (SELECT 1 FROM "Order" o WHERE o."intakeBatchId" = i."batchId" AND o.status <> 'CANCELLED');
