import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createUser, listUsers } from "@/lib/users";
import { userCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("users.manage");
    const params = new URL(request.url).searchParams;
    const result = await listUsers({
      q: params.get("q"),
      role: params.get("role"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("users.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, userCreateSchema);
    const created = await createUser(body, user, { ip: getIp(request) });
    return ok(created, 201);
  });
}
