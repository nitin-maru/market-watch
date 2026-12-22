import type { Exchange, Instrument } from "@/domain/types";

// Bounded demo universe. Base prices are approximate rupee levels used only to
// seed the simulated feed; they are not market data.
const ROWS: [Exchange, string, string, "equity" | "index", number][] = [
  ["NSE", "NIFTY50", "NIFTY 50", "index", 26100],
  ["NSE", "BANKNIFTY", "NIFTY Bank", "index", 59200],
  ["NSE", "NIFTYIT", "NIFTY IT", "index", 37800],
  ["BSE", "SENSEX", "S&P BSE SENSEX", "index", 85300],
  ["NSE", "RELIANCE", "Reliance Industries", "equity", 1545],
  ["NSE", "TCS", "Tata Consultancy Services", "equity", 3280],
  ["NSE", "HDFCBANK", "HDFC Bank", "equity", 1010],
  ["NSE", "ICICIBANK", "ICICI Bank", "equity", 1385],
  ["NSE", "INFY", "Infosys", "equity", 1620],
  ["NSE", "SBIN", "State Bank of India", "equity", 975],
  ["NSE", "BHARTIARTL", "Bharti Airtel", "equity", 2110],
  ["NSE", "ITC", "ITC", "equity", 405],
  ["NSE", "LT", "Larsen & Toubro", "equity", 4050],
  ["NSE", "HINDUNILVR", "Hindustan Unilever", "equity", 2360],
  ["NSE", "KOTAKBANK", "Kotak Mahindra Bank", "equity", 2150],
  ["NSE", "AXISBANK", "Axis Bank", "equity", 1270],
  ["NSE", "BAJFINANCE", "Bajaj Finance", "equity", 1015],
  ["NSE", "MARUTI", "Maruti Suzuki India", "equity", 16400],
  ["NSE", "ASIANPAINT", "Asian Paints", "equity", 2780],
  ["NSE", "HCLTECH", "HCL Technologies", "equity", 1640],
  ["NSE", "SUNPHARMA", "Sun Pharmaceutical Industries", "equity", 1790],
  ["NSE", "TITAN", "Titan Company", "equity", 3920],
  ["NSE", "ULTRACEMCO", "UltraTech Cement", "equity", 11900],
  ["NSE", "WIPRO", "Wipro", "equity", 258],
  ["NSE", "NESTLEIND", "Nestle India", "equity", 1260],
  ["NSE", "NTPC", "NTPC", "equity", 330],
  ["NSE", "POWERGRID", "Power Grid Corporation of India", "equity", 268],
  ["NSE", "ONGC", "Oil and Natural Gas Corporation", "equity", 242],
  ["NSE", "TATAMOTORS", "Tata Motors", "equity", 690],
  ["NSE", "TATASTEEL", "Tata Steel", "equity", 172],
  ["NSE", "JSWSTEEL", "JSW Steel", "equity", 1150],
  ["NSE", "M&M", "Mahindra & Mahindra", "equity", 3650],
  ["NSE", "ADANIENT", "Adani Enterprises", "equity", 2420],
  ["NSE", "ADANIPORTS", "Adani Ports and SEZ", "equity", 1460],
  ["NSE", "COALINDIA", "Coal India", "equity", 385],
  ["NSE", "BAJAJFINSV", "Bajaj Finserv", "equity", 2040],
  ["NSE", "TECHM", "Tech Mahindra", "equity", 1560],
  ["NSE", "GRASIM", "Grasim Industries", "equity", 2830],
  ["NSE", "DRREDDY", "Dr. Reddy's Laboratories", "equity", 1270],
  ["NSE", "CIPLA", "Cipla", "equity", 1520],
  ["NSE", "EICHERMOT", "Eicher Motors", "equity", 7050],
  ["NSE", "HEROMOTOCO", "Hero MotoCorp", "equity", 5900],
  ["NSE", "BRITANNIA", "Britannia Industries", "equity", 5950],
  ["NSE", "APOLLOHOSP", "Apollo Hospitals Enterprise", "equity", 7300],
  ["NSE", "INDUSINDBK", "IndusInd Bank", "equity", 860],
  ["NSE", "HDFCLIFE", "HDFC Life Insurance", "equity", 760],
  ["NSE", "SBILIFE", "SBI Life Insurance", "equity", 1980],
  ["NSE", "TRENT", "Trent", "equity", 4300],
  ["BSE", "RELIANCE", "Reliance Industries", "equity", 1545],
  ["BSE", "TCS", "Tata Consultancy Services", "equity", 3280],
  ["BSE", "HDFCBANK", "HDFC Bank", "equity", 1010],
];

