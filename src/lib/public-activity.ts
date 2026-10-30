import { SERVICE_CATEGORIES } from "./constants";

export const ACTIVITY_THRESHOLD = 5;
export const ACTIVITY_STATUSES = ["QUEUED", "WASHING", "DRYING", "IRONING", "QC", "READY", "COMPLETED"];
type Candidate = {
  customerId: string | null;
  status: string;
  items: { quantity: number; serviceUnit: string; service: { category: string } | null }[];
};
export type PublicActivity = { service: string; quantity: string; status: string };

/** Never publish individual records, customer initials, stable IDs or exact weights.
 * Each displayed combination must represent at least five DISTINCT customers.
 * Categories are allowlisted: order snapshot names can contain freeform personal data.
 */
export function anonymizeActivity(orders: Candidate[]): PublicActivity[] {
  const groups = new Map<string, { customers: Set<string>; activity: PublicActivity }>();
  for (const [index, order] of orders.entries()) {
    if (!ACTIVITY_STATUSES.includes(order.status)) continue;
    // Anonymous orders (walk-in/partner, no Customer link) stay in the pool with
    // a per-order pseudonym identity: they can never be re-identified, and the
    // k >= ACTIVITY_THRESHOLD distinct-identity rule still applies before display.
    const identity = order.customerId ?? `anon-order:${index}`;
    const status = order.status === "WASHING" ? "Sedang dicuci" :
      order.status === "READY" ? "Siap diambil" : order.status === "COMPLETED" ? "Selesai" : "Sedang diproses";
    const totals = new Map<string, { category: string; unit: string; quantity: number }>();
    for (const item of order.items) {
      if (!Number.isFinite(item.quantity) || item.quantity <= 0 ||
        !["KG", "PCS", "PAIR", "SET", "METER"].includes(item.serviceUnit)) continue;
      const category = item.service?.category;
      if (!category || !SERVICE_CATEGORIES.some((allowed) => allowed === category)) continue;
      const key = `${category}:${item.serviceUnit}`;
      const previous = totals.get(key);
      totals.set(key, { category, unit: item.serviceUnit, quantity: (previous?.quantity ?? 0) + item.quantity });
    }
    for (const item of totals.values()) {
      const band = item.quantity <= 5 ? "≤5" : item.quantity <= 10 ? ">5–10" : ">10";
      const units: Record<string, string> = { KG: "kg", PCS: "pcs", PAIR: "pasang", SET: "set", METER: "meter" };
      const activity = { service: item.category, quantity: `${band} ${units[item.unit]}`, status };
      const key = JSON.stringify(activity);
      const group = groups.get(key) ?? { customers: new Set<string>(), activity };
      group.customers.add(identity);
      groups.set(key, group);
    }
  }
  return [...groups.values()].filter((group) => group.customers.size >= ACTIVITY_THRESHOLD)
    .map((group) => group.activity)
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
    .slice(0, 12);
}
