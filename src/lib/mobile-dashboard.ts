import { ApiError } from "./api";
import { can } from "./constants";
import { dashboardStats } from "./stats";
import { buildReport } from "./reports";

/** Same source and WIB definitions as the web dashboard; no settings or credentials. */
export async function mobileDashboard(role: string) {
  if (role === "PARTNER" || !can(role, "dashboard.view"))
    throw new ApiError(403, "Anda tidak memiliki akses dashboard internal.");
  const [stats, report] = await Promise.all([
    dashboardStats(),
    can(role, "reports.view") ? buildReport() : Promise.resolve(null),
  ]);
  return { stats, report };
}
