import { assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { deleteExpense } from "@/lib/expenses";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("expenses.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteExpense(id, user, { ip: getIp(request) }));
  });
}
