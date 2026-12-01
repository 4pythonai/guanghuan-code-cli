/**
 * Session Tracing for Claude Code using OpenTelemetry (BETA)
 *
 * NO-OP COMPATIBILITY LAYER: the OpenTelemetry dependency has been removed
 * from this fork (it talks only to the configured custom provider endpoint),
 * so all tracing entry points are no-ops. Signatures are kept identical to
 * the previous implementation so call sites need no changes.
 *
 * `Span` is a local stand-in type (previously re-exported from
 * `@opentelemetry/api`); a `DummySpan` instance is returned everywhere a
 * real span used to be, keeping the call-site contract intact.
 */

// Local stand-in for the removed OpenTelemetry Span type.
export interface Span {
  spanContext(): { spanId: string }
  setAttributes(attributes: Record<string, unknown>): this
  setAttribute(key: string, value: unknown): this
  addEvent(name: string, attributes?: Record<string, unknown>): this
  recordException(exception: unknown): void
  end(endTime?: unknown): void
}

class DummySpan implements Span {
  spanContext(): { spanId: string } {
    return { spanId: '' }
  }

  setAttributes(_attributes: Record<string, unknown>): this {
    return this
  }

  setAttribute(_key: string, _value: unknown): this {
    return this
  }

  addEvent(_name: string, _attributes?: Record<string, unknown>): this {
    return this
  }

  recordException(_exception: unknown): void {}

  end(_endTime?: unknown): void {}
}

const DUMMY_SPAN = new DummySpan()

export interface LLMRequestNewContext {
  systemPrompt?: string
  querySource?: string
  tools?: string
}

export { isBetaTracingEnabled } from './betaSessionTracing.js'

// Message type for API calls (UserMessage or AssistantMessage)
type APIMessage = import('../../types/message.js').UserMessage | import('../../types/message.js').AssistantMessage

/**
 * Check if enhanced telemetry is enabled.
 * Always false: telemetry initialization was removed with the
 * OpenTelemetry dependency.
 */
export function isEnhancedTelemetryEnabled(): boolean {
  return false
}

/**
 * Start an interaction span. No-op: returns a dummy span.
 */
export function startInteractionSpan(userPrompt: string): Span {
  return DUMMY_SPAN
}

export function endInteractionSpan(): void {}

export function startLLMRequestSpan(
  model: string,
  newContext?: LLMRequestNewContext,
  messagesForAPI?: APIMessage[],
  fastMode?: boolean,
): Span {
  return DUMMY_SPAN
}

export function endLLMRequestSpan(
  span?: Span,
  metadata?: {
    inputTokens?: number
    outputTokens?: number
    cacheReadTokens?: number
    cacheCreationTokens?: number
    success?: boolean
    statusCode?: number
    error?: string
    attempt?: number
    modelResponse?: string
    modelOutput?: string
    thinkingOutput?: string
    hasToolCall?: boolean
    ttftMs?: number
    requestSetupMs?: number
    attemptStartTimes?: number[]
  },
): void {}

export function startToolSpan(
  toolName: string,
  toolAttributes?: Record<string, string | number | boolean>,
  toolInput?: string,
): Span {
  return DUMMY_SPAN
}

export function startToolBlockedOnUserSpan(): Span {
  return DUMMY_SPAN
}

export function endToolBlockedOnUserSpan(
  decision?: string,
  source?: string,
): void {}

export function startToolExecutionSpan(): Span {
  return DUMMY_SPAN
}

export function endToolExecutionSpan(metadata?: {
  success?: boolean
  error?: string
}): void {}

export function endToolSpan(toolResult?: string, resultTokens?: number): void {}

export function addToolContentEvent(
  eventName: string,
  attributes: Record<string, string | number | boolean>,
): void {}

export function getCurrentSpan(): Span | null {
  return null
}

export async function executeInSpan<T>(
  spanName: string,
  fn: (span: Span) => Promise<T>,
  attributes?: Record<string, string | number | boolean>,
): Promise<T> {
  return fn(DUMMY_SPAN)
}

export function startHookSpan(
  hookEvent: string,
  hookName: string,
  numHooks: number,
  hookDefinitions: string,
): Span {
  return DUMMY_SPAN
}

export function endHookSpan(
  span: Span,
  metadata?: {
    numSuccess?: number
    numBlocking?: number
    numNonBlockingError?: number
    numCancelled?: number
  },
): void {}
