"use client";

import { useState } from "react";
import { useAppStore } from "@/state/app-store";

/** Opt in to best-effort browser notifications when an alert fires while the page isn't in front. */
export function NotificationToggle() {
  const { notifications, setNotifications, ready } = useAppStore();
  const [hint, setHint] = useState<string>();

  const toggle = async (on: boolean) => {
    setHint(undefined);
    if (!on) return setNotifications(false);
    if (typeof Notification === "undefined") return setHint("This browser doesn't support notifications.");
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (permission !== "granted") return setHint("Notifications are blocked for this site in your browser settings.");
    setNotifications(true);
  };

  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-1.5">
        <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={notifications} disabled={!ready} onChange={(e) => toggle(e.target.checked)} />
        Browser notifications
      </label>
      <span aria-live="polite" className="text-xs text-down">{hint}</span>
    </span>
  );
}
