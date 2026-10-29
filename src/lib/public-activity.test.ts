import { describe, expect, it } from "vitest";
import { anonymizeActivity } from "./public-activity";

const orders = (count = 5) => Array.from({ length: count }, (_, index) => ({ customerId: `private-${index}`, status: "WASHING", items: [{ quantity: 3.21, serviceUnit: "KG", service: { category: "Cuci" } }] }));
describe("public activity privacy boundary", () => {
  it("suppresses low-volume and repeated-customer groups", () => {
    expect(anonymizeActivity(orders(4))).toEqual([]);
    expect(anonymizeActivity(orders(20).map((o) => ({ ...o, customerId: "same-person" })))).toEqual([]);
  });
  it("returns only allowlisted anonymous aggregate fields", () => {
    const input = orders().map((o) => ({ ...o, name: "Secret Name", invoice: "INV-PRIVATE", id: "internal", phone: "081234" }));
    expect(anonymizeActivity(input)).toEqual([{ service: "Cuci", quantity: "≤5 kg", status: "Sedang dicuci" }]);
    expect(JSON.stringify(anonymizeActivity(input))).not.toMatch(/private|Secret|INV|081234|3\.21|internal/);
  });
  it("does not pool the threshold across different quantity/status groups", () => {
    const input = orders(); input[0].items[0].quantity = 9;
    expect(anonymizeActivity(input)).toEqual([]);
    expect(anonymizeActivity(orders().map((o) => ({ ...o, status: "CANCELLED" })))).toEqual([]);
  });
  it("excludes unknown categories, units and unlinked customers", () => {
    expect(anonymizeActivity(orders().map((o) => ({ ...o, customerId: null })))).toEqual([]);
    const input = orders(); input.forEach((o) => { o.items[0].service.category = "Laundry for Secret Name"; });
    expect(anonymizeActivity(input)).toEqual([]);
  });
});
