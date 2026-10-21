import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { sendInvoiceNotification } from "@/lib/invoices";

type Ctx = { params: Promise<{ id: string }> };

/** Kirim ulang tautan invoice lewat WhatsApp (mode simulasi bila belum dikonfigurasi). */
export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("invoices.view");
    assertSameOrigin(request);
    if (user.role === "PARTNER") {
      throw new ApiError(403, "Partner tidak dapat mengirim invoice.");
    }

    const { id } = await ctx.params;
    const result = await sendInvoiceNotification(id, user, { ip: getIp(request) });
    return ok(result);
  });
}
