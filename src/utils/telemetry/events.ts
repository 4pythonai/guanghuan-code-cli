import { isEnvTruthy } from '../envUtils.js'

function isUserPromptLoggingEnabled() {
  return isEnvTruthy(process.env.OTEL_LOG_USER_PROMPTS)
}

export function redactIfDisabled(content: string): string {
  return isUserPromptLoggingEnabled() ? content : '<REDACTED>'
}

// OTel event logging was removed with the OpenTelemetry dependency; this
// entry point stays as a no-op for call sites.
export async function logOTelEvent(
  _eventName: string,
  _metadata: { [key: string]: string | undefined } = {},
): Promise<void> {
  return
}
