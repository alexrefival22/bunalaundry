import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { updateUser } from "@/lib/users";
import { userUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const actor = await requireApiUser("users.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, userUpdateSchema);
    return ok(await updateUser(id, body, actor, { ip: getIp(request) }));
  });
}
