import { existsSync, readdirSync, renameSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { logForDebugging } from './debug.js'
import { LEGACY_CONFIG_DIR_NAME } from './guanghuanConfigDir.js'

/**
 * One-time migration of the pre-rebrand data root: move ~/.doge to
 * ~/.guanghuan-agent so existing sessions, credentials and provider config
 * survive the rename.
 *
 * Rules:
 * - Skipped entirely when CLAUDE_CONFIG_DIR is set (user manages their own root).
 * - Skipped when the legacy dir does not exist or the new dir already exists
 *   (never overwrite anything the new layout already holds).
 * - Only moves the directory when the new location is absent; partial legacy
 *   trees are moved wholesale so no per-file merge logic is needed.
 */
export function migrateLegacyConfigDir(): void {
  if (process.env.CLAUDE_CONFIG_DIR) return
  try {
    const home = homedir()
    const legacyDir = join(home, LEGACY_CONFIG_DIR_NAME)
    const newDir = join(home, '.guanghuan-agent')
    if (!existsSync(legacyDir) || existsSync(newDir)) return
    // Defensive: refuse to rename a non-directory (e.g. a stray file).
    if (!readdirSync(legacyDir)) return
    renameSync(legacyDir, newDir)
    logForDebugging(`Migrated ${legacyDir} -> ${newDir}`)
  } catch (error) {
    // Migration is best-effort: a failure must never block startup. The next
    // run will simply start with an empty ~/.guanghuan-agent.
    logForDebugging(`Legacy config dir migration failed: ${error}`)
  }
}
