-- Snapshot dokumen invoice partner: identitas bisnis, data partner, dan baris
-- pesanan dibekukan saat invoice terbit supaya unduhan ulang (termasuk setelah
-- VOID melepas baris pesanan) tetap sama. Nullable: invoice lama tetap
-- memakai relasi live sebagai cadangan.

-- AlterTable
ALTER TABLE "PartnerInvoice" ADD COLUMN "snapshot" TEXT;
