import { openIdbRepository } from "./idb-repository";
import { createMemoryRepository } from "./memory-repository";

export { HISTORY_LIMIT, type Repository, type UserData } from "./types";
import type { Repository } from "./types";

/**
 * Open browser storage. `undefined` uses the global IndexedDB; `null` (or any
 * failure to open) gives a non-persistent in-memory repository.
 */
export async function openRepository(factory: IDBFactory | null | undefined = globalThis.indexedDB): Promise<Repository> {
  if (factory) {
    try {
      return await openIdbRepository(factory);
    } catch {
      // fall through to memory
    }
  }
  return createMemoryRepository();
}
