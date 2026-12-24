import { z } from "zod";
import { upgradeEvent, upgradeRule } from "@/alerts/legacy";
import { noteDocSchema } from "@/notes/note";
import { MAX_LIST_NAME, MAX_LISTS } from "@/watchlist/lists";
import type { Sector } from "@/data/catalog";
import { MAX_SCREEN_NAME, MAX_SCREENS } from "@/research/screener";
import { SECTORS } from "@/research/universe";
import { MAX_TAG_LENGTH, MAX_TAGS } from "@/watchlist/tags";

/**
 * Schemas for data that arrives from outside the app (backup files, share
 * links). Everything is validated before it touches storage or the screen;
 * unknown fields are dropped.
 */

export const instrumentId = z.string().regex(/^(NSE|BSE):[A-Z0-9&-]{1,20}$/, "unknown instrument id");
const paise = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const iso = z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s)), "not a date");
const id = z.string().min(1).max(100);
const kind = z.enum(["reminder", "target", "stopLoss"]);
const direction = z.enum(["above", "below"]);

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "not a YYYY-MM-DD date");

export const conditionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("price"), direction, threshold: paise }),
  z.object({ type: z.literal("percentChange"), direction, pct: z.number().finite().min(-100).max(10_000).refine((n) => n !== 0, "must not be 0") }),
  z.object({ type: z.literal("prevDayBreak"), direction }),
  z.object({ type: z.literal("week52Break"), direction }),
  z.object({ type: z.literal("maCross"), direction, period: z.union([z.literal(20), z.literal(50), z.literal(200)]) }),
  z.object({ type: z.literal("rsiLevel"), direction, level: z.number().finite().min(1).max(99) }),
  z.object({ type: z.literal("volumeSpike"), multiple: z.number().finite().min(1.1).max(20) }),
]);

// Files and links made before Phase 3 hold flat { direction, threshold } levels: upgrade them first.
export const levelSchema = z.preprocess(upgradeRule, z.object({ instrumentId, kind, condition: conditionSchema }));

export const ruleSchema = z.preprocess(
  upgradeRule,
  z.object({
    id,
    instrumentId,
    kind,
    condition: conditionSchema,
    enabled: z.boolean(),
    bookmarked: z.boolean(),
    createdAt: iso,
    validUntil: day.optional(),
    repeat: z.object({ cooldownMinutes: z.union([z.literal(5), z.literal(15), z.literal(60), z.literal(1440)]) }).optional(),
    firedAt: iso.optional(),
  }),
);

const measured = z.number().finite();
export const eventSchema = z.preprocess(
  upgradeEvent,
  z.object({ id, ruleId: id, instrumentId, kind, condition: conditionSchema, value: measured, level: measured, price: paise, at: iso }),
);

const itemSchema = z.object({
  instrumentId,
  pinned: z.boolean(),
  pinnedAt: iso.optional(),
  position: z.number().int().min(0),
  tags: z.array(z.string().trim().min(1).max(MAX_TAG_LENGTH)).max(MAX_TAGS).optional(),
});

const unique = <T>(xs: T[], key: (x: T) => string) => new Set(xs.map(key)).size === xs.length;

export const listSchema = z.object({
  id,
  name: z.string().trim().min(1).max(MAX_LIST_NAME),
  position: z.number().int().min(0),
  createdAt: iso,
  items: z.array(itemSchema).max(500).refine((xs) => unique(xs, (x) => x.instrumentId), "an instrument appears twice in one list"),
});

export const noteSchema = z.object({
  id: z.string().regex(/^(instrument:(NSE|BSE):[A-Z0-9&-]{1,20}|rule:.{1,100})$/, "unknown note owner"),
  doc: noteDocSchema,
  updatedAt: iso,
});

const pct = z.number().finite().min(-100).max(10_000);

export const screenFiltersSchema = z.object({
  sectors: z.array(z.enum(SECTORS as unknown as [Sector, ...Sector[]])).max(SECTORS.length).optional(),
  minPrice: paise.optional(),
  maxPrice: paise.optional(),
  minChangePct: pct.optional(),
  maxChangePct: pct.optional(),
  near52w: z.enum(["high", "low"]).optional(),
  vsSma50: z.enum(["above", "below"]).optional(),
});

export const savedScreenSchema = z.object({ id, name: z.string().trim().min(1).max(MAX_SCREEN_NAME), filters: screenFiltersSchema, createdAt: iso });

export const userDataSchema = z.object({
  lists: z.array(listSchema).min(1, "needs at least one list").max(MAX_LISTS).refine((xs) => unique(xs, (x) => x.id), "two lists share an id"),
  rules: z.array(ruleSchema).max(5000).refine((xs) => unique(xs, (x) => x.id), "two alerts share an id"),
  history: z.array(eventSchema).max(10_000),
  notes: z.array(noteSchema).max(5000).refine((xs) => unique(xs, (x) => x.id), "two notes share an id"),
  settings: z.object({
    activeListId: id.optional(),
    notifications: z.boolean().optional(),
    savedScreens: z.array(savedScreenSchema).max(MAX_SCREENS).refine((xs) => unique(xs, (x) => x.id), "two screens share an id").optional(),
  }),
});

/** First problem as "rules.0.threshold: Too small…" for a short, specific error message. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  const where = issue.path.length ? `${issue.path.join(".")}: ` : "";
  return `${where}${issue.message}`;
}
