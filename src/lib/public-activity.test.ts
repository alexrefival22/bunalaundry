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
  it("excludes unknown categories and units", () => {
    expect(anonymizeActivity(orders().map((o) => ({ ...o, items: [{ quantity: 3, serviceUnit: "KG", service: { category: "Nope" } }] })))).toEqual([]);
    const input = orders(); input.forEach((o) => { o.items[0].service.category = "Laundry for Secret Name"; });
    expect(anonymizeActivity(input)).toEqual([]);
  });
});

describe("anonymous orders in public activity", () => {
  const anon = (count = 5) => Array.from({ length: count }, () => ({ customerId: null, status: "READY", items: [{ quantity: 4, serviceUnit: "KG", service: { category: "Cuci" } }] }));
  it("includes anonymous orders once k threshold met (pseudonym identities)", () => {
    expect(anonymizeActivity(anon(5))).toEqual([{ service: "Cuci", quantity: "≤5 kg", status: "Siap diambil" }]);
    expect(anonymizeActivity(anon(4))).toEqual([]);
  });
  it("never leaks personal fields from anonymous orders", () => {
    const input = anon(5).map((o, i) => ({ ...o, name: `Walk-in ${i}`, phone: "0812" }));
    const out = JSON.stringify(anonymizeActivity(input));
    expect(out).not.toMatch(/Walk-in|0812/);
  });
  it("counts anonymous orders as distinct identities, not pooled with customers", () => {
    // 4 anon + 1 identified = 5 distinct identities -> reaches the threshold,
    // but removing any single identity must drop below it.
    const one = { status: "READY", items: [{ quantity: 4, serviceUnit: "KG", service: { category: "Cuci" } }] };
    expect(anonymizeActivity([...anon(4), { customerId: "p1", ...one }])).toEqual([{ service: "Cuci", quantity: "≤5 kg", status: "Siap diambil" }]);
    expect(anonymizeActivity([...anon(3), { customerId: "p1", ...one }])).toEqual([]);
    // Duplicate anonymous counts are impossible: each null order is its own identity.
    expect(anonymizeActivity(anon(2).concat(anon(2)))).toEqual([]);
  });
});
