import {describe,expect,it} from "vitest";
import {revenueChart,dayLabel} from "./dashboard";
describe("revenue statistics",()=>{
  it("uses payment minus refund, preserves negative days and never derives cash from order count",()=>{
    const result=revenueChart([{dateKey:"2026-11-01",revenue:10000,refunds:2000,orders:99},{dateKey:"2026-11-02",revenue:1000,refunds:5000,orders:1}]);
    expect(result.points.map(p=>p.net)).toEqual([8000,-4000]);
    expect(result.points[0].y).toBeCloseTo(0);expect(result.points[1].y).toBeCloseTo(result.baseline);
    expect(result.points[0].height+result.points[1].height).toBeCloseTo(96);
  });
  it("keeps zero/empty periods finite with no fabricated values",()=>{
    expect(revenueChart([])).toMatchObject({empty:true,points:[],baseline:0});
    const result=revenueChart([{dateKey:"2026-11-01",revenue:0,refunds:0,orders:0}]);
    expect(result.points[0].height).toBe(0);expect(result.empty).toBe(true);
  });
  it("formats server WIB date keys without device timezone conversion",()=>{expect(dayLabel("2026-11-03")).toBe("03/11");});
});
