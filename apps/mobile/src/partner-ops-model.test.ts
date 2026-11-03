import { describe, expect, it } from "vitest";
import { adjustmentPayload, emptyOpsItem, intakeOrderPrefill, opsDate, opsItemPayload, outstandingDrafts, type OpsLine } from "./partner-ops-model";
const line: OpsLine = { key: "category|sprei|pcs", categoryId: "cat-1", itemName: "Sprei", unit: "PCS", intakeQty: 10,
  dispatchedQty: 3, adjustedQty: -1, outstandingQty: 6, weightKg: 3.75 };
describe("partner operations mobile contracts", () => {
  it("keeps intake weight, condition, note and category without silently coercing decimals", () => {
    const draft = { ...emptyOpsItem(), categoryId: "cat-1", itemName: " Sprei ", quantity: "6,5", weightKg: "3,75", condition: " Basah ", note: " Pisahkan " };
    expect(opsItemPayload([draft], true)).toEqual([{ categoryId: "cat-1", itemName: "Sprei", quantity: 6.5, unit: "PCS", note: "Pisahkan", weightKg: 3.75, condition: "Basah" }]);
    expect(opsItemPayload([draft], false)[0]).not.toHaveProperty("weightKg");
    expect(opsItemPayload([draft], false)[0]).not.toHaveProperty("condition");
  });
  it("keeps missing weight null and actual zero weight zero", () => {
    const draft = { ...emptyOpsItem(), itemName: "Sprei", quantity: "2" };
    expect(opsItemPayload([draft], true)[0].weightKg).toBeNull();
    expect(opsItemPayload([{ ...draft, weightKg: "0" }], true)[0].weightKg).toBe(0);
  });
  it.each(["", "0", "-1", "NaN", "1000001"])("rejects invalid quantity %s", quantity => {
    expect(() => opsItemPayload([{ ...emptyOpsItem(), itemName: "Sprei", quantity }], true)).toThrow();
  });
  it("does not drop category identities or allow dispatched lines into checkout prefill", () => {
    const complete = { ...line, key: "other", outstandingQty: 0 };
    expect(outstandingDrafts([line, complete])).toHaveLength(1);
    expect(outstandingDrafts([line])[0]).toMatchObject({ categoryId: "cat-1", quantity: "6", itemName: "Sprei", unit: "PCS" });
    expect(intakeOrderPrefill({ id: "batch-1", partnerId: "partner-1", receiptNo: "IN-1" }, [line, complete])).toEqual({
      partnerId: "partner-1", intakeBatchId: "batch-1", intakeBatchNo: "IN-1",
      items: [{ categoryId: "cat-1", itemName: "Sprei", quantity: 6, unit: "PCS", weightKg: 3.75 }],
    });
  });
  it("interprets input in WIB regardless of device timezone and rejects calendar normalization", () => {
    expect(opsDate("2026-11-03T10:30")).toBe("2026-11-03T03:30:00.000Z");
    expect(() => opsDate("2026-02-31T10:30")).toThrow();
    expect(() => opsDate("2026-11-03")).toThrow();
  });
  it("preserves signed reconciliation and requires a reason", () => {
    const input = { partnerId: "partner-1", intakeBatchId: "batch-1", line, quantity: "-1,5", reason: " Rusak " };
    expect(adjustmentPayload(input)).toEqual({ partnerId: "partner-1", intakeBatchId: "batch-1", categoryId: "cat-1", itemName: "Sprei", quantity: -1.5, reason: "Rusak" });
    expect(() => adjustmentPayload({ ...input, quantity: "0" })).toThrow();
    expect(() => adjustmentPayload({ ...input, reason: "a" })).toThrow();
  });
});
