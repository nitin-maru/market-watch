import { test, expect } from "bun:test";
import { notificationFor, shouldNotify } from "./notify";
import { describeEvent } from "./messages";
import type { AlertEvent } from "@/domain/types";

const e: AlertEvent = { id: "e1", ruleId: "r1", instrumentId: "NSE:TCS", kind: "target", condition: { type: "price", direction: "above", threshold: 450000 }, value: 450125, level: 450000, price: 450125, at: "2026-12-22T05:00:00.000Z" };

test("notification keeps the spec's titles; the body describes the condition", () => {
  expect(notificationFor(e)).toEqual({ title: "Your target or stop loss hit.", body: describeEvent(e), tag: "e1" });
  expect(notificationFor(e).body).toBe("TCS reached ₹4,500.00 · observed ₹4,501.25 (demo data)");
  expect(notificationFor({ ...e, kind: "reminder" }).title).toBe("Your price reminder hit.");
});

test("notify only when the user opted in, the browser allows it, and the page isn't in front of them", () => {
  expect(shouldNotify({ enabled: true, permission: "granted", pageFocused: false })).toBe(true);
  expect(shouldNotify({ enabled: true, permission: "granted", pageFocused: true })).toBe(false); // the in-app popup is enough
  expect(shouldNotify({ enabled: false, permission: "granted", pageFocused: false })).toBe(false);
  expect(shouldNotify({ enabled: true, permission: "denied", pageFocused: false })).toBe(false);
  expect(shouldNotify({ enabled: true, permission: "unsupported", pageFocused: false })).toBe(false);
});
