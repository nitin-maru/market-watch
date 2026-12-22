import { INSTRUMENTS, type Sector } from "@/data/catalog";
import type { Instrument } from "@/domain/types";

/** Display order for sectors. */
export const SECTORS: readonly Sector[] = [
  "Banking", "Financial services", "IT", "Energy", "FMCG", "Automobile", "Consumer",
  "Pharma & healthcare", "Infrastructure", "Cement & materials", "Metals & mining", "Power", "Telecom",
];

/**
 * The companies research views cover: equities only, each company once. A company
 * listed on both exchanges is represented by its NSE listing. Keeps input order.
 */
export function researchUniverse(instruments: readonly Instrument[] = INSTRUMENTS): Instrument[] {
  const equities = instruments.filter((i) => i.instrumentType === "equity");
  const onNse = new Set(equities.filter((i) => i.exchange === "NSE").map((i) => i.symbol));
  const seen = new Set<string>();
  return equities.filter((i) => {
    if (i.exchange !== "NSE" && onNse.has(i.symbol)) return false;
    if (seen.has(i.symbol)) return false;
    seen.add(i.symbol);
    return true;
  });
}
