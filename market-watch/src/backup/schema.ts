import { z } from "zod";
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

export const levelSchema = z.object({ instrumentId, kind, direction, threshold: paise });

export const ruleSchema = z.object({
  id,
  instrumentId,
  kind,
  direction,
  threshold: paise,
  enabled: z.boolean(),
  bookmarked: z.boolean(),
  createdAt: iso,
  firedAt: iso.optional(),
});

export const eventSchema = z.object({ id, ruleId: id, instrumentId, kind, direction, threshold: paise, price: paise, at: iso });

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
