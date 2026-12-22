// All prices and thresholds are integer paise (₹1 = 100).
export type Exchange = "NSE" | "BSE";

export type Instrument = {
  id: string; // "NSE:RELIANCE"
  exchange: Exchange;
  symbol: string;
  name: string;
  instrumentType: "equity" | "index";
};

export type FeedMode = "live" | "delayed" | "demo";

export type Quote = {
  instrumentId: string;
  price: number;
  prevClose: number;
  currency: "INR";
  source: string;
  feedMode: FeedMode;
  exchangeTimestamp: string;
  receivedAt: string;
  // Session and range figures; providers fill in what they have.
  open?: number;
  dayHigh?: number;
  dayLow?: number;
  volume?: number; // shares traded this session
  high52w?: number;
  low52w?: number;
};

export type RuleKind = "reminder" | "target" | "stopLoss";
export type Direction = "above" | "below";

export type AlertRule = {
  id: string;
  instrumentId: string;
  kind: RuleKind;
  direction: Direction;
  threshold: number;
  enabled: boolean;
  bookmarked: boolean;
  createdAt: string;
  lastObserved?: { price: number; at: string };
  firedAt?: string;
};

export type WatchlistItem = {
  instrumentId: string;
  pinned: boolean;
  pinnedAt?: string;
  position: number;
  tags?: string[];
};

/** A named watchlist (Kite-style tabs). Items keep their own pin/order per list. */
export type Watchlist = {
  id: string;
  name: string;
  position: number;
  createdAt: string;
  items: WatchlistItem[];
};

export type AlertEvent = {
  id: string;
  ruleId: string;
  instrumentId: string;
  kind: RuleKind;
  direction: Direction;
  threshold: number;
  price: number;
  at: string;
};

/** One trading day. Prices in paise; `date` is YYYY-MM-DD. */
export type Candle = { date: string; open: number; high: number; low: number; close: number; volume: number };

/** One observed price during the current session. */
export type IntradayPoint = { at: string; price: number };
