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
import { getOrder, updateOrder } from "@/lib/orders";
import { deleteOrder } from "@/lib/order-delete";
import { orderUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("orders.view");
    const { id } = await ctx.params;
    const order = await getOrder(id);
    if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, order.partnerId);
    return ok(order);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("orders.edit");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const existing = await getOrder(id);
    if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
    assertPartnerScope(user, existing.partnerId);

    const body = await parseBody(request, orderUpdateSchema);
    return ok(await updateOrder(id, body, user, { ip: getIp(request) }));
  });
}

/**
 * Hapus permanen. Hanya Owner dan hanya untuk pesanan CANCELLED tanpa
 * pembayaran/invoice — aturan lengkap ada di src/lib/order-delete.ts.
 */
export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("orders.delete");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const result = await deleteOrder(id);
    return ok(result);
  });
}
