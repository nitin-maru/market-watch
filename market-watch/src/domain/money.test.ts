import { test, expect } from "bun:test";
import { parseRupees, formatINR, change } from "./money";

test("parseRupees accepts clean and grouped input", () => {
  expect(parseRupees("1234.5")).toEqual({ ok: true, paise: 123450 });
  expect(parseRupees("1,234.50")).toEqual({ ok: true, paise: 123450 });
  expect(parseRupees(" 99 ")).toEqual({ ok: true, paise: 9900 });
  expect(parseRupees("0.05")).toEqual({ ok: true, paise: 5 });
});

test("parseRupees rejects bad input", () => {
  for (const s of ["", "abc", "0", "-5", "12.345", "1e3", "Infinity"]) {
    expect(parseRupees(s).ok).toBe(false);
  }
});

test("formatINR uses Indian grouping", () => {
  expect(formatINR(12345678950)).toBe("₹12,34,56,789.50");
});

test("change computes abs and pct", () => {
  expect(change(10500, 10000)).toEqual({ abs: 500, pct: 5 });
  expect(change(9950, 10000)).toEqual({ abs: -50, pct: -0.5 });
});
