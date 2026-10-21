import { handle, intParam, ok, requireApiUser } from "@/lib/api";
import { listPayments, paymentSummary } from "@/lib/payments";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("payments.create");
    const params = new URL(request.url).searchParams;
    const partnerId = user.role === "PARTNER" ? (user.partnerId ?? "__none__") : null;
    const page = intParam(params.get("page"), 1, 1);
    const pageSize = intParam(params.get("pageSize"), 20, 1, 100);

    const filters = {
      q: params.get("q"),
      method: params.get("method"),
      type: params.get("type"),
      partnerId,
    };

    const [result, summary] = await Promise.all([
      listPayments({ ...filters, page, pageSize }),
      params.get("summary") === "1" ? paymentSummary(partnerId) : Promise.resolve(undefined),
    ]);

    return ok({ ...result, summary });
  });
}
