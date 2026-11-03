import { handle, ok, requireApiUser } from "@/lib/api";
import { opsSummary } from "@/lib/partner-ops";

/** Native and web use the same operational summary; no duplicate calculations. */
export async function GET() {
  return handle(async () => {
    await requireApiUser("partner.ops");
    return ok(await opsSummary());
  });
}
