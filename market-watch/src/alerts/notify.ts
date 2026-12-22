import { getInstrument } from "@/data/catalog";
import { formatINR } from "@/domain/money";
import type { AlertEvent } from "@/domain/types";
import { alertTitle } from "./rules";

export type NotifyPermission = NotificationPermission | "unsupported";

/** Text for a browser notification. `tag` lets the OS replace duplicates of the same alert. */
export function notificationFor(e: AlertEvent): { title: string; body: string; tag: string } {
  const inst = getInstrument(e.instrumentId);
  const who = inst ? `${inst.symbol} (${inst.exchange})` : e.instrumentId;
  const sign = e.direction === "above" ? "≥" : "≤";
  return { title: alertTitle(e.kind), body: `${who} ${sign} ${formatINR(e.threshold)} · observed ${formatINR(e.price)} (demo data)`, tag: e.id };
}

/**
 * Browser notifications are best-effort extras (spec 5.3): only when the user
 * opted in, the browser granted permission, and the page isn't in front of
 * them (then the in-app popup already shows it).
 */
export function shouldNotify(o: { enabled: boolean; permission: NotifyPermission; pageFocused: boolean }): boolean {
  return o.enabled && o.permission === "granted" && !o.pageFocused;
}
