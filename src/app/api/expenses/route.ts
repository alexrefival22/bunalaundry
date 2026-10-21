import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createExpense, listExpenses } from "@/lib/expenses";
import { expenseSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("expenses.manage");
    const params = new URL(request.url).searchParams;
    const result = await listExpenses({
      q: params.get("q"),
      category: params.get("category"),
      month: params.get("month"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("expenses.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, expenseSchema);
    return ok(await createExpense(body, user, { ip: getIp(request) }), 201);
  });
}
