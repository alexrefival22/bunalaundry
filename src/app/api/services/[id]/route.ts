import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteService, getService, setServiceActive, updateService } from "@/lib/services";
import { serviceUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("services.view");
    const { id } = await ctx.params;
    const service = await getService(id);
    if (!service) throw new ApiError(404, "Layanan tidak ditemukan.");
    return ok(service);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, serviceUpdateSchema);

    // Hanya `active` yang dikirim → perlakukan sebagai toggle status.
    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.active === "boolean") {
      return ok(await setServiceActive(id, body.active, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updateService(id, body, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteService(id, user, { ip: getIp(request) }));
  });
}
