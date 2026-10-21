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
import { addOrderPayment, getOrder } from "@/lib/orders";
import { paymentSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("payments.create");
    assertSameOrigin(request);
    const { id } = await ctx.params;

    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, paymentSchema);
    return ok(await addOrderPayment(id, body, user, { ip: getIp(request) }), 201);
  });
}
