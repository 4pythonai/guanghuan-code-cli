import type {
  BetaMessage,
  BetaMessageParam,
  BetaRawMessageStreamEvent,
  BetaToolChoiceAuto,
  BetaToolChoiceTool,
  BetaToolUnion,
} from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import type { EffortValue } from 'src/utils/effort.js'
import {
  getToolDefinitions,
  joinBaseUrl,
  parseSSEChunk,
  toBlocks,
  type OpenAICompatConfig,
} from './openaiCompat.js'

type OpenAIResponsesInputPart =
  | { type: 'input_text'; text: string }
  | { type: 'input_image'; image_url: string }
  | { type: 'output_text'; text: string }

type OpenAIResponsesInputItem = {
  type: string
  role?: 'system' | 'user' | 'assistant'
  content?: OpenAIResponsesInputPart[]
  call_id?: string
  name?: string
  arguments?: string
  output?: string
}

type OpenAIResponsesRequest = {
  model: string
  input: OpenAIResponsesInputItem[]
  stream?: boolean
  temperature?: number
  max_output_tokens?: number
  tools?: Array<{
    type: 'function'
    name: string
    description?: string
    parameters?: unknown
  }>
  tool_choice?: 'auto' | 'required' | { type: 'function'; name: string }
  reasoning?: {
    effort?: 'low' | 'medium' | 'high'
    summary?: 'auto'
  }
}

type OpenAIResponsesEvent = {
  type?: string
  response_id?: string
  item_id?: string
  output_index?: number
  item?: Record<string, unknown>
  delta?: string
  arguments_delta?: string
  // response.function_call_arguments.done carries the complete arguments
  arguments?: string
  // response.function_call_arguments.done carries the function name
  name?: string
  summary?: Array<{ text?: string }>
  part?: {
    type?: string
    text?: string
    summary?: Array<{ text?: string }>
  }
  response?: {
    id?: string
    status?: string
    usage?: {
      input_tokens?: number
      output_tokens?: number
    }
  }
}

type ToolState = {
  id: string
  name: string
  anthropicIndex: number
  arguments: string
}

function mapEffortToResponsesReasoning(
  effort?: EffortValue,
): OpenAIResponsesRequest['reasoning'] | undefined {
  if (effort === 'none') return undefined
  if (effort === 'low' || effort === 'medium' || effort === 'high') {
    return {
      effort,
      summary: 'auto',
    }
  }
  if (effort === 'max' || typeof effort === 'number') {
    return {
      effort: 'high',
      summary: 'auto',
    }
  }
  return {
    effort: 'medium',
    summary: 'auto',
  }
}

function toDataUrl(mediaType: string, data: string): string {
  return `data:${mediaType};base64,${data}`
}

function mapAnthropicUserBlocksToResponsesContent(
  blocks: Array<Record<string, unknown>>,
): OpenAIResponsesInputPart[] {
  return blocks.flatMap(block => {
    if (block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
      return [{ type: 'input_text' as const, text: block.text }]
    }
    if (
      block.type === 'image' &&
      block.source &&
      typeof block.source === 'object' &&
      (block.source as Record<string, unknown>).type === 'base64' &&
      typeof (block.source as Record<string, unknown>).media_type === 'string' &&
      typeof (block.source as Record<string, unknown>).data === 'string'
    ) {
      return [{
        type: 'input_image' as const,
        image_url: toDataUrl(
          String((block.source as Record<string, unknown>).media_type),
          String((block.source as Record<string, unknown>).data),
        ),
      }]
    }
    return []
  })
}

function getResponsesToolDefinitions(tools?: BetaToolUnion[]): OpenAIResponsesRequest['tools'] {
  const definitions = getToolDefinitions(tools)
  if (!definitions) return undefined
  return definitions.map(tool => ({
    type: 'function' as const,
    name: tool.function.name,
    description: tool.function.description,
    parameters: tool.function.parameters,
  }))
}

