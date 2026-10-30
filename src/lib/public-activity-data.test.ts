import { expect, it, vi } from "vitest";
const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("./db", () => ({ prisma: { order: { findMany } } }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
import { publicActivity } from "./public-activity-data";

it("bounds server queries and never selects customer names or order identifiers", async () => {
  findMany.mockResolvedValue([]);
  expect(await publicActivity()).toEqual([]);
  const query = findMany.mock.calls[0][0];
  expect(query.take).toBe(100);
  // Query includes anonymous (partner/walk-in) orders; identity filtering happens in anonymizeActivity.
  expect(query.where.type).toBeUndefined();
  expect(query.where.receivedAt.gte).toBeInstanceOf(Date);
  expect(query.select).toEqual({ customerId: true, status: true, items: { take: 21, select: { quantity: true, serviceUnit: true, service: { select: { category: true } } } } });
});
