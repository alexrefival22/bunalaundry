import { handle, ok, requireApiUser } from "@/lib/api";
import { mobileDashboard } from "@/lib/mobile-dashboard";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    const user = await requireApiUser("dashboard.view");
    return ok(await mobileDashboard(user.role));
  });
}
