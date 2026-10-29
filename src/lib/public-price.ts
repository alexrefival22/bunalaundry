import { priceItem } from "./pricing";

// Public calculator limits are UI bounds, not new order/business restrictions.
export const CALCULATOR_MAX_QUANTITY = 100;
export function quantityRules(unit: string) {
  const fractional = unit === "KG" || unit === "METER";
  return { min: fractional ? 0.01 : 1, step: fractional ? 0.01 : 1, sliderStep: fractional ? 0.5 : 1, max: CALCULATOR_MAX_QUANTITY };
}
export function estimateService(service: { name: string; unit: string; price: number }, quantity: number): number | null {
  const rules = quantityRules(service.unit);
  if (!["KG", "PCS", "PAIR", "SET", "METER"].includes(service.unit) ||
    !Number.isSafeInteger(service.price) || service.price < 0 || !Number.isFinite(quantity) ||
    quantity < rules.min || quantity > rules.max ||
    (rules.step === 1 && !Number.isInteger(quantity))) return null;
  return priceItem({ serviceName: service.name, serviceUnit: service.unit, unitPrice: service.price, quantity }).lineTotal;
}
