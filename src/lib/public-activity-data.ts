import { unstable_cache } from "next/cache";
import { prisma } from "./db";
import { ACTIVITY_STATUSES, anonymizeActivity } from "./public-activity";

// No public API, client polling, or user-supplied query. Shared cache contains
// ONLY anonymous groups; at most one bounded refresh per 15 minutes/cache key.
export const publicActivity = unstable_cache(async () => {
  const orders = await prisma.order.findMany({
    where: { type: "RETAIL", status: { in: ACTIVITY_STATUSES }, receivedAt: { gte: new Date(Date.now() - 7 * 86400_000) } },
    orderBy: { receivedAt: "desc" },
    take: 100,
    select: {
      customerId: true, status: true,
      items: { take: 21, select: { quantity: true, serviceUnit: true, service: { select: { category: true } } } },
    },
  });
  // Suppress oversized orders rather than showing a misleading partial quantity.
  return anonymizeActivity(orders.filter((order) => order.items.length <= 20));
}, ["public-anonymous-activity-v1"], { revalidate: 900 });
