import { describe, expect, it } from "vitest";
import { invoiceItemMeasurements } from "./invoice-measurements";

describe("invoice quantity/weight columns", () => {
  it("puts billed KG in Berat even when the old snapshot has no weightKg", () => {
    expect(invoiceItemMeasurements({ quantity: 62.65, serviceUnit: "KG" })).toEqual({ quantity: "–", weight: "62.65 KG" });
  });
  it("uses the billed quantity when a recorded weighing differs", () => {
    expect(invoiceItemMeasurements({ quantity: 62.65, serviceUnit: " kg ", weightKg: 70 })).toEqual({ quantity: "–", weight: "62.65 KG" });
  });
  it("keeps PCS/PAIR quantities and their optional weighing in separate columns", () => {
    expect(invoiceItemMeasurements({ quantity: 21, serviceUnit: "PCS" })).toEqual({ quantity: "21 PCS", weight: "–" });
    expect(invoiceItemMeasurements({ quantity: 3, serviceUnit: "pair", weightKg: 2.5 })).toEqual({ quantity: "3 PAIR", weight: "2.5 KG" });
  });
});
