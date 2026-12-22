import { test, expect } from "bun:test";
import { isStale, feedBadge, STALE_AFTER_MS } from "./freshness";
import type { Quote } from "@/domain/types";

const q: Quote = {
  instrumentId: "NSE:TCS", price: 100, prevClose: 100, currency: "INR", source: "x", feedMode: "demo",
  exchangeTimestamp: "2026-12-22T05:00:00.000Z", receivedAt: "2026-12-22T05:00:00.000Z",
};
const at = (ms: number) => new Date(Date.parse(q.receivedAt) + ms);

test("stale threshold is 10s", () => {
  expect(STALE_AFTER_MS).toBe(10_000);
  expect(isStale(q, at(10_000))).toBe(false);
  expect(isStale(q, at(10_001))).toBe(true);
});

test("feedBadge maps mode and freshness", () => {
  expect(feedBadge(q, at(0))).toBe("Demo");
  expect(feedBadge({ ...q, feedMode: "live" }, at(0))).toBe("Live");
  expect(feedBadge({ ...q, feedMode: "delayed" }, at(0))).toBe("Delayed");
  expect(feedBadge(q, at(20_000))).toBe("Stale");
  expect(feedBadge(undefined, at(0))).toBe("Unavailable");
});
