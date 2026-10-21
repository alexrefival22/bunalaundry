-- Index komposit untuk query daftar partner yang selalu memfilter partner lalu
-- mengurutkan/filter berdasarkan tanggal. Index tunggal lama tetap dipertahankan
-- karena masih dipakai query lintas partner.

-- CreateIndex
CREATE INDEX "Order_partnerId_receivedAt_idx" ON "Order"("partnerId", "receivedAt");

-- CreateIndex
CREATE INDEX "PartnerInvoice_partnerId_issuedAt_idx" ON "PartnerInvoice"("partnerId", "issuedAt");

-- CreateIndex
CREATE INDEX "Payment_partnerInvoiceId_paidAt_idx" ON "Payment"("partnerInvoiceId", "paidAt");

-- CreateIndex
CREATE INDEX "IntakeBatch_partnerId_receivedAt_idx" ON "IntakeBatch"("partnerId", "receivedAt");

-- CreateIndex
CREATE INDEX "DispatchBatch_partnerId_dispatchedAt_idx" ON "DispatchBatch"("partnerId", "dispatchedAt");

-- CreateIndex
CREATE INDEX "ReconciliationAdjustment_partnerId_createdAt_idx" ON "ReconciliationAdjustment"("partnerId", "createdAt");
