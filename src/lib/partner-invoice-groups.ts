/** Category names are frozen on each order and invoice snapshot. */
export function groupInvoiceOrders<T extends { serviceCategoryName?: string | null; amount: number }>(orders: T[]) {
  const groups = new Map<string, { name: string; orders: T[]; subtotal: number }>();
  for (const order of orders) {
    const name = order.serviceCategoryName || "Tanpa kategori";
    const group = groups.get(name) ?? { name, orders: [], subtotal: 0 };
    group.orders.push(order);
    group.subtotal += order.amount;
    groups.set(name, group);
  }
  return [...groups.values()];
}