export function convertAnthropicRequestToOpenAIResponses(input: {
  model: string
  system?: string | Array<{ type?: string; text?: string }>
  messages: BetaMessageParam[]
  tools?: BetaToolUnion[]
  tool_choice?: BetaToolChoiceAuto | BetaToolChoiceTool
  temperature?: number
  max_tokens?: number
  thinking?: {
    type?: 'enabled' | 'disabled' | 'adaptive'
    budget_tokens?: number
  }
  effort?: EffortValue
}): OpenAIResponsesRequest {
  const configuredModel = process.env.ANTHROPIC_MODEL?.trim()
  const targetModel = configuredModel || input.model
  const items: OpenAIResponsesInputItem[] = []

  if (input.system) {
    const systemText = Array.isArray(input.system)
      ? input.system.map(block => block.text ?? '').join('\n')
      : input.system
    if (systemText) {
      items.push({
        type: 'message',
        role: 'system',
        content: [{ type: 'input_text', text: systemText }],
      })
    }
  }

  for (const message of input.messages) {
    const blocks = toBlocks(message.content)

    if (message.role === 'user') {
      const toolResults = blocks.filter(block => block.type === 'tool_result')
      for (const result of toolResults) {
        const toolUseId =
          typeof result.tool_use_id === 'string' ? result.tool_use_id : undefined
        const content = result.content
        items.push({
          type: 'function_call_output',
          call_id: toolUseId,
          output: typeof content === 'string' ? content : JSON.stringify(content),
        })
      }

      const userContent = mapAnthropicUserBlocksToResponsesContent(
        blocks.filter(block => block.type !== 'tool_result') as Array<Record<string, unknown>>,
      )
      if (userContent.length > 0) {
        items.push({
          type: 'message',
          role: 'user',
          content: userContent,
        })
      }
      continue
    }

    const text = blocks
      .filter(block => block.type === 'text')
      .map(block => (typeof block.text === 'string' ? block.text : ''))
      .join('')

    if (text) {
      items.push({
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text }],
      })
    }

    const toolCalls = blocks.filter(block => block.type === 'tool_use')
    for (const toolCall of toolCalls) {
      items.push({
        type: 'function_call',
        call_id: String(toolCall.id),
        name: String(toolCall.name),
        arguments:
          typeof toolCall.input === 'string'
            ? toolCall.input
            : JSON.stringify(toolCall.input ?? {}),
      })
    }
  }

  return {
    model: targetModel,
    input: items,
    temperature: input.temperature,
    max_output_tokens: input.max_tokens,
    ...(getResponsesToolDefinitions(input.tools)
      ? { tools: getResponsesToolDefinitions(input.tools) }
      : {}),
    ...(input.tool_choice?.type === 'tool'
      ? {
          tool_choice: {
            type: 'function' as const,
            name: input.tool_choice.name,
          },
        }
      : input.tool_choice?.type === 'auto'
        ? { tool_choice: 'auto' as const }
        : {}),
    ...(input.thinking?.type === 'enabled' || input.thinking?.type === 'adaptive'
      ? {
          ...(mapEffortToResponsesReasoning(input.effort)
            ? { reasoning: mapEffortToResponsesReasoning(input.effort) }
            : {}),
        }
      : {}),
  }
}

