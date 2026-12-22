import { openIdbRepository } from "./idb-repository";
import { createMemoryRepository } from "./memory-repository";

export { HISTORY_LIMIT, type Repository, type UserData } from "./types";
import type { Repository } from "./types";

/**
 * Open browser storage. `undefined` uses the global IndexedDB; `null` (or any
 * failure to open) gives a non-persistent in-memory repository.
 */
export async function openRepository(factory?: IDBFactory | null): Promise<Repository> {
  try {
    // Reading globalThis.indexedDB can itself throw (SecurityError) when storage is blocked.
    const f = factory === undefined ? globalThis.indexedDB : factory;
    if (f) return await openIdbRepository(f);
  } catch {
    // fall through to memory
  }
  return createMemoryRepository();
}
