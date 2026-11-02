import { handle, ok, requireApiUser } from "@/lib/api";
import { ROLE_PERMISSIONS } from "@/lib/constants";

export async function GET() {
  return handle(async () => {
    const user = await requireApiUser();
    const response = ok({ ...user, permissions: ROLE_PERMISSIONS[user.role] });
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
}
