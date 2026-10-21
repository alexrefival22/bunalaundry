import { ApiError, assertSameOrigin, getIp, handle, ok, requireApiUser } from "@/lib/api";
import { getIntakeBatch, markIntakeProcessing } from "@/lib/partner-ops";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const { id } = await ctx.params;
    const detail = await getIntakeBatch(id);
    if (!detail) throw new ApiError(404, "Batch intake tidak ditemukan.");
    return ok(detail);
  });
}

/** Tandai batch mulai dikerjakan (RECEIVED → PROCESSING). */
export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await markIntakeProcessing(id, user, { ip: getIp(request) }));
  });
}