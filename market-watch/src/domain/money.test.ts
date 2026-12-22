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

test("parseRupees accepts a leading decimal point", () => {
  expect(parseRupees(".5")).toEqual({ ok: true, paise: 50 });
  expect(parseRupees(".05")).toEqual({ ok: true, paise: 5 });
});

test("parseRupees accepts Indian and western digit grouping", () => {
  expect(parseRupees("1,23,456.50")).toEqual({ ok: true, paise: 12345650 });
  expect(parseRupees("123,456")).toEqual({ ok: true, paise: 12345600 });
  expect(parseRupees("12,345")).toEqual({ ok: true, paise: 1234500 });
});

test("parseRupees rejects spaces or misplaced commas inside the number", () => {
  for (const s of ["1 2 3", "12 34.50", "1,2,3", ",123", "123,", "1,,234", "12,34.5,0", "."]) {
    expect(parseRupees(s).ok).toBe(false);
  }
});
