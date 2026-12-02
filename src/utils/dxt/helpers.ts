/**
 * DXT manifest helpers (GuanghuanAgent fork).
 *
 * @anthropic-ai/mcpb was removed along with remote plugin bundling support.
 * Manifest validation is now a shallow structural check — enough to read
 * author/name/version off a local manifest.json without the zod v3 schema
 * barrel.
 */

import { errorMessage } from '../errors.js'
import { jsonParse } from '../slowOperations.js'

/** Minimal manifest shape read by the CLI (subset of the old McpbManifest). */
export type McpbManifest = {
  dxt_version?: string
  name: string
  version?: string
  author?: { name?: string }
  server?: unknown
  user_config?: Record<string, McpbUserConfigurationOption>
  [key: string]: unknown
}

export type McpbUserConfigurationOption = {
  type?: string
  title?: string
  description?: string
  required?: boolean
  sensitive?: boolean
  multiple?: boolean
  min?: number
  max?: number
  default?: unknown
  [key: string]: unknown
}

/**
 * Parses and validates a DXT manifest from a JSON object.
 */
export async function validateManifest(
  manifestJson: unknown,
): Promise<McpbManifest> {
  if (typeof manifestJson !== 'object' || manifestJson === null) {
    throw new Error('Invalid manifest: expected an object')
  }
  const obj = manifestJson as Record<string, unknown>
  if (typeof obj.name !== 'string' || obj.name.length === 0) {
    throw new Error('Invalid manifest: name is required')
  }
  return manifestJson as McpbManifest
}

/**
 * Parses and validates a DXT manifest from raw text data.
 */
export async function parseAndValidateManifestFromText(
  manifestText: string,
): Promise<McpbManifest> {
  let manifestJson: unknown

  try {
    manifestJson = jsonParse(manifestText)
  } catch (error) {
    throw new Error(`Invalid JSON in manifest.json: ${errorMessage(error)}`)
  }

  return validateManifest(manifestJson)
}

/**
 * Parses and validates a DXT manifest from raw binary data.
 */
export async function parseAndValidateManifestFromBytes(
  manifestData: Uint8Array,
): Promise<McpbManifest> {
  const manifestText = new TextDecoder().decode(manifestData)
  return parseAndValidateManifestFromText(manifestText)
}

/**
 * Generates an extension ID from author name and extension name.
 * Uses the same algorithm as the directory backend for consistency.
 */
export function generateExtensionId(
  manifest: McpbManifest,
  prefix?: 'local.unpacked' | 'local.dxt',
): string {
  const sanitize = (str: string) =>
    str
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-_.]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')

  const authorName = manifest.author?.name ?? ''
  const extensionName = manifest.name

  const sanitizedAuthor = sanitize(authorName)
  const sanitizedName = sanitize(extensionName)

  return prefix
    ? `${prefix}.${sanitizedAuthor}.${sanitizedName}`
    : `${sanitizedAuthor}.${sanitizedName}`
}
