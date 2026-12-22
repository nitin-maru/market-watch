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
