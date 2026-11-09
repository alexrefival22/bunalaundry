import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { getIntakeBatch, markIntakeProcessing } from "@/lib/partner-ops";

import { deleteIntake, intakeDeleteSchema, intakeMutationState, intakeUpdateSchema, updateIntake } from "@/lib/intake-mutations";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const { id } = await ctx.params;
    const detail = await getIntakeBatch(id);
    if (!detail) throw new ApiError(404, "Batch intake tidak ditemukan.");
    return ok({ ...detail, edit: await intakeMutationState(id) });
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
export async function PUT(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, intakeUpdateSchema);
    return ok(await updateIntake(id, body, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partners.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, intakeDeleteSchema);
    return ok(await deleteIntake(id, body.expectedRevision, user, { ip: getIp(request) }));
  });
}
