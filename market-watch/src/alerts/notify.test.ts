import { test, expect } from "bun:test";
import { notificationFor, shouldNotify } from "./notify";
import type { AlertEvent } from "@/domain/types";

const e: AlertEvent = { id: "e1", ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", direction: "above", threshold: 450000, price: 450125, at: "2026-12-22T05:00:00.000Z" };

test("notification text uses the spec's titles and names the level and observed price", () => {
  expect(notificationFor(e)).toEqual({ title: "Your target or stop loss hit.", body: "TCS (NSE) ≥ ₹4,500.00 · observed ₹4,501.25 (demo data)", tag: "e1" });
  expect(notificationFor({ ...e, kind: "reminder", direction: "below" }).title).toBe("Your price reminder hit.");
  expect(notificationFor({ ...e, kind: "reminder", direction: "below" }).body).toStartWith("TCS (NSE) ≤ ₹4,500.00");
});

test("notify only when the user opted in, the browser allows it, and the page isn't in front of them", () => {
  expect(shouldNotify({ enabled: true, permission: "granted", pageFocused: false })).toBe(true);
  expect(shouldNotify({ enabled: true, permission: "granted", pageFocused: true })).toBe(false); // the in-app popup is enough
  expect(shouldNotify({ enabled: false, permission: "granted", pageFocused: false })).toBe(false);
  expect(shouldNotify({ enabled: true, permission: "denied", pageFocused: false })).toBe(false);
  expect(shouldNotify({ enabled: true, permission: "unsupported", pageFocused: false })).toBe(false);
});
