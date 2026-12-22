import { test, expect } from "bun:test";
import { loadUserState } from "./load";
import { createMemoryRepository } from "./memory-repository";
import { openRepository } from "./repository";
import type { Repository } from "./types";

test("loadUserState falls back to memory when loadAll rejects", async () => {
  const broken: Repository = { ...createMemoryRepository(), persistent: true, loadAll: () => Promise.reject(new Error("UnknownError")) };
  const out = await loadUserState(async () => broken);
  expect(out.repo.persistent).toBe(false);
  expect(out.data).toEqual({ lists: [], rules: [], history: [], notes: [], settings: {} });
  expect(out.cached).toEqual([]);
});

test("loadUserState falls back to memory when opening throws", async () => {
  const out = await loadUserState(() => Promise.reject(new Error("SecurityError")));
  expect(out.repo.persistent).toBe(false);
});

test("openRepository falls back when reading globalThis.indexedDB throws", async () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, get() { throw new Error("SecurityError"); } });
  try {
    expect((await openRepository()).persistent).toBe(false);
  } finally {
    if (desc) Object.defineProperty(globalThis, "indexedDB", desc);
    else delete (globalThis as { indexedDB?: unknown }).indexedDB;
  }
});
