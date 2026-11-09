import { describe, expect, it } from "vitest";
import { intakeEditPolicy, intakeRevision, type IntakeEditState } from "./intake-edit";

const batch: IntakeEditState = { status: "RECEIVED", orders: [], dispatches: [], adjustments: [], items: [{ orderId: null, legacyReserved: false }] };
describe("intake edit/delete", () => {
  it("allows full edit/delete for an unused received batch", () => {
    expect(intakeEditPolicy(batch)).toMatchObject({ canEditItems: true, canDelete: true });
  });
  for (const relation of ["orders", "dispatches", "adjustments"] as const) {
    it(`locks structure and deletion when ${relation} exist`, () => {
      expect(intakeEditPolicy({ ...batch, [relation]: [{}] })).toMatchObject({ canEditItems: false, canDelete: false });
    });
  }
  it("protects legacy reservations and item allocations", () => {
    expect(intakeEditPolicy({ ...batch, items: [{ legacyReserved: true }] }).canDelete).toBe(false);
    expect(intakeEditPolicy({ ...batch, items: [{ orderId: "order" }] }).canEditItems).toBe(false);
  });
  it("protects in-progress/completed batches", () => {
    for (const status of ["PROCESSING", "PARTIALLY_DISPATCHED", "DISPATCHED"]) {
      expect(intakeEditPolicy({ ...batch, status }).canDelete).toBe(false);
    }
  });
  it("detects concurrent metadata and relation changes", () => {
    expect(intakeRevision(batch)).toBe(intakeRevision({ ...batch }));
    expect(intakeRevision(batch)).not.toBe(intakeRevision({ ...batch, notes: "changed" }));
    expect(intakeRevision(batch)).not.toBe(intakeRevision({ ...batch, orders: [{ id: "new" }] }));
  });
});
