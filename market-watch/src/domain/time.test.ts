import { test, expect } from "bun:test";
import { formatTimeIST, istDate } from "./time";

test("formatTimeIST shows 24h IST time", () => {
  expect(formatTimeIST("2026-12-22T05:42:05.000Z")).toBe("11:12:05");
});

test("istDate: the IST calendar date (UTC+5:30)", () => {
  expect(istDate("2026-12-23T19:00:00Z")).toBe("2026-12-24");
  expect(istDate(new Date("2026-12-23T18:00:00Z"))).toBe("2026-12-23");
});
