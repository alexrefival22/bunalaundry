import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createCustomer, listCustomers } from "@/lib/customers";
import { customerSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("customers.view");
    const params = new URL(request.url).searchParams;
    const result = await listCustomers({
      q: params.get("q"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("customers.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, customerSchema);
    const customer = await createCustomer(body, user, { ip: getIp(request) });
    return ok(customer, 201);
  });
}