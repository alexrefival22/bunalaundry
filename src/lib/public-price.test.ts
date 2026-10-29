import { describe, expect, it } from "vitest";
import { estimateService, quantityRules } from "./public-price";

const service = { name: "Cuci", unit: "KG", price: 7000 };
describe("public price estimate", () => {
  it("uses actual catalog prices and order line rounding", () => {
    expect(estimateService(service, 2.5)).toBe(17500);
    expect(estimateService({ ...service, price: 1234 }, 1.23)).toBe(1518);
    expect(estimateService({ ...service, price: 0 }, 1)).toBe(0);
  });
  it("rejects missing/invalid values and excessive quantities", () => {
    for (const value of [NaN, Infinity, -1, 0, 101]) expect(estimateService(service, value)).toBeNull();
    for (const price of [NaN, Infinity, -1, 0.5]) expect(estimateService({ ...service, price }, 1)).toBeNull();
    expect(estimateService({ ...service, unit: "UNKNOWN" }, 1)).toBeNull();
  });
  it("supports decimal meters/kg and integer count units", () => {
    expect(estimateService({ ...service, unit: "METER" }, 0.5)).toBe(3500);
    for (const unit of ["PCS", "SET", "PAIR"]) {
      expect(estimateService({ ...service, unit }, 1.5)).toBeNull();
      expect(estimateService({ ...service, unit }, 3)).toBe(21000);
      expect(quantityRules(unit).step).toBe(1);
    }
  });
});
