import { test, expect } from "bun:test";
import { formatTimeIST } from "./time";

test("formatTimeIST shows 24h IST time", () => {
  expect(formatTimeIST("2026-12-22T05:42:05.000Z")).toBe("11:12:05");
});
