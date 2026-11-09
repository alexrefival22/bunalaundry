import { z } from "zod";
import { ApiError, assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { can } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({
  kind: z.enum(["item", "category"]),
  id: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(140),
  active: z.boolean().default(true),
});

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser();
    if (!["partners.manage", "partner.ops", "orders.create"].some((p) => can(user.role, p as "partners.manage" | "partner.ops" | "orders.create"))) throw new ApiError(403, "Akses ditolak.");
    const { id } = await ctx.params;
    const partner = await prisma.partner.findUnique({ where: { id }, select: {
      itemTypes: { orderBy: { name: "asc" } }, serviceCategories: { orderBy: { name: "asc" } },
    } });
    if (!partner) throw new ApiError(404, "Partner tidak ditemukan.");
    return ok(partner);
  });
}

export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partners.manage");
    assertSameOrigin(request);
    const { id: partnerId } = await ctx.params;
    const body = await parseBody(request, schema);
    const partner = await prisma.partner.findUnique({ where: { id: partnerId } });
    if (!partner) throw new ApiError(404, "Partner tidak ditemukan.");
    const row = await prisma.$transaction(async (tx) => {
      // Serialize catalog edits per partner, including case-insensitive duplicates.
      await tx.$queryRaw`SELECT id FROM "Partner" WHERE id = ${partnerId} FOR UPDATE`;
      const rows = body.kind === "item" ? await tx.partnerItemType.findMany({ where: { partnerId } }) : await tx.partnerServiceCategory.findMany({ where: { partnerId } });
      if (body.id && !rows.some((row) => row.id === body.id)) throw new ApiError(404, "Data partner tidak ditemukan.");
      if (rows.some((row) => row.id !== body.id && row.name.toLowerCase() === body.name.toLowerCase())) throw new ApiError(409, "Nama sudah terdaftar pada partner ini.");
      const data = { name: body.name, active: body.active };
      if (body.kind === "item") return body.id ? tx.partnerItemType.update({ where: { id: body.id }, data }) : tx.partnerItemType.create({ data: { ...data, partnerId } });
      return body.id ? tx.partnerServiceCategory.update({ where: { id: body.id }, data }) : tx.partnerServiceCategory.create({ data: { ...data, partnerId } });
    });
    await writeAudit({ user, action: "partner.catalog.save", entity: body.kind === "item" ? "PartnerItemType" : "PartnerServiceCategory", entityId: row.id, after: { partnerId, name: row.name, active: row.active }, ip: getIp(request) });
    return ok(row);
  });
}
