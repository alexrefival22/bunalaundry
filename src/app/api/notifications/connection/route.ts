import { handle, ok, requireApiUser } from "@/lib/api";
import { gatewayConnection } from "@/lib/whatsapp-gateway";

export async function GET() {
  return handle(async () => {
    await requireApiUser("settings.manage");
    return ok({ state: await gatewayConnection() });
  });
}
