import { assertSameOrigin, getIp, handle, ok } from "@/lib/api";
import { destroySession, getCurrentUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";

export async function POST(request: Request) {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await getCurrentUser();
    await destroySession();
    if (user) {
      await writeAudit({ user, action: "LOGOUT", entity: "User", entityId: user.id, ip: getIp(request) });
    }
    return ok({ loggedOut: true });
  });
}