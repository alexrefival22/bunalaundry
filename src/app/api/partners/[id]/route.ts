import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { setPartnerStatus, updatePartner } from "@/lib/partners";
import { partnerUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partners.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, partnerUpdateSchema);

    // Hanya `status` yang dikirim → perlakukan sebagai toggle aktif/nonaktif.
    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.status === "string") {
      return ok(await setPartnerStatus(id, body.status, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updatePartner(id, body, user, { ip: getIp(request) }));
  });
}
