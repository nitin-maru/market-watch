"use client";

import { useRef, type RefObject } from "react";

/**
 * Dialogs here unmount when they close, which drops keyboard focus on <body>.
 * Call remember() as a dialog opens and restore() after it closes: focus goes
 * back to the opener, or to `fallback` if the opener is gone (e.g. it was deleted).
 */
export function useReturnFocus(fallback: RefObject<HTMLElement | null>) {
  const opener = useRef<HTMLElement | null>(null);
  return {
    remember() {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    restore() {
      requestAnimationFrame(() => {
        const target = opener.current?.isConnected ? opener.current : fallback.current;
        target?.focus();
      });
    },
  };
}
