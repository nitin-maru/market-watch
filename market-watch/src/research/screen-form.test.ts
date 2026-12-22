import { expect, test } from "bun:test";
import { EMPTY_FORM, formFromFilters, readScreenForm } from "./screen-form";

test("valid fields become filters (prices in paise) and the form can be saved", () => {
  const r = readScreenForm({ ...EMPTY_FORM, sectors: ["IT"], minPrice: "1,500", minChange: "1.5", near52w: "high" });
  expect(r.filters).toEqual({ sectors: ["IT"], minPrice: 150000, minChangePct: 1.5, near52w: "high" });
  expect(r.canSave).toBe(true);
});

test("an unreadable field is reported, left out of the filters, and blocks saving", () => {
  const r = readScreenForm({ ...EMPTY_FORM, minPrice: "abc", maxChange: "lots" });
  expect(r.errors.minPrice).toBe("Enter a price like 1,250.50");
  expect(r.errors.maxChange).toBe("Enter a percentage like 1.5 or -2");
  expect(r.filters).toEqual({});
  expect(r.canSave).toBe(false);
});

test("a saved screen fills the form back in", () => {
  expect(formFromFilters({ minPrice: 150000, maxChangePct: -1, vsSma50: "below" })).toEqual({
    ...EMPTY_FORM, minPrice: "1500.00", maxChange: "-1", vsSma50: "below",
  });
});
