import { plainTextStorage } from './plainTextStorage.js'
import type { SecureStorage } from './types.js'

/**
 * Get the appropriate secure storage implementation for the current platform
 *
 * Doge fork: never touches the macOS Keychain. All credentials live in
 * ~/.doge/.credentials.json (plainTextStorage, mode 0600). Legacy keychain
 * data is migrated once at startup (see migrateFromKeychain.ts).
 */
export function getSecureStorage(): SecureStorage {
  return plainTextStorage
}
