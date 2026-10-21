-- Berat timbangan per baris item pesanan supaya berat dari intake partner ikut
-- terbawa ke pesanan dan baris invoice. Nullable: pesanan lama tidak menimbang.
ALTER TABLE "OrderItem" ADD COLUMN "weightKg" DOUBLE PRECISION;

-- Jenis diskon invoice partner (nominal atau persen). `discount` tetap menyimpan
-- nominal rupiah hasil hitung, sedangkan `discountValue` menyimpan nilai mentah
-- yang diisi operator (persen atau rupiah) agar dokumen bisa menampilkan "10%".
ALTER TABLE "PartnerInvoice" ADD COLUMN "discountType" TEXT;
ALTER TABLE "PartnerInvoice" ADD COLUMN "discountValue" INTEGER NOT NULL DEFAULT 0;
