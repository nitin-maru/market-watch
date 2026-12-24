"use client";

import type { IChartApi, ISeriesApi, MouseEventParams, SeriesType, Time } from "lightweight-charts";
import { useEffect, useId, useRef, useState } from "react";
import { getInstrument } from "@/data/catalog";
import { change, formatINR } from "@/domain/money";
import type { Candle } from "@/domain/types";
import type { RuleForm } from "@/alerts/rule-form";
import { averageSeries, candleColors, candleSeries, intradaySeries, isNewer, todayCandle, type ChartRange, type DailyRange } from "@/research/chart-data";
import { useDailyHistory, useIntraday, useQuote } from "@/state/app-store";
import { RuleEditor } from "./RuleEditor";
import { useReturnFocus } from "./use-return-focus";

const RANGES: { id: ChartRange; label: string; long: string }[] = [
  { id: "1D", label: "1D", long: "today" },
  { id: "1W", label: "1W", long: "1 week" },
  { id: "1M", label: "1M", long: "1 month" },
  { id: "1Y", label: "1Y", long: "1 year" },
];

type Lib = typeof import("lightweight-charts");
type Chart = { lib: Lib; chart: IChartApi };

// The chart works in rupees; the app stores paise.
const rupees = (p: number) => p / 100;
const istTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Axis and crosshair labels: IST clock time for intraday points, a date for daily candles. */
function formatTime(time: Time): string {
  if (typeof time === "number") return istTime.format(new Date(time * 1000));
  if (typeof time === "string") return dayLabel.format(new Date(`${time}T00:00:00Z`));
  return dayLabel.format(new Date(Date.UTC(time.year, time.month - 1, time.day)));
}

const toCandle = (c: Candle) => ({ time: c.date, open: rupees(c.open), high: rupees(c.high), low: rupees(c.low), close: rupees(c.close) });