export async function createOpenAIResponsesStream(
  config: OpenAICompatConfig,
  request: OpenAIResponsesRequest,
  signal?: AbortSignal,
): Promise<ReadableStreamDefaultReader<Uint8Array>> {
  const response = await (config.fetch ?? globalThis.fetch)(
    joinBaseUrl(config.baseURL, '/responses'),
    {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey}`,
        ...config.headers,
      },
      body: JSON.stringify({ ...request, stream: true }),
    },
  )

  if (!response.ok || !response.body) {
    let responseText = ''
    try {
      responseText = await response.text()
    } catch {
      responseText = ''
    }
    throw new Error(
      `OpenAI Responses compatible request failed with status ${response.status}${responseText ? `: ${responseText}` : ''}`,
    )
  }

  return response.body.getReader()
}

function getEventTextDelta(event: OpenAIResponsesEvent): string | undefined {
  // Only stream from *.delta events. Part/item lifecycle events (*.done)
  // carry the complete text and would duplicate what the deltas already
  // emitted.
  if (!event.type?.endsWith('.delta')) return undefined
  if (typeof event.delta === 'string' && event.delta.length > 0) return event.delta
  return undefined
}

function getEventThinkingDelta(event: OpenAIResponsesEvent): string | undefined {
  // Same rule as text: only *.delta events stream reasoning content.
  if (!event.type?.endsWith('.delta')) return undefined
  if (!event.type.includes('reasoning')) return undefined
  if (typeof event.delta === 'string' && event.delta.length > 0) return event.delta
  return undefined
}

function getItemId(event: OpenAIResponsesEvent): string | undefined {
  if (typeof event.item_id === 'string' && event.item_id.length > 0) {
    return event.item_id
  }
  // Item lifecycle events carry the id inside the item object
  const item = event.item ?? {}
  const itemId = (item as Record<string, unknown>).id
  return typeof itemId === 'string' && itemId.length > 0 ? itemId : undefined
}

function getEventName(event: OpenAIResponsesEvent): string | undefined {
  if (typeof event.name === 'string' && event.name.length > 0) return event.name
  const item = event.item ?? {}
  return typeof item.name === 'string' && item.name.length > 0
    ? item.name
    : undefined
}

function isFunctionCallItem(event: OpenAIResponsesEvent): boolean {
  const item = event.item
  if (!item || typeof item !== 'object') return false
  return (item as Record<string, unknown>).type === 'function_call'
}

export async function* createAnthropicStreamFromOpenAIResponses(input: {
  reader: ReadableStreamDefaultReader<Uint8Array>
  model: string
}): AsyncGenerator<BetaRawMessageStreamEvent, BetaMessage, void> {
  const decoder = new TextDecoder()
  let buffer = ''
  let started = false
  let textStarted = false
  let textContentIndex: number | null = null
  let thinkingStarted = false
  let thinkingContentIndex: number | null = null
  let nextContentIndex = 0
  let emittedAnyContent = false
  let promptTokens = 0
  let completionTokens = 0
  let responseId = 'openai-responses-compat'
  let stopReason: BetaMessage['stop_reason'] = 'end_turn'
  // Function call items are keyed by both call_id and item_id: the item
  // lifecycle events (response.output_item.added/done) carry call_id + name,
  // while argument events (response.function_call_arguments.delta/done) only
  // carry item_id. Aliasing both keys to one ToolState keeps a single
  // content block per function call.
  const toolStateByKey = new Map<string, ToolState>()
  const toolStatesInOrder: ToolState[] = []

  const ensureToolState = (
    keys: Array<string | undefined>,
    name?: string,
  ): { state: ToolState; created: boolean } | undefined => {
    const validKeys = keys.filter(
      (key): key is string => typeof key === 'string' && key.length > 0,
    )
    if (validKeys.length === 0) return undefined
    // Check every alias before creating a new state — argument events may
    // identify the call by item_id while the lifecycle event registered it
    // under call_id or output_index.
    let state: ToolState | undefined
    for (const key of validKeys) {
      const existing = toolStateByKey.get(key)
      if (existing) {
        state = existing
        break
      }
    }
    let created = false
    if (!state) {
      state = {
        id: validKeys[0],
        name: name ?? '',
        anthropicIndex: nextContentIndex,
        arguments: '',
      }
      toolStatesInOrder.push(state)
      nextContentIndex += 1
      created = true
    }
    if (name && state.name !== name) {
      state.name = name
    }
    for (const key of validKeys) {
      if (!toolStateByKey.has(key)) {
        toolStateByKey.set(key, state)
      }
    }
    return { state, created }
  }

  while (true) {
    const { done, value } = await input.reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parsed = parseSSEChunk(buffer)
    buffer = parsed.remainder

    for (const rawEvent of parsed.events) {
      const dataLines = rawEvent
        .split('\n')
        .filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trim())

      for (const data of dataLines) {
        if (!data || data === '[DONE]') continue
        const event = JSON.parse(data) as OpenAIResponsesEvent
        if (!event || typeof event !== 'object') {
          throw new Error(
            `[openaiResponsesCompat] invalid stream event: ${String(data).slice(0, 500)}`,
          )
        }

        responseId = event.response?.id ?? event.response_id ?? responseId

        if (!started) {
          started = true
          promptTokens = event.response?.usage?.input_tokens ?? 0
          yield {
            type: 'message_start',
            message: {
              id: responseId,
              type: 'message',
              role: 'assistant',
              model: input.model,
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: {
                input_tokens: promptTokens,
                output_tokens: 0,
              },
            },
          } as BetaRawMessageStreamEvent
        }

        const eventType = event.type ?? ''
        const textDelta = getEventTextDelta(event)
        const thinkingDelta = getEventThinkingDelta(event)
        if (thinkingDelta && eventType.includes('reasoning')) {
          if (!thinkingStarted) {
            thinkingStarted = true
            thinkingContentIndex = nextContentIndex
            nextContentIndex += 1
            yield {
              type: 'content_block_start',
              index: thinkingContentIndex,
              content_block: {
                type: 'thinking',
                thinking: '',
                signature: '',
              },
            } as BetaRawMessageStreamEvent
          }

          yield {
            type: 'content_block_delta',
            index: thinkingContentIndex ?? 0,
            delta: {
              type: 'thinking_delta',
              thinking: thinkingDelta,
            },
          } as BetaRawMessageStreamEvent
          emittedAnyContent = true
        }
        // Reasoning delta event types (e.g. response.reasoning_summary_text.delta)
        // also contain "text"; without this guard the same reasoning text is
        // emitted twice — once into the thinking block and again into the
        // visible text block, leaking the model's chain of thought to the UI.
        if (
          textDelta &&
          !eventType.includes('reasoning') &&
          (eventType.includes('text') || eventType.includes('content_part'))
        ) {
          if (!textStarted) {
            textStarted = true
            textContentIndex = nextContentIndex
            nextContentIndex += 1
            yield {
              type: 'content_block_start',
              index: textContentIndex,
              content_block: {
                type: 'text',
                text: '',
              },
            } as BetaRawMessageStreamEvent
          }

          yield {
            type: 'content_block_delta',
            index: textContentIndex ?? 0,
            delta: {
              type: 'text_delta',
              text: textDelta,
            },
          } as BetaRawMessageStreamEvent
          emittedAnyContent = true
        }

        // Item lifecycle events for function calls: response.output_item.added
        // carries call_id + name (and occasionally complete arguments);
        // response.output_item.done carries the complete arguments.
        if (
          (eventType === 'response.output_item.added' ||
            eventType === 'response.output_item.done') &&
          isFunctionCallItem(event)
        ) {
          const item = (event.item ?? {}) as Record<string, unknown>
          const callId =
            typeof item.call_id === 'string' && item.call_id.length > 0
              ? item.call_id
              : undefined
          const itemId = getItemId(event)
          const outputIndexKey =
            typeof event.output_index === 'number'
              ? `output_index:${event.output_index}`
              : undefined
          const resolved = ensureToolState(
            [callId, itemId, outputIndexKey],
            getEventName(event),
          )
          if (resolved) {
            const { state, created } = resolved
            if (created) {
              emittedAnyContent = true
              stopReason = 'tool_use'
              yield {
                type: 'content_block_start',
                index: state.anthropicIndex,
                content_block: {
                  type: 'tool_use',
                  id: state.id,
                  name: state.name,
                  input: '',
                },
              } as BetaRawMessageStreamEvent
            }
            const itemArguments =
              typeof item.arguments === 'string' ? item.arguments : undefined
            if (itemArguments && state.arguments.length === 0) {
              state.arguments = itemArguments
              yield {
                type: 'content_block_delta',
                index: state.anthropicIndex,
                delta: {
                  type: 'input_json_delta',
                  partial_json: itemArguments,
                },
              } as BetaRawMessageStreamEvent
              emittedAnyContent = true
              stopReason = 'tool_use'
            }
          }
        }

        // Argument streaming events: response.function_call_arguments.delta
        // carries fragments in `delta`, response.function_call_arguments.done
        // carries the complete arguments in `arguments`.
        if (
          eventType === 'response.function_call_arguments.delta' ||
          eventType === 'response.function_call_arguments.done'
        ) {
          const outputIndexKey =
            typeof event.output_index === 'number'
              ? `output_index:${event.output_index}`
              : undefined
          const resolved = ensureToolState(
            [getItemId(event), outputIndexKey],
            getEventName(event),
          )
          if (resolved) {
            const { state, created } = resolved
            if (created) {
              emittedAnyContent = true
              stopReason = 'tool_use'
              yield {
                type: 'content_block_start',
                index: state.anthropicIndex,
                content_block: {
                  type: 'tool_use',
                  id: state.id,
                  name: state.name,
                  input: '',
                },
              } as BetaRawMessageStreamEvent
            }

            if (eventType === 'response.function_call_arguments.delta') {
              const fragment =
                typeof event.delta === 'string'
                  ? event.delta
                  : typeof event.arguments_delta === 'string'
                    ? event.arguments_delta
                    : undefined
              if (fragment) {
                state.arguments += fragment
                yield {
                  type: 'content_block_delta',
                  index: state.anthropicIndex,
                  delta: {
                    type: 'input_json_delta',
                    partial_json: fragment,
                  },
                } as BetaRawMessageStreamEvent
                emittedAnyContent = true
                stopReason = 'tool_use'
              }
            } else {
              const completeArguments =
                typeof event.arguments === 'string'
                  ? event.arguments
                  : typeof event.arguments_delta === 'string'
                    ? event.arguments_delta
                    : undefined
              // Only emit what the streamed fragments did not already cover.
              if (
                completeArguments &&
                completeArguments.length > 0 &&
                completeArguments !== state.arguments
              ) {
                const remainder = state.arguments.length > 0 &&
                  completeArguments.startsWith(state.arguments)
                  ? completeArguments.slice(state.arguments.length)
                  : completeArguments
                if (remainder.length > 0) {
                  state.arguments = completeArguments
                  yield {
                    type: 'content_block_delta',
                    index: state.anthropicIndex,
                    delta: {
                      type: 'input_json_delta',
                      partial_json: remainder,
                    },
                  } as BetaRawMessageStreamEvent
                  emittedAnyContent = true
                  stopReason = 'tool_use'
                }
              }
            }
          }
        }

        if (eventType === 'response.completed') {
          promptTokens = event.response?.usage?.input_tokens ?? promptTokens
          completionTokens = event.response?.usage?.output_tokens ?? completionTokens
        }

        if (eventType === 'response.failed') {
          throw new Error('[openaiResponsesCompat] response.failed received from Responses API')
        }
      }
    }
  }

  if (!started) {
    throw new Error(
      `[openaiResponsesCompat] stream ended before message_start for model=${input.model}`,
    )
  }

  if (!emittedAnyContent) {
    yield {
      type: 'content_block_start',
      index: 0,
      content_block: {
        type: 'text',
        text: '',
      },
    } as BetaRawMessageStreamEvent
    yield {
      type: 'content_block_stop',
      index: 0,
    } as BetaRawMessageStreamEvent
  }

  if (textStarted && textContentIndex !== null) {
    yield {
      type: 'content_block_stop',
      index: textContentIndex,
    } as BetaRawMessageStreamEvent
  }

  if (thinkingStarted && thinkingContentIndex !== null) {
    yield {
      type: 'content_block_stop',
      index: thinkingContentIndex,
    } as BetaRawMessageStreamEvent
  }

  for (const toolState of toolStatesInOrder) {
    yield {
      type: 'content_block_stop',
      index: toolState.anthropicIndex,
    } as BetaRawMessageStreamEvent
  }

  yield {
    type: 'message_delta',
    delta: {
      stop_reason: stopReason,
      stop_sequence: null,
    },
    usage: {
      output_tokens: completionTokens,
    },
  } as BetaRawMessageStreamEvent

  yield {
    type: 'message_stop',
  } as BetaRawMessageStreamEvent

  return {
    id: responseId,
    type: 'message',
    role: 'assistant',
    model: input.model,
    content: [],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: promptTokens,
      output_tokens: completionTokens,
    },
  } as BetaMessage
}
