import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ stats: vi.fn(), report: vi.fn() }));
vi.mock("./stats", () => ({ dashboardStats: mocks.stats }));
vi.mock("./reports", () => ({ buildReport: mocks.report }));
vi.mock("./api", () => ({ ApiError: class extends Error { constructor(public status: number, message: string) { super(message); } } }));
import { mobileDashboard } from "./mobile-dashboard";
beforeEach(() => { vi.clearAllMocks(); });
describe("mobile dashboard authorization and canonical data", () => {
  it("reuses exact canonical dashboard/report values without deriving revenue from order totals", async () => {
    const stats = { today: { revenue: 12000, refunds: 2000 }, outstanding: { total: 9000 } };
    const report = { kpi: { revenue: 18000, netRevenue: 13000, profit: -1000 } };
    mocks.stats.mockResolvedValue(stats); mocks.report.mockResolvedValue(report);
    const result = await mobileDashboard("OWNER");
    expect(result.stats).toBe(stats); expect(result.report).toBe(report);
    expect(mocks.stats).toHaveBeenCalledOnce(); expect(mocks.report).toHaveBeenCalledOnce();
  });
  it("does not fetch report financial details for an operator", async () => {
    const stats = { today: { revenue: 12000 } }; mocks.stats.mockResolvedValue(stats);
    expect(await mobileDashboard("OPERATOR")).toEqual({ stats, report: null });
    expect(mocks.report).not.toHaveBeenCalled();
  });
  it.each(["PARTNER", "UNKNOWN", ""])("refuses global internal dashboard for %s before any reads", async role => {
    await expect(mobileDashboard(role)).rejects.toMatchObject({ status: 403 });
    expect(mocks.stats).not.toHaveBeenCalled(); expect(mocks.report).not.toHaveBeenCalled();
  });
});