/** Price chart for one instrument. Remount it per instrument (key={id}). */
export function PriceChart({ instrumentId }: { instrumentId: string }) {
  const [range, setRange] = useState<ChartRange>("1M");
  const [showAvg, setShowAvg] = useState(false);
  const [chart, setChart] = useState<Chart>();
  const box = useRef<HTMLDivElement>(null);
  const series = useRef<{ main?: ISeriesApi<SeriesType>; avg?: ISeriesApi<"Line">; last?: number | string; lastAvg?: string }>({});
  const [alertAt, setAlertAt] = useState<Partial<RuleForm>>();
  const alertBtn = useRef<HTMLButtonElement>(null);
  const focus = useReturnFocus(alertBtn);
  const panelId = useId();

  const q = useQuote(instrumentId);
  const history = useDailyHistory(instrumentId);
  const intraday = useIntraday(instrumentId);
  const today = q ? todayCandle(q) : null;
  const period = range === "1Y" ? 50 : 20;
  const symbol = getInstrument(instrumentId)?.symbol ?? instrumentId;

  // Latest data for effects that should not re-run on every tick.
  const data = useRef({ history, intraday, today, price: q?.price });
  useEffect(() => {
    data.current = { history, intraday, today, price: q?.price };
  });

  /** Open the alert editor with a price level (in paise), above or below the current price. */
  const alertAtPrice = (paise: number) => {
    const now = data.current.price;
    setAlertAt({ type: "price", price: (paise / 100).toFixed(2), direction: now === undefined || paise >= now ? "above" : "below" });
  };
  // The chart is created once; its click handler reaches the latest render through this ref.
  const onChartPrice = useRef<(paise: number) => void>(() => {});
  useEffect(() => {
    onChartPrice.current = (paise) => {
      focus.remember();
      alertAtPrice(paise);
    };
  });

  // Create the chart once, in the browser only (the library needs `window`).
  useEffect(() => {
    let disposed = false;
    let created: IChartApi | undefined;
    void import("lightweight-charts").then((lib) => {
      if (disposed || !box.current) return;
      const css = getComputedStyle(document.documentElement);
      const token = (name: string) => css.getPropertyValue(name).trim();
      created = lib.createChart(box.current, {
        autoSize: true,
        layout: { background: { color: "transparent" }, textColor: token("--muted"), attributionLogo: true },
        grid: { vertLines: { color: token("--line") }, horzLines: { color: token("--line") } },
        rightPriceScale: { borderColor: token("--line") },
        timeScale: { borderColor: token("--line"), tickMarkFormatter: (t: Time) => formatTime(t) },
        localization: { timeFormatter: formatTime, priceFormatter: (p: number) => `₹${p.toFixed(2)}` },
      });
      // Clicking the chart sets an alert at the price under the pointer.
      onClick = (p: MouseEventParams) => {
        const main = series.current.main;
        const price = p.point && main ? main.coordinateToPrice(p.point.y) : null;
        if (price === null || !(price > 0)) return;
        onChartPrice.current(Math.round(price * 100));
      };
      created.subscribeClick(onClick);
      setChart({ lib, chart: created });
    });
    let onClick: ((p: MouseEventParams) => void) | undefined;
    return () => {
      disposed = true;
      if (onClick) created?.unsubscribeClick(onClick);
      created?.remove();
      series.current = {};
    };
  }, []);

  // Rebuild the series when the chart is ready or the range/average choice changes.
  useEffect(() => {
    if (!chart) return;
    const { lib, chart: c } = chart;
    const { history: h, intraday: pts, today: t } = data.current;
    const css = getComputedStyle(document.documentElement);
    const up = css.getPropertyValue("--up").trim();
    const down = css.getPropertyValue("--down").trim();
    const accent = css.getPropertyValue("--accent").trim();
    if (series.current.main) c.removeSeries(series.current.main);
    if (series.current.avg) c.removeSeries(series.current.avg);
    series.current = {};
    const priceFormat = { type: "price" as const, precision: 2, minMove: 0.01 };

    if (range === "1D") {
      const line = c.addSeries(lib.LineSeries, { color: accent, lineWidth: 2, priceFormat });
      const points = intradaySeries(pts);
      line.setData(points.map((p) => ({ time: p.time as Time, value: rupees(p.value) })));
      series.current.main = line;
      series.current.last = points.at(-1)?.time;
      c.timeScale().applyOptions({ timeVisible: true, secondsVisible: false });
    } else {
      const candles = c.addSeries(lib.CandlestickSeries, { ...candleColors(up, down), priceFormat });
      const shownCandles = candleSeries(h, t, range);
      candles.setData(shownCandles.map(toCandle));
      series.current.main = candles;
      series.current.last = shownCandles.at(-1)?.date;
      if (showAvg) {
        const avg = c.addSeries(lib.LineSeries, { color: accent, lineWidth: 2, priceFormat, priceLineVisible: false, lastValueVisible: false });
        const avgPoints = averageSeries(h, t, range, period);
        avg.setData(avgPoints.map((p) => ({ time: p.date, value: rupees(p.value) })));
        series.current.avg = avg;
        series.current.lastAvg = avgPoints.at(-1)?.date;
      }
      c.timeScale().applyOptions({ timeVisible: false });
    }
    c.timeScale().fitContent();
  }, [chart, range, showAvg, period]);

  // Live updates: move the last point instead of rebuilding the chart.
  useEffect(() => {
    const s = series.current;
    const { main, avg } = s;
    if (!chart || !main) return;
    // A source may deliver an out-of-order timestamp; the library throws on those, so skip them.
    if (range === "1D") {
      const last = intradaySeries(intraday).at(-1);
      if (last && isNewer(last.time, s.last)) {
        main.update({ time: last.time as Time, value: rupees(last.value) });
        s.last = last.time;
      }
    } else if (today && isNewer(today.date, s.last)) {
      main.update(toCandle(today));
      s.last = today.date;
      const a = avg && averageSeries(history, today, range, period).at(-1);
      if (avg && a && isNewer(a.date, s.lastAvg)) {
        avg.update({ time: a.date, value: rupees(a.value) });
        s.lastAvg = a.date;
      }
    }
    // `q` changes on every tick; `today` and `intraday` are derived from it.
  }, [chart, q]); // eslint-disable-line react-hooks/exhaustive-deps

  // Text summary of what the chart shows, for screen readers and as a caption.
  const shown = range === "1D" ? intraday.map((p) => p.price) : candleSeries(history, today, range as DailyRange).map((c) => c.close);
  const first = shown[0];
  const last = shown.at(-1);
  const ch = first !== undefined && last !== undefined ? change(last, first) : undefined;
  const rangeLong = RANGES.find((r) => r.id === range)!.long;
  const summary = ch
    ? `${symbol}, ${rangeLong}: ${formatINR(first!)} to ${formatINR(last!)}, ${ch.abs >= 0 ? "+" : "−"}${Math.abs(ch.pct).toFixed(2)}%`
    : `${symbol}: no price data yet`;

  return (
    <section aria-labelledby={`${panelId}-h`} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${panelId}-h`} className="font-semibold">
          Chart: {symbol} <span className="rounded bg-warn/15 px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase text-warn">Demo</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
        {q && (
          <button
            ref={alertBtn}
            onClick={() => {
              focus.remember();
              alertAtPrice(q.price);
            }}
            className="rounded px-2 py-1 text-xs hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            + Alert at {formatINR(q.price)}
          </button>
        )}
        <div role="tablist" aria-label="Chart range" className="flex gap-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              role="tab"
              aria-selected={range === r.id}
              aria-controls={panelId}
              aria-label={r.long}
              onClick={() => setRange(r.id)}
              className={`rounded px-2 py-1 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                range === r.id ? "bg-accent text-white" : "hover:bg-accent/10"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        </div>
      </div>
      <div id={panelId} role="tabpanel" aria-label={summary}>
        <div ref={box} aria-hidden className="h-64 w-full" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{summary}</span>
        <span>Tip: click the chart to set an alert at that price.</span>
        {range !== "1D" && (
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={showAvg} onChange={(e) => setShowAvg(e.target.checked)} />
            {period}-day average
          </label>
        )}
      </div>
      {alertAt && (
        <RuleEditor
          instrumentId={instrumentId}
          defaults={alertAt}
          onClose={() => {
            setAlertAt(undefined);
            focus.restore();
          }}
        />
      )}
    </section>
  );
}
