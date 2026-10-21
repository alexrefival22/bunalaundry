import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { deleteCustomer, getCustomer, setCustomerActive, updateCustomer } from "@/lib/customers";
import { customerUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("customers.view");
    const { id } = await ctx.params;
    const customer = await getCustomer(id);
    if (!customer) throw new ApiError(404, "Pelanggan tidak ditemukan.");
    return ok(customer);
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("customers.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, customerUpdateSchema);

    // Hanya `active` yang dikirim → perlakukan sebagai toggle status.
    const keys = Object.keys(body).filter((key) => body[key as keyof typeof body] !== undefined);
    if (keys.length === 1 && typeof body.active === "boolean") {
      return ok(await setCustomerActive(id, body.active, user, { ip: getIp(request) }));
    }
    if (keys.length === 0) throw new ApiError(422, "Tidak ada perubahan yang dikirim.");

    return ok(await updateCustomer(id, body, user, { ip: getIp(request) }));
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("customers.manage");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    return ok(await deleteCustomer(id, user, { ip: getIp(request) }));
  });
}