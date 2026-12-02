import { homedir } from 'os'
import { join } from 'path'

// Legacy data root from the pre-rebrand era; migrated once into
// ~/.guanghuan-agent at startup (see utils/migrateLegacyConfigDir.ts).
export const LEGACY_CONFIG_DIR_NAME = '.doge'

export function getGuanghuanConfigDir(): string {
  return process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.guanghuan-agent')
}

export function getGuanghuanGlobalConfigFile(): string {
  return join(getGuanghuanConfigDir(), '.claude.json')
}
