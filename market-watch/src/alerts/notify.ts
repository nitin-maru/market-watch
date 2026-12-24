import type { AlertEvent } from "@/domain/types";
import { describeEvent } from "./messages";
import { alertTitle } from "./rules";

export type NotifyPermission = NotificationPermission | "unsupported";

/** Text for a browser notification. `tag` lets the OS replace duplicates of the same alert. */
export function notificationFor(e: AlertEvent): { title: string; body: string; tag: string } {
  return { title: alertTitle(e.kind), body: describeEvent(e), tag: e.id };
}

/**
 * Browser notifications are best-effort extras (spec 5.3): only when the user
 * opted in, the browser granted permission, and the page isn't in front of
 * them (then the in-app popup already shows it).
 */
export function shouldNotify(o: { enabled: boolean; permission: NotifyPermission; pageFocused: boolean }): boolean {
  return o.enabled && o.permission === "granted" && !o.pageFocused;
}
