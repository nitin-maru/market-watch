import { expect, test } from "bun:test";
import { changePct, movers } from "./movers";
import { byId, inst, quote } from "./fixtures.test-util";

const A = inst("A"), B = inst("B"), C = inst("C"), D = inst("D");
const ids = (ms: { instrument: { symbol: string } }[]) => ms.map((m) => m.instrument.symbol);

test("changePct is the percent move from the previous close", () => {
  expect(changePct({ price: 10300, prevClose: 10000 })).toBe(3);
  expect(changePct({ price: 5, prevClose: 0 })).toBe(0);
});

test("gainers and losers exclude unchanged prices", () => {
  const q = byId([quote("A", 10300), quote("B", 9800), quote("C", 10100), quote("D", 10000)]);
  const m = movers([A, B, C, D], q);
  expect(ids(m.gainers)).toEqual(["A", "C"]);
  expect(ids(m.losers)).toEqual(["B"]);
  expect(m.gainers[0].changePct).toBe(3);
});

test("limit caps each list and ties sort by id", () => {
  const q = byId([quote("C", 10100), quote("A", 10100), quote("B", 10100)]);
  expect(ids(movers([C, A, B], q, 2).gainers)).toEqual(["A", "B"]);
});

test("most active sorts by volume and skips quotes without volume", () => {
  const q = byId([quote("A", 10300, { volume: 5 }), quote("B", 9800, { volume: 50 }), quote("C", 10100)]);
  const m = movers([A, B, C], q);
  expect(ids(m.active)).toEqual(["B", "A"]);
  expect(ids(m.gainers)).toContain("C");
});

test("instruments without a quote are skipped", () => {
  expect(movers([A, B], byId([quote("A", 10200)])).gainers.length).toBe(1);
});
