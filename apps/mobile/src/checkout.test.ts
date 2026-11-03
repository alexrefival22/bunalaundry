import { describe, expect, it } from "vitest";
import { checkoutDiscount, notificationFeedback } from "./checkout";
import { computeOrderTotals } from "./pricing";
const items = [{ serviceName: "Cuci", serviceUnit: "KG", quantity: 3, unitPrice: 7500 }];
describe("checkout discount", () => {
  it("uses canonical rounding and keeps amount aligned with the backend", () => {
    const percent = checkoutDiscount("PERCENT", "15", "Promo", 22500);
    expect(computeOrderTotals({ items, discount: percent.value }).total).toBe(19125);
    const fixed = checkoutDiscount("FIXED", "2000", "Promo", 22500);
    expect(computeOrderTotals({ items, discount: fixed.value }).total).toBe(20500);
  });
  it.each([["PERCENT", "101"], ["PERCENT", "2.5"], ["FIXED", "22501"], ["FIXED", "NaN"], ["FIXED", "-1"], ["FIXED", ""]])("rejects invalid %s/%s before a financial write", (type, value) => {
    expect(checkoutDiscount(type, value, "", 22500).error).toBeTruthy();
  });
  it("removes a previously entered discount when disabled", () => {
    expect(checkoutDiscount("", "100000", "old", 22500)).toEqual({});
  });
});
describe("notification feedback", () => {
  it("distinguishes simulation, queue and actual delivery", () => {
    expect(notificationFeedback({ status: "SIMULATED" }, true)).toContain("simulasi");
    expect(notificationFeedback({ status: "QUEUED" }, true)).toContain("antrean");
    expect(notificationFeedback({ status: "SENT" }, true)).toContain("terkirim");
    expect(notificationFeedback(undefined, true)).toContain("belum ada konfirmasi");
    expect(notificationFeedback({ status: "FAILED" }, false)).toBe("");
  });
});
