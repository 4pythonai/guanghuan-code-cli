/**
 * Stub for the missing `cachedMicrocompact.ts` module (referenced by
 * microCompact.ts but absent from the restored tree). Provides the minimal
 * shape microCompact.ts expects: a mutable state object with a `pinnedEdits`
 * array plus the three lifecycle functions used by getCachedMCModule().
 *
 * Behavior is a no-op cache: pinnedEdits stays empty, so cached
 * micro-compaction simply never kicks in. This keeps the bundler resolving
 * `import('./cachedMicrocompact.js')` without adding new features.
 */

export type CacheEditsBlock = unknown

export type CachedMCState = {
  pinnedEdits: Array<unknown>
}

export function createCachedMCState(): CachedMCState {
  return {
    pinnedEdits: [],
  }
}

export function markToolsSentToAPI(_state: CachedMCState): void {
  // no-op: original module tracked tool-use blocks already sent to the API
}

export function resetCachedMCState(_state: CachedMCState): void {
  // no-op
}
