/**
 * Feature-flag cache shim (GuanghuanAgent fork).
 *
 * The upstream GrowthBook client was removed: this fork talks only to the
 * company's private LLM endpoint, so remote feature flags / experiments /
 * dynamic configs have no server to come from. All getters now resolve from
 * the on-disk cache written by previous versions (and otherwise return the
 * caller-supplied default).
 *
 * The exported surface is intentionally identical to the old module so the
 * ~120 call sites keep compiling unchanged. Setters that wrote remote state
 * are now no-ops.
 */

import { isEqual } from 'lodash-es'
import { getGlobalConfig, saveGlobalConfig } from '../../utils/config.js'
import { logError } from '../../utils/log.js'
import { createSignal } from '../../utils/signal.js'
import { jsonStringify } from '../../utils/slowOperations.js'
import { logForDebugging } from '../../utils/debug.js'
import { toError } from '../../utils/errors.js'

/** Kept for type compatibility with firstPartyEventLogger. */
export type GrowthBookUserAttributes = {
  id: string
  sessionId: string
  deviceID: string
  platform: 'win32' | 'darwin' | 'linux'
  apiBaseUrlHost?: string
  organizationUUID?: string
  accountUUID?: string
  userType?: string
  subscriptionType?: string
  rateLimitTier?: string
  firstTokenTime?: number
  email?: string
  appVersion?: string
  github?: { actor?: string; repository?: string }
}

type GrowthBookRefreshListener = () => void | Promise<void>

const refreshed = createSignal()

function callSafe(listener: GrowthBookRefreshListener): void {
  try {
    void Promise.resolve(listener()).catch(e => {
      logError(e)
    })
  } catch (e) {
    logError(e)
  }
}

/**
 * Register a callback to fire when feature values refresh. There are no
 * remote refreshes anymore, so listeners registered after startup never
 * fire; to preserve the catch-up semantics callers relied on, fire once on
 * the next microtask.
 */
export function onGrowthBookRefresh(
  listener: GrowthBookRefreshListener,
): () => void {
  setImmediate(() => callSafe(listener))
  return () => {}
}

export function hasGrowthBookEnvOverride(_feature: string): boolean {
  return false
}

/** Enumerate cached features (disk cache only, no remote payload). */
export function getAllGrowthBookFeatures(): Record<string, unknown> {
  try {
    return getGlobalConfig().cachedGrowthBookFeatures ?? {}
  } catch {
    return {}
  }
}

export function getGrowthBookConfigOverrides(): Record<string, unknown> {
  return {}
}

export function setGrowthBookConfigOverride(_feature: string, _value: unknown): void {}

export function clearGrowthBookConfigOverrides(): void {}

/** Read the disk cache synchronously. Never blocks, never hits the network. */
export function getFeatureValue_CACHED_MAY_BE_STALE<T>(
  feature: string,
  defaultValue: T,
): T {
  try {
    const cached = getGlobalConfig().cachedGrowthBookFeatures?.[feature]
    return cached !== undefined ? (cached as T) : defaultValue
  } catch {
    return defaultValue
  }
}

export function getFeatureValue_CACHED_WITH_REFRESH<T>(
  feature: string,
  defaultValue: T,
  _refreshIntervalMs: number,
): T {
  return getFeatureValue_CACHED_MAY_BE_STALE(feature, defaultValue)
}

export async function getFeatureValue_DEPRECATED<T>(
  feature: string,
  defaultValue: T,
): Promise<T> {
  return getFeatureValue_CACHED_MAY_BE_STALE(feature, defaultValue)
}

export function checkStatsigFeatureGate_CACHED_MAY_BE_STALE(
  gate: string,
): boolean {
  try {
    const config = getGlobalConfig()
    const gbCached = config.cachedGrowthBookFeatures?.[gate]
    if (gbCached !== undefined) {
      return Boolean(gbCached)
    }
    return config.cachedStatsigGates?.[gate] ?? false
  } catch {
    return false
  }
}

export async function checkSecurityRestrictionGate(
  gate: string,
): Promise<boolean> {
  return checkStatsigFeatureGate_CACHED_MAY_BE_STALE(gate)
}

export async function checkGate_CACHED_OR_BLOCKING(
  gate: string,
): Promise<boolean> {
  return checkStatsigFeatureGate_CACHED_MAY_BE_STALE(gate)
}

export async function getDynamicConfig_BLOCKS_ON_INIT<T>(
  configName: string,
  defaultValue: T,
): Promise<T> {
  return getFeatureValue_CACHED_MAY_BE_STALE(configName, defaultValue)
}

export function getDynamicConfig_CACHED_MAY_BE_STALE<T>(
  configName: string,
  defaultValue: T,
): T {
  return getFeatureValue_CACHED_MAY_BE_STALE(configName, defaultValue)
}

/** No client to reset; kept so call sites keep working. */
export function resetGrowthBook(): void {}

export async function initializeGrowthBook(): Promise<null> {
  return null
}

export function refreshGrowthBookAfterAuthChange(): void {}

export async function refreshGrowthBookFeatures(): Promise<void> {}

export function setupPeriodicGrowthBookRefresh(): void {}

export function stopPeriodicGrowthBookRefresh(): void {}

/** Debug helper mirroring the old ant-only logging shape. */
export function debugLogFeatureValue(feature: string, value: unknown): void {
  logForDebugging(`FeatureValue("${feature}") = ${jsonStringify(value)}`)
}

// Keep lodash import used in a trivially cheap way to preserve parity with
// the old override-change detection semantics.
export function featureValuesEqual(a: unknown, b: unknown): boolean {
  return isEqual(a, b)
}

// Preserve saveGlobalConfig parity: the old module wrote disk cache; nothing
// writes remote state anymore.
export function syncFeatureCacheToDisk(): void {
  try {
    saveGlobalConfig(current => ({ ...current }))
  } catch (e) {
    logError(toError(e))
  }
}
