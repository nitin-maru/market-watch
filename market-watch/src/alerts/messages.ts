import { getInstrument } from "@/data/catalog";
import { formatINR } from "@/domain/money";
import type { AlertEvent, AlertRule } from "@/domain/types";
import { istDate } from "@/domain/time";
import { isExpired, rearmsAt } from "./evaluator";

const rupees = (paise: number) => formatINR(Math.round(paise));
const one = (n: number) => Math.abs(n).toFixed(1);

/** What happened, in words: "INFY rose 2.1% from previous close · observed ₹1,532.40 (demo data)". */
export function describeEvent(e: AlertEvent): string {
  const symbol = getInstrument(e.instrumentId)?.symbol ?? e.instrumentId;
  const c = e.condition;
  let what: string;
  switch (c.type) {
    case "price":
      what = `reached ${rupees(e.level)}`;
      break;
    case "percentChange":
      what = `${e.value >= 0 ? "rose" : "fell"} ${one(e.value)}% from previous close`;
      break;
    case "prevDayBreak":
      what = c.direction === "above" ? `broke above yesterday's high (${rupees(e.level)})` : `broke below yesterday's low (${rupees(e.level)})`;
      break;
    case "week52Break":
      what = c.direction === "above" ? `broke above its 52-week high (${rupees(e.level)})` : `broke below its 52-week low (${rupees(e.level)})`;
      break;
    case "maCross":
      what = `crossed ${c.direction} its ${c.period}-day average (${rupees(e.level)})`;
      break;
    case "rsiLevel":
      what = `RSI(14) reached ${one(e.value)}`;
      break;
    case "volumeSpike":
      what = `volume reached ${one(e.value)}× its 20-day average`;
      break;
  }
  return `${symbol} ${what} · observed ${formatINR(e.price)} (demo data)`;
}

const hm = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

/** "Watching", "Paused", "Expired", "Fired 10:42 IST · re-arms 10:57", with "· until 31 Dec" while an expiry applies. */
export function ruleStatus(r: AlertRule, now: Date): string {
  if (isExpired(r, now)) return "Expired";
  const until = r.validUntil ? ` · until ${dm.format(new Date(`${r.validUntil}T12:00:00+05:30`))}` : "";
  if (r.firedAt) {
    const fired = new Date(r.firedAt);
    const at = rearmsAt(r);
    const again = at ? ` · re-arms ${istDate(at) === istDate(fired) ? "" : `${dm.format(at)} `}${hm.format(at)}` : "";
    return `Fired ${hm.format(fired)} IST${again}${until}`;
  }
  return (r.enabled ? "Watching" : "Paused") + until;
}
