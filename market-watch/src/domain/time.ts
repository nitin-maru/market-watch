const fmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function formatTimeIST(iso: string): string {
  return fmt.format(new Date(iso));
}

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

/** The calendar date in India (YYYY-MM-DD) for an instant. */
export function istDate(at: Date | string): string {
  return ymd.format(typeof at === "string" ? new Date(at) : at);
}