export const INSTRUMENTS: readonly Instrument[] = ROWS.map(([exchange, symbol, name, instrumentType]) => ({
  id: `${exchange}:${symbol}`,
  exchange,
  symbol,
  name,
  instrumentType,
}));

export const DEMO_BASE_PRICES: Record<string, number> = Object.fromEntries(
  ROWS.map(([exchange, symbol, , , rupees]) => [`${exchange}:${symbol}`, rupees * 100]),
);

export type Sector =
  | "Banking"
  | "Financial services"
  | "IT"
  | "Energy"
  | "FMCG"
  | "Automobile"
  | "Metals & mining"
  | "Pharma & healthcare"
  | "Infrastructure"
  | "Consumer"
  | "Telecom"
  | "Cement & materials"
  | "Power";

// Broad sector per company (by symbol, so NSE and BSE listings agree). Indices have none.
const SECTOR_BY_SYMBOL: Record<string, Sector> = {
  RELIANCE: "Energy", ONGC: "Energy", COALINDIA: "Energy",
  TCS: "IT", INFY: "IT", HCLTECH: "IT", WIPRO: "IT", TECHM: "IT",
  HDFCBANK: "Banking", ICICIBANK: "Banking", SBIN: "Banking", KOTAKBANK: "Banking", AXISBANK: "Banking", INDUSINDBK: "Banking",
  BAJFINANCE: "Financial services", BAJAJFINSV: "Financial services", HDFCLIFE: "Financial services", SBILIFE: "Financial services",
  BHARTIARTL: "Telecom",
  ITC: "FMCG", HINDUNILVR: "FMCG", NESTLEIND: "FMCG", BRITANNIA: "FMCG",
  LT: "Infrastructure", ADANIPORTS: "Infrastructure",
  MARUTI: "Automobile", TATAMOTORS: "Automobile", "M&M": "Automobile", EICHERMOT: "Automobile", HEROMOTOCO: "Automobile",
  ASIANPAINT: "Consumer", TITAN: "Consumer", TRENT: "Consumer",
  SUNPHARMA: "Pharma & healthcare", DRREDDY: "Pharma & healthcare", CIPLA: "Pharma & healthcare", APOLLOHOSP: "Pharma & healthcare",
  ULTRACEMCO: "Cement & materials", GRASIM: "Cement & materials", ADANIENT: "Cement & materials",
  TATASTEEL: "Metals & mining", JSWSTEEL: "Metals & mining",
  NTPC: "Power", POWERGRID: "Power",
};

const BY_ID = new Map(INSTRUMENTS.map((i) => [i.id, i]));

/** The instrument's sector, or undefined for indices and unknown ids. */
export function sectorOf(id: string): Sector | undefined {
  const inst = BY_ID.get(id);
  return inst?.instrumentType === "equity" ? SECTOR_BY_SYMBOL[inst.symbol] : undefined;
}

export function getInstrument(id: string): Instrument | undefined {
  return BY_ID.get(id);
}

/** Rank: exact symbol (0), symbol prefix (1), name/symbol contains (2). */
export function searchInstruments(query: string, limit = 20): Instrument[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const ranked: { inst: Instrument; rank: number }[] = [];
  for (const inst of INSTRUMENTS) {
    const sym = inst.symbol.toLowerCase();
    const name = inst.name.toLowerCase();
    let rank = -1;
    if (sym === q) rank = 0;
    else if (sym.startsWith(q)) rank = 1;
    else if (name.includes(q) || sym.includes(q)) rank = 2;
    if (rank >= 0) ranked.push({ inst, rank });
  }
  // Stable sort: within a rank, NSE (primary listing) before BSE, then by symbol.
  const exOrder = (i: Instrument) => (i.exchange === "NSE" ? 0 : 1);
  ranked.sort((a, b) => a.rank - b.rank || exOrder(a.inst) - exOrder(b.inst) || a.inst.symbol.localeCompare(b.inst.symbol));
  return ranked.slice(0, limit).map((r) => r.inst);
}
