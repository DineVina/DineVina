import type { RecommendationParsedIntent, RecommendationResponse } from '@dinevina/shared'
import { MAX_CHAT_MESSAGES } from './recommenderChatTypes'
import type { RecommenderChatMessage, RecommenderChatState } from './recommenderChatTypes'

const STORAGE_PREFIX = 'dinevina.f9.chat.v1'

function emptyState(): RecommenderChatState {
  return { messages: [], activeContext: null }
}

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && Boolean(window.localStorage)
}

export function chatStorageKey(customerId: string): string {
  const id = customerId.trim()
  return `${STORAGE_PREFIX}:${id ? `user:${id}` : 'guest'}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isParsedIntent(value: unknown): value is RecommendationParsedIntent {
  if (!isRecord(value)) return false
  return (
    typeof value.party_size === 'number'
    && typeof value.reserved_date === 'string'
    && isNullableString(value.reserved_time)
    && isNullableString(value.district)
    && isNullableString(value.cuisine)
    && (value.min_budget_vnd === null || typeof value.min_budget_vnd === 'number')
    && (value.max_budget_vnd === null || typeof value.max_budget_vnd === 'number')
    && isNullableString(value.occasion)
    && isStringArray(value.amenities)
    && isStringArray(value.mandatory_amenities)
    && isStringArray(value.dish_keywords)
  )
}

function isResponse(value: unknown): value is RecommendationResponse {
  if (!isRecord(value)) return false
  return (
    Array.isArray(value.items)
    && value.items.every((item) => isRecord(item))
    && typeof value.total_eligible === 'number'
    && isParsedIntent(value.parsed_intent)
    && isStringArray(value.relaxed_constraints)
    && isStringArray(value.suggested_times)
    && typeof value.explanation_mode === 'string'
    && typeof value.fallback_used === 'boolean'
    && (value.notice === null || typeof value.notice === 'string')
    && isRecord(value.f3_fallback_filters)
  )
}

function parseStoredMessage(value: unknown): RecommenderChatMessage | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.createdAt !== 'number') {
    return null
  }
  if (value.role === 'user') {
    if (typeof value.text !== 'string') return null
    return { id: value.id, role: 'user', createdAt: value.createdAt, text: value.text }
  }
  if (value.role !== 'assistant' || typeof value.query !== 'string') return null
  if (value.status === 'pending') {
    return {
      id: value.id,
      role: 'assistant',
      createdAt: value.createdAt,
      query: value.query,
      status: 'error',
      error: {
        message: 'Yêu cầu trước chưa hoàn tất khi trang được tải lại. Bạn có thể thử lại.',
        isTimeout: false,
      },
    }
  }
  if (value.status === 'done') {
    if (!isResponse(value.response)) return null
    return {
      id: value.id,
      role: 'assistant',
      createdAt: value.createdAt,
      query: value.query,
      status: 'done',
      response: value.response,
    }
  }
  if (value.status !== 'error' || !isRecord(value.error) || typeof value.error.message !== 'string') {
    return null
  }
  return {
    id: value.id,
    role: 'assistant',
    createdAt: value.createdAt,
    query: value.query,
    status: 'error',
    error: { message: value.error.message, isTimeout: Boolean(value.error.isTimeout) },
  }
}

export function loadChatState(customerId: string): RecommenderChatState {
  if (!hasLocalStorage()) return emptyState()
  try {
    const raw = window.localStorage.getItem(chatStorageKey(customerId))
    if (!raw) return emptyState()
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.messages)) return emptyState()
    const messages = parsed.messages
      .map(parseStoredMessage)
      .filter((message): message is RecommenderChatMessage => message !== null)
      .slice(-MAX_CHAT_MESSAGES)
    if (messages.length === 0) return emptyState()
    let activeContext = isParsedIntent(parsed.activeContext) ? parsed.activeContext : null
    if (!activeContext) {
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index]
        if (message.role === 'assistant' && message.status === 'done' && message.response) {
          activeContext = message.response.parsed_intent
          break
        }
      }
    }
    return { messages, activeContext }
  } catch {
    return emptyState()
  }
}

export function saveChatState(customerId: string, state: RecommenderChatState): void {
  if (!hasLocalStorage()) return
  const key = chatStorageKey(customerId)
  const trimmed: RecommenderChatState = {
    messages: state.messages.slice(-MAX_CHAT_MESSAGES),
    activeContext: state.activeContext,
  }
  if (trimmed.messages.length === 0 && !trimmed.activeContext) {
    clearChatState(customerId)
    return
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(trimmed))
  } catch {
    try {
      window.localStorage.setItem(key, JSON.stringify({
        ...trimmed,
        messages: trimmed.messages.slice(-4),
      }))
    } catch {
      // Ignore quota or privacy-mode storage errors; chat still works in memory.
    }
  }
}

export function clearChatState(customerId: string): void {
  if (!hasLocalStorage()) return
  try {
    window.localStorage.removeItem(chatStorageKey(customerId))
  } catch {
    // Ignore storage errors when clearing local history.
  }
}
