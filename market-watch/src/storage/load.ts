import type { Quote } from "@/domain/types";
import { createMemoryRepository } from "./memory-repository";
import type { Repository, UserData } from "./types";

/** Open storage and read everything; any failure degrades to an empty in-memory repository. */
export async function loadUserState(open: () => Promise<Repository>): Promise<{ repo: Repository; data: UserData; cached: Quote[] }> {
  try {
    const repo = await open();
    const [data, cached] = await Promise.all([repo.loadAll(), repo.loadQuoteCache()]);
    return { repo, data, cached };
  } catch {
    const repo = createMemoryRepository();
    return { repo, data: { lists: [], rules: [], history: [], notes: [], settings: {} }, cached: [] };
  }
}
