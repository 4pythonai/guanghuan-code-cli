/**
 * 1P event logging shim (GuanghuanAgent fork).
 *
 * The upstream OpenTelemetry-based pipeline was removed: this fork talks only
 * to the company's private LLM endpoint and has no first-party event logging
 * backend to export to. All entry points are retained with identical
 * signatures so call sites keep compiling; they are no-ops (or return
 * "disabled") at runtime.
 */

import { logForDebugging } from '../../utils/debug.js'

export type EventSamplingConfig = {
  [eventName: string]: {
    sample_rate: number
  }
}

export function getEventSamplingConfig(): EventSamplingConfig {
  return {}
}

export function shouldSampleEvent(_eventName: string): number | null {
  return null
}

export function is1PEventLoggingEnabled(): boolean {
  return false
}

export function initialize1PEventLogging(): void {}

export async function reinitialize1PEventLoggingIfConfigChanged(): Promise<void> {}

export async function shutdown1PEventLogging(): Promise<void> {}

export function logEventTo1P(
  eventName: string,
  _metadata: Record<string, number | boolean | undefined> = {},
): void {
  if (process.env.USER_TYPE === 'ant') {
    logForDebugging(`[ANT-ONLY] 1P event (disabled): ${eventName}`)
  }
}
