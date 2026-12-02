import { logError } from '../log.js'
import { logForDebugging } from '../debug.js'
import { getGlobalConfig, saveGlobalConfig } from '../config.js'
import { execSyncWithDefaults_DEPRECATED } from '../execFileNoThrowPortable.js'
import { getMacOsKeychainStorageServiceName } from './macOsKeychainHelpers.js'
import { macOsKeychainStorage } from './macOsKeychainStorage.js'
import { plainTextStorage } from './plainTextStorage.js'
import type { SecureStorageData } from './types.js'

/**
 * GuanghuanAgent fork: one-time migration of legacy macOS Keychain credentials into
 * ~/.guanghuan-agent/.credentials.json.
 *
 * Before this fork stopped using the Keychain, secure storage held a single
 * JSON blob under the "Claude Code-credentials" service entry:
 *   { claudeAiOauth, customApiEndpoint, mcpOAuth, pluginSecrets, ... }
 * plus a legacy API key under the bare "Claude Code" entry.
 *
 * This function:
 *   1. runs once per config dir (guarded by GlobalConfig.keychainMigrationDone)
 *   2. reads the Keychain credentials entry (sync spawn — only ever happens once)
 *   3. strips claudeAiOauth (this fork has no claude.ai subscription support)
 *   4. writes the rest into .credentials.json — unless that file already has
 *      data, in which case the file wins (the legacy fallback storage deleted
 *      plaintext whenever a Keychain write succeeded, so coexistence means the
 *      plaintext file is the newer copy)
 *   5. best-effort deletes both Keychain entries
 *
 * Must never break startup — everything is wrapped in try/catch.
 */
export function migrateKeychainToPlainText(): void {
  try {
    if (process.platform !== 'darwin') {
      // Nothing to migrate on platforms that already used plainTextStorage.
      markDone()
      return
    }

    const config = getGlobalConfig()
    if (config.keychainMigrationDone) return

    const keychainData = readKeychainDataSafely()

    if (keychainData && Object.keys(keychainData).length > 0) {
      delete keychainData.claudeAiOauth

      const existingPlain = plainTextStorage.read()
      if (existingPlain === null || Object.keys(existingPlain).length === 0) {
        if (Object.keys(keychainData).length > 0) {
          const result = plainTextStorage.update(keychainData)
          if (!result.success) {
            logForDebugging(
              '[keychain-migration] failed to write .credentials.json; will retry next boot',
              { level: 'warn' },
            )
            // Abort without deleting Keychain data or setting the flag.
            return
          }
          logForDebugging(
            '[keychain-migration] migrated Keychain credentials to ~/.guanghuan-agent/.credentials.json',
          )
        }
      } else {
        logForDebugging(
          '[keychain-migration] .credentials.json already exists; keeping it as-is',
        )
      }
    }

    // Best-effort cleanup of both legacy entries: the credentials blob and
    // the bare legacy API key entry (no suffix).
    try {
      macOsKeychainStorage.delete()
    } catch {}
    try {
      const legacyServiceName = getMacOsKeychainStorageServiceName()
      execSyncWithDefaults_DEPRECATED(
        `security delete-generic-password -a "$USER" -s "${legacyServiceName}"`,
      )
    } catch {}

    markDone()
  } catch (error) {
    // Migration must never block startup.
    logError(error)
  }
}

function readKeychainDataSafely(): SecureStorageData | null {
  try {
    const data = macOsKeychainStorage.read()
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

function markDone(): void {
  try {
    saveGlobalConfig(current =>
      current.keychainMigrationDone
        ? current
        : { ...current, keychainMigrationDone: true },
    )
  } catch (error) {
    logError(error)
  }
}
