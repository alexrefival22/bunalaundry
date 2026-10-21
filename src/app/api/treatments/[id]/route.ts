import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteTreatment, setTreatmentActive, updateTreatment } from "@/lib/services";
import { prisma } from "@/lib/db";
import { treatmentUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("services.view");
    const { id } = await ctx.params;
    const treatment = await prisma.treatment.findUnique({
      where: { id },
      include: { _count: { select: { orderItemTreatments: true } } },
    });
    if (!treatment) throw new ApiError(404, "Treatment tidak ditemukan.");
    return ok(treatment);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, treatmentUpdateSchema);

    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.active === "boolean") {
      return ok(await setTreatmentActive(id, body.active, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updateTreatment(id, body, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteTreatment(id, user, { ip: getIp(request) }));
  });
}
