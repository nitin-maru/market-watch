import { expect, test } from "bun:test";
import type { Instrument } from "@/domain/types";
import { researchUniverse, SECTORS } from "./universe";

test("equities only, one listing per company, NSE preferred", () => {
  const u = researchUniverse();
  const ids = u.map((i) => i.id);
  expect(ids).toContain("NSE:RELIANCE");
  expect(ids).not.toContain("BSE:RELIANCE");
  expect(u.some((i) => i.instrumentType === "index")).toBe(false);
  expect(new Set(u.map((i) => i.symbol)).size).toBe(u.length);
});

test("keeps a BSE listing when there is no NSE one, in input order", () => {
  const bse: Instrument = { id: "BSE:ONLYB", exchange: "BSE", symbol: "ONLYB", name: "Only B", instrumentType: "equity" };
  const nse: Instrument = { id: "NSE:AAA", exchange: "NSE", symbol: "AAA", name: "A", instrumentType: "equity" };
  expect(researchUniverse([bse, nse]).map((i) => i.id)).toEqual(["BSE:ONLYB", "NSE:AAA"]);
});

test("SECTORS lists each sector once", () => {
  expect(new Set(SECTORS).size).toBe(SECTORS.length);
  expect(SECTORS).toContain("Banking");
});
