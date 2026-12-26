import { useCallback, useEffect, useRef, useState } from 'react'
import {
  RecommendationApiError,
  RecommendationTimeoutError,
  fetchRecommendations,
} from '@dinevina/shared'
import type { RecommendationParsedIntent, RecommendationResponse } from '@dinevina/shared'
import { clearChatState, loadChatState, saveChatState } from './recommenderChatStorage'
import { MAX_CHAT_MESSAGES } from './recommenderChatTypes'
import type { RecommenderChatMessage, RecommenderChatState } from './recommenderChatTypes'

const EMPTY_ERROR = ''
const CONSENT_MESSAGE =
  'Vui lòng tích đồng ý xử lý sở thích phiên để nhận gợi ý, hoặc chuyển sang bộ lọc tìm kiếm.'
const EMPTY_QUERY_MESSAGE =
  'Hãy mô tả nhu cầu của bạn (VD: khu vực, món ăn, số người, giờ hoặc ngân sách).'
const CONNECTION_MESSAGE =
  'Dịch vụ gợi ý gặp sự cố kết nối. Bạn có thể chuyển sang tìm kiếm bằng bộ lọc thủ công.'

function emptyState(): RecommenderChatState {
  return { messages: [], activeContext: null }
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

type RequestOptions = {
  time?: string
  date?: string
  context?: RecommendationParsedIntent | null
}

export function useRecommenderConversation(customerId: string) {
  const [loadedCustomerId, setLoadedCustomerId] = useState(customerId)
  const [state, setState] = useState<RecommenderChatState>(() => loadChatState(customerId))
  const [inputError, setInputError] = useState(EMPTY_ERROR)
  const [consentGranted, setConsentGranted] = useState(true)
  const requestController = useRef<AbortController | null>(null)
  const inFlightRef = useRef(false)

  useEffect(() => {
    if (customerId === loadedCustomerId) return
    requestController.current?.abort()
    requestController.current = null
    inFlightRef.current = false
    setLoadedCustomerId(customerId)
    setState(loadChatState(customerId))
    setInputError(EMPTY_ERROR)
  }, [customerId, loadedCustomerId])

  useEffect(() => {
    if (customerId !== loadedCustomerId) return
    saveChatState(customerId, state)
  }, [customerId, loadedCustomerId, state])

  useEffect(() => {
    return () => {
      requestController.current?.abort()
    }
  }, [])

  const loading = state.messages.some(
    (message) => message.role === 'assistant' && message.status === 'pending',
  )
  let latestResponse: RecommendationResponse | null = null
  for (let index = state.messages.length - 1; index >= 0; index -= 1) {
    const message = state.messages[index]
    if (message.role === 'assistant' && message.status === 'done' && message.response) {
      latestResponse = message.response
      break
    }
  }

  const runRequest = useCallback(
    async (query: string, assistantId: string, options?: RequestOptions) => {
      requestController.current?.abort()
      const controller = new AbortController()
      requestController.current = controller
      inFlightRef.current = true
      try {
        const data = await fetchRecommendations(
          {
            consent_granted: true,
            natural_query: query,
            reserved_time: options?.time,
            reserved_date: options?.date,
            context: options?.context ?? undefined,
            limit: 6,
          },
          controller.signal,
        )
        if (controller.signal.aborted) return
        setState((previous) => ({
          ...previous,
          activeContext: data.parsed_intent,
          messages: previous.messages.map((message): RecommenderChatMessage => {
            if (message.id !== assistantId || message.role !== 'assistant') return message
            return { ...message, status: 'done', response: data, error: undefined }
          }),
        }))
      } catch (error) {
        if (controller.signal.aborted) return
        let message = CONNECTION_MESSAGE
        let isTimeout = false
        if (error instanceof RecommendationTimeoutError) {
          message = error.message
          isTimeout = true
        } else if (error instanceof RecommendationApiError) {
          message = error.message
        }
        setState((previous) => ({
          ...previous,
          messages: previous.messages.map((item): RecommenderChatMessage => {
            if (item.id !== assistantId || item.role !== 'assistant') return item
            return {
              ...item,
              status: 'error',
              error: { message, isTimeout },
              response: undefined,
            }
          }),
        }))
      } finally {
        if (requestController.current === controller) {
          requestController.current = null
          inFlightRef.current = false
        }
      }
    },
    [],
  )

  const changeConsent = useCallback((checked: boolean) => {
    setConsentGranted(checked)
    if (checked) setInputError(EMPTY_ERROR)
  }, [])

  const sendMessage = useCallback(
    (rawQuery: string, overrides?: { time?: string; date?: string }): boolean => {
      const query = rawQuery.trim()
      if (inFlightRef.current) return false
      if (!query) {
        setInputError(EMPTY_QUERY_MESSAGE)
        return false
      }
      if (!consentGranted) {
        setInputError(CONSENT_MESSAGE)
        return false
      }
      const now = Date.now()
      const userMessage: RecommenderChatMessage = {
        id: createId(),
        role: 'user',
        createdAt: now,
        text: query,
      }
      const assistantId = createId()
      const assistantMessage: RecommenderChatMessage = {
        id: assistantId,
        role: 'assistant',
        createdAt: now,
        query,
        status: 'pending',
      }
      const context = state.activeContext
      setInputError(EMPTY_ERROR)
      setState((previous) => ({
        ...previous,
        messages: [...previous.messages, userMessage, assistantMessage].slice(-MAX_CHAT_MESSAGES),
      }))
      void runRequest(query, assistantId, { ...overrides, context })
      return true
    },
    [consentGranted, runRequest, state.activeContext],
  )

  const retryMessage = useCallback(
    (assistantId: string): void => {
      if (inFlightRef.current) return
      const target = state.messages.find(
        (message) => message.id === assistantId && message.role === 'assistant',
      )
      if (!target || target.role !== 'assistant') return
      if (!consentGranted) {
        setInputError(CONSENT_MESSAGE)
        return
      }
      const context = state.activeContext
      setInputError(EMPTY_ERROR)
      setState((previous) => ({
        ...previous,
        messages: previous.messages.map((message): RecommenderChatMessage => {
          if (message.id !== assistantId || message.role !== 'assistant') return message
          return {
            ...message,
            status: 'pending',
            error: undefined,
            response: undefined,
            createdAt: Date.now(),
          }
        }),
      }))
      void runRequest(target.query, assistantId, { context })
    },
    [consentGranted, runRequest, state.activeContext, state.messages],
  )

  const clearConversation = useCallback((): void => {
    requestController.current?.abort()
    requestController.current = null
    inFlightRef.current = false
    clearChatState(loadedCustomerId)
    setState(emptyState())
    setInputError(EMPTY_ERROR)
  }, [loadedCustomerId])

  return {
    messages: state.messages,
    activeContext: state.activeContext,
    latestResponse,
    loading,
    inputError,
    consentGranted,
    changeConsent,
    sendMessage,
    retryMessage,
    clearConversation,
  }
}
