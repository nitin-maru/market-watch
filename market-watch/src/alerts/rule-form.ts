import { parseRupees } from "@/domain/money";
import type { AlertRule, Direction, RepeatMinutes, RuleKind } from "@/domain/types";
import { num, type Condition, type ConditionType, type MaPeriod } from "./conditions";
import { defaultDirection } from "./rules";

/** The alert editor's fields as typed (text stays text until read). */
export type RuleForm = {
  kind: RuleKind;
  type: ConditionType;
  direction: Direction;
  price: string;
  pct: string;
  period: MaPeriod;
  level: string;
  multiple: string;
  validUntil: string;
  repeat: "" | `${RepeatMinutes}`;
};

export const CONDITION_LABEL: Record<ConditionType, string> = {
  price: "Price",
  percentChange: "% change",
  prevDayBreak: "Yesterday's high/low",
  week52Break: "52-week high/low",
  maCross: "Moving average",
  rsiLevel: "RSI",
  volumeSpike: "Volume spike",
};

type Value = Pick<AlertRule, "kind" | "condition" | "validUntil" | "repeat">;
type Errors = Partial<Record<keyof RuleForm, string>>;

export function formFromRule(r: AlertRule | undefined, defaults: Partial<RuleForm> = {}): RuleForm {
  const kind = r?.kind ?? defaults.kind ?? "target";
  const f: RuleForm = {
    kind, type: "price", direction: defaultDirection(kind), price: "", pct: "", period: 50, level: "70", multiple: "2",
    validUntil: r?.validUntil ?? "", repeat: r?.repeat ? (String(r.repeat.cooldownMinutes) as RuleForm["repeat"]) : "",
  };
  if (r) {
    const c = r.condition;
    f.type = c.type;
    if (c.type !== "volumeSpike") f.direction = c.direction;
    if (c.type === "price") f.price = (c.threshold / 100).toFixed(2);
    if (c.type === "percentChange") f.pct = num(Math.abs(c.pct));
    if (c.type === "maCross") f.period = c.period;
    if (c.type === "rsiLevel") f.level = num(c.level);
    if (c.type === "volumeSpike") f.multiple = num(c.multiple);
  }
  return { ...f, ...defaults };
}

const number = (s: string) => {
  const t = s.trim().replace(/%$/, "");
  return t === "" ? NaN : Number(t);
};

/** Turn the form into an alert's condition and options, or say what's wrong with which field. */
export function readRuleForm(f: RuleForm, today: string): { ok: true; value: Value } | { ok: false; errors: Errors } {
  const errors: Errors = {};
  let condition: Condition | undefined;
  let d = f.direction;
  switch (f.type) {
    case "price": {
      const p = parseRupees(f.price);
      if (p.ok) condition = { type: "price", direction: d, threshold: p.paise };
      else errors.price = p.error;
      break;
    }
    case "percentChange": {
      const typed = number(f.pct.replace("−", "-"));
      // A typed sign wins over the radio: "-3" is always a fall, never a silent "rises 3%".
      if (typed < 0) d = "below";
      const n = Math.abs(typed);
      if (Number.isFinite(n) && n > 0 && n <= (d === "below" ? 100 : 10_000)) condition = { type: "percentChange", direction: d, pct: d === "below" ? -n : n };
      else errors.pct = "Enter a percentage like 2 or 2.5";
      break;
    }
    case "prevDayBreak":
    case "week52Break":
      condition = { type: f.type, direction: d };
      break;
    case "maCross":
      condition = { type: "maCross", direction: d, period: f.period };
      break;
    case "rsiLevel": {
      const n = number(f.level);
      if (n >= 1 && n <= 99) condition = { type: "rsiLevel", direction: d, level: n };
      else errors.level = "Enter a number from 1 to 99";
      break;
    }
    case "volumeSpike": {
      const n = number(f.multiple);
      if (n >= 1.1 && n <= 20) condition = { type: "volumeSpike", multiple: n };
      else errors.multiple = "Enter a multiple from 1.1 to 20";
      break;
    }
  }
  if (f.validUntil && (!/^\d{4}-\d{2}-\d{2}$/.test(f.validUntil) || f.validUntil < today)) errors.validUntil = "Pick today or a later date";
  if (!condition || Object.keys(errors).length) return { ok: false, errors };
  const value: Value = { kind: f.kind, condition };
  if (f.validUntil) value.validUntil = f.validUntil;
  if (f.repeat) value.repeat = { cooldownMinutes: Number(f.repeat) as RepeatMinutes };
  return { ok: true, value };
}

/** An alert opened for editing that is already invalid (e.g. past its Valid until date) shows why at once, not only after Save. */
export function showErrorsAtOpen(f: RuleForm, today: string): boolean {
  return !!f.validUntil && !readRuleForm(f, today).ok;
}
