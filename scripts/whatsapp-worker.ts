import { processGatewayOutbox } from "../src/lib/whatsapp-outbox";
import { prisma } from "../src/lib/db";

processGatewayOutbox().then((result) => console.log(result)).catch(() => {
  console.error("WhatsApp worker gagal. Periksa database dan konfigurasi; jangan reset pesan UNKNOWN.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
