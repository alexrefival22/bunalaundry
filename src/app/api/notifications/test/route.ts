import { assertSameOrigin, getIp, handle, ok, parseBody, rateLimit, requireApiUser } from "@/lib/api";
import { sendWhatsapp } from "@/lib/whatsapp";
import { whatsappTestSchema } from "@/lib/validation";

/** Kirim pesan uji. Tetap menghormati mode simulasi & status aktif di Pengaturan. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("whatsapp.send");
    assertSameOrigin(request);
    rateLimit(`whatsapp-test:${user.id}`, 5, 60_000);
    const body = await parseBody(request, whatsappTestSchema);

    const result = await sendWhatsapp({
      to: body.to,
      message: body.message,
      event: "TEST",
      userId: user.id,
      dedupeKey: `test:${user.id}:${Date.now()}`,
      force: true,
    });

    return ok({ result, ip: getIp(request) });
  });
}
