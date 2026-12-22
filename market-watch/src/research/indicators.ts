import type { Candle } from "@/domain/types";

// Technical indicators. Inputs are plain numbers (paise for prices); outputs may be
// fractional, so round them before formatting or comparing with paise values.
// Every output has the input's length, with null until there is enough data.

function checkPeriod(period: number) {
  if (!Number.isInteger(period) || period < 1) throw new RangeError(`period must be a positive integer, got ${period}`);
}

/** Simple moving average over the trailing `period` values. */
export function sma(values: number[], period: number): (number | null)[] {
  checkPeriod(period);
  const out: (number | null)[] = [];
  let sum = 0;
  values.forEach((v, i) => {
    sum += v;
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : null);
  });
  return out;
}

/** Exponential moving average, seeded with the SMA of the first `period` values. */
export function ema(values: number[], period: number): (number | null)[] {
  checkPeriod(period);
  const k = 2 / (period + 1);
  const out: (number | null)[] = [];
  let prev: number | null = null;
  let seed = 0;
  values.forEach((v, i) => {
    if (i < period) {
      seed += v;
      prev = i === period - 1 ? seed / period : null;
    } else {
      prev = v * k + prev! * (1 - k);
    }
    out.push(prev);
  });
  return out;
}

/** Relative Strength Index (0–100) with Wilder smoothing. Flat input reads 50. */
export function rsi(values: number[], period = 14): (number | null)[] {
  checkPeriod(period);
  const out: (number | null)[] = values.length ? [null] : [];
  let gain = 0;
  let loss = 0;
  const value = () => (gain === 0 && loss === 0 ? 50 : loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const up = Math.max(d, 0);
    const down = Math.max(-d, 0);
    if (i <= period) {
      gain += up / period;
      loss += down / period;
      out.push(i === period ? value() : null);
    } else {
      gain = (gain * (period - 1) + up) / period;
      loss = (loss * (period - 1) + down) / period;
      out.push(value());
    }
  }
  return out;
}

/** Cumulative volume-weighted average of the typical price (high + low + close) / 3. */
export function vwap(candles: Pick<Candle, "high" | "low" | "close" | "volume">[]): (number | null)[] {
  let pv = 0;
  let vol = 0;
  return candles.map((c) => {
    pv += ((c.high + c.low + c.close) / 3) * c.volume;
    vol += c.volume;
    return vol > 0 ? pv / vol : null;
  });
}
