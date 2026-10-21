import {
  ApiError,
  assertPartnerScope,
  assertSameOrigin,
  getIp,
  handle,
  ok,
  parseBody,
  requireApiUser,
} from "@/lib/api";
import { issueInvoice } from "@/lib/invoices";
import { getOrder } from "@/lib/orders";
import { invoiceIssueSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Terbitkan invoice/nota untuk sebuah pesanan (idempoten per pesanan). */
export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("invoices.view");
    assertSameOrigin(request);
    if (user.role === "PARTNER") {
      throw new ApiError(403, "Partner tidak dapat menerbitkan invoice.");
    }

    const { id } = await ctx.params;
    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, invoiceIssueSchema);
    const result = await issueInvoice(
      id,
      user,
      { sendNotification: body.sendNotification, notes: body.notes ?? null },
      { ip: getIp(request) },
    );

    return ok(
      {
        invoiceId: result.invoice.id,
        invoiceNo: result.invoice.invoiceNo,
        notification: result.notification,
      },
      201,
    );
  });
}
