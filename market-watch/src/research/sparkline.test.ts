import { expect, test } from "bun:test";
import { rangePosition, sparklinePath } from "./sparkline";

test("rangePosition is clamped to 0..1", () => {
  expect(rangePosition(150, 100, 200)).toBe(0.5);
  expect(rangePosition(250, 100, 200)).toBe(1);
  expect(rangePosition(50, 100, 200)).toBe(0);
});

test("rangePosition: missing bounds give null, a flat range sits in the middle", () => {
  expect(rangePosition(100, undefined, 200)).toBeNull();
  expect(rangePosition(100, 100, undefined)).toBeNull();
  expect(rangePosition(100, 100, 100)).toBe(0.5);
});

test("sparklinePath spreads x evenly and puts the high at the top", () => {
  expect(sparklinePath([1, 3, 2], 100, 20)).toBe("M0,20 L50,0 L100,10");
});

test("sparklinePath: fewer than two points draws nothing; flat draws the midline", () => {
  expect(sparklinePath([5], 100, 20)).toBe("");
  expect(sparklinePath([], 100, 20)).toBe("");
  expect(sparklinePath([7, 7], 100, 20)).toBe("M0,10 L100,10");
});

test("sparklinePath rounds to 2 decimals and never emits NaN", () => {
  const d = sparklinePath([1, 2, 3, 4, 5, 6, 7], 80, 24);
  expect(d).toContain("L13.33,");
  for (const xs of [[1, 1, 1], [0, 0], [1, 2]]) expect(sparklinePath(xs, 80, 24)).not.toContain("NaN");
});
