import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createOrder, listOrders } from "@/lib/orders";
import { orderSummary, orderWhere } from "@/lib/order-query";
import { orderCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("orders.view");
    const params = new URL(request.url).searchParams;
    const partnerId = user.role === "PARTNER" ? (user.partnerId ?? "__none__") : null;
    const page = intParam(params.get("page"), 1, 1);
    const pageSize = intParam(params.get("pageSize"), 20, 1, 100);

    const filters = {
      q: params.get("q"),
      status: params.get("status"),
      paymentStatus: params.get("paymentStatus"),
      type: params.get("type"),
      partnerId,
    };

    const [result, summary] = await Promise.all([
      listOrders(orderWhere(filters), { take: pageSize, skip: (page - 1) * pageSize }),
      params.get("summary") === "1" ? orderSummary(partnerId) : Promise.resolve(undefined),
    ]);

    return ok({
      rows: result.rows,
      total: result.count,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(result.count / pageSize)),
      summary,
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("orders.create");
    assertSameOrigin(request);
    const body = await parseBody(request, orderCreateSchema);
    const result = await createOrder(body, user, { ip: getIp(request) });
    return ok(result, 201);
  });
}
