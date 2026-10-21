import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteTarget, updateTarget } from "@/lib/targets";
import { targetUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("targets.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, targetUpdateSchema);
    return ok(await updateTarget(id, body.amount, body.note, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("targets.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteTarget(id, user, { ip: getIp(request) }));
  });
}
