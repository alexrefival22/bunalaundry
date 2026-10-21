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
import { changeOrderStatus, getOrder } from "@/lib/orders";
import { orderStatusSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("orders.status");
    assertSameOrigin(request);
    const { id } = await ctx.params;

    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, orderStatusSchema);
    return ok(await changeOrderStatus(id, body, user, { ip: getIp(request) }));
  });
}
