import { test, expect } from "bun:test";
import { INSTRUMENTS, DEMO_BASE_PRICES, getInstrument, searchInstruments, sectorOf } from "./catalog";

test("catalog ids are unique and match exchange:symbol", () => {
  const ids = INSTRUMENTS.map((i) => i.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const i of INSTRUMENTS) expect(i.id).toBe(`${i.exchange}:${i.symbol}`);
  expect(INSTRUMENTS.length).toBeGreaterThanOrEqual(45);
});

test("catalog covers both exchanges and indices", () => {
  expect(INSTRUMENTS.some((i) => i.exchange === "BSE")).toBe(true);
  expect(INSTRUMENTS.some((i) => i.instrumentType === "index")).toBe(true);
});

test("every instrument has a base price", () => {
  for (const i of INSTRUMENTS) {
    expect(Number.isInteger(DEMO_BASE_PRICES[i.id])).toBe(true);
    expect(DEMO_BASE_PRICES[i.id]).toBeGreaterThan(0);
  }
});

test("getInstrument finds by id", () => {
  expect(getInstrument("NSE:TCS")?.symbol).toBe("TCS");
  expect(getInstrument("NSE:NOPE")).toBeUndefined();
});

test("search is case-insensitive, symbol-prefix matches rank first", () => {
  const r = searchInstruments("rel");
  expect(r[0].symbol).toBe("RELIANCE");
  expect(searchInstruments("bank").some((i) => i.id === "NSE:BANKNIFTY")).toBe(true);
});

test("name matches are found", () => {
  expect(searchInstruments("tata consultancy")[0]?.id).toBe("NSE:TCS");
});

test("empty or whitespace query returns []", () => {
  expect(searchInstruments("  ")).toEqual([]);
});

test("limit caps results", () => {
  expect(searchInstruments("a", 5).length).toBeLessThanOrEqual(5);
});

test("every equity has a sector; indices have none", () => {
  const missing = INSTRUMENTS.filter((i) => i.instrumentType === "equity" && !sectorOf(i.id)).map((i) => i.id);
  expect(missing).toEqual([]);
  expect(sectorOf("NSE:NIFTY50")).toBeUndefined();
  expect(sectorOf("NSE:UNKNOWN")).toBeUndefined();
});

test("sectors follow the usual NSE classification", () => {
  expect(sectorOf("NSE:TCS")).toBe("IT");
  expect(sectorOf("NSE:HDFCBANK")).toBe("Banking");
  expect(sectorOf("BSE:RELIANCE")).toBe("Energy");
});
