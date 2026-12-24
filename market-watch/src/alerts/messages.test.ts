import { test, expect } from "bun:test";
import { describeEvent, ruleStatus } from "./messages";
import type { Condition } from "./conditions";
import type { AlertEvent, AlertRule } from "@/domain/types";

const ev = (condition: Condition, value: number, level: number, price = 153240): AlertEvent => ({
  id: "e1", ruleId: "r1", instrumentId: "NSE:INFY", kind: "target", condition, value, level, price, at: "2026-12-24T05:00:00.000Z",
});
const tail = " · observed ₹1,532.40 (demo data)";

test("price", () => {
  expect(describeEvent(ev({ type: "price", direction: "above", threshold: 150000 }, 153240, 150000))).toBe("INFY reached ₹1,500.00" + tail);
});

test("percent change, up and down", () => {
  expect(describeEvent(ev({ type: "percentChange", direction: "above", pct: 2 }, 2.1234, 2))).toBe("INFY rose 2.1% from previous close" + tail);
  expect(describeEvent(ev({ type: "percentChange", direction: "below", pct: -3 }, -3.42, -3))).toBe("INFY fell 3.4% from previous close" + tail);
});

test("level breaks name the level, rounded to paise", () => {
  expect(describeEvent(ev({ type: "prevDayBreak", direction: "above" }, 153240, 153000))).toBe("INFY broke above yesterday's high (₹1,530.00)" + tail);
  expect(describeEvent(ev({ type: "prevDayBreak", direction: "below" }, 153240, 153300))).toBe("INFY broke below yesterday's low (₹1,533.00)" + tail);
  expect(describeEvent(ev({ type: "week52Break", direction: "above" }, 153240, 153100))).toBe("INFY broke above its 52-week high (₹1,531.00)" + tail);
  expect(describeEvent(ev({ type: "week52Break", direction: "below" }, 153240, 153300))).toBe("INFY broke below its 52-week low (₹1,533.00)" + tail);
  expect(describeEvent(ev({ type: "maCross", direction: "above", period: 50 }, 153240, 153123.4))).toBe("INFY crossed above its 50-day average (₹1,531.23)" + tail);
});

test("rsi and volume", () => {
  expect(describeEvent(ev({ type: "rsiLevel", direction: "above", level: 70 }, 71.26, 70))).toBe("INFY RSI(14) reached 71.3" + tail);
  expect(describeEvent(ev({ type: "volumeSpike", multiple: 2 }, 2.37, 2))).toBe("INFY volume reached 2.4× its 20-day average" + tail);
});

const r = (o: Partial<AlertRule> = {}): AlertRule => ({ id: "r", instrumentId: "NSE:INFY", kind: "target", condition: { type: "price", direction: "above", threshold: 1 }, enabled: true, bookmarked: false, createdAt: "2026-12-24T05:00:00.000Z", ...o });
const NOW = new Date("2026-12-24T06:00:00.000Z"); // 11:30 IST

test("ruleStatus", () => {
  expect(ruleStatus(r(), NOW)).toBe("Watching");
  expect(ruleStatus(r({ enabled: false }), NOW)).toBe("Paused");
  expect(ruleStatus(r({ validUntil: "2026-12-31" }), NOW)).toBe("Watching · until 31 Dec");
  expect(ruleStatus(r({ validUntil: "2026-12-23" }), NOW)).toBe("Expired");
  expect(ruleStatus(r({ firedAt: "2026-12-24T05:12:00.000Z" }), NOW)).toBe("Fired 10:42 IST");
  expect(ruleStatus(r({ firedAt: "2026-12-24T05:12:00.000Z", repeat: { cooldownMinutes: 15 } }), NOW)).toBe("Fired 10:42 IST · re-arms 10:57");
  expect(ruleStatus(r({ firedAt: "2026-12-24T05:12:00.000Z", repeat: { cooldownMinutes: 1440 } }), NOW)).toBe("Fired 10:42 IST · re-arms 25 Dec 10:42");
});
