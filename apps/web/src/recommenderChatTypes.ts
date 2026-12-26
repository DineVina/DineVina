import type { RecommendationParsedIntent, RecommendationResponse } from '@dinevina/shared'

export type RecommenderChatStatus = 'pending' | 'done' | 'error'

export type RecommenderChatError = {
  message: string
  isTimeout: boolean
}

export type RecommenderChatUserMessage = {
  id: string
  role: 'user'
  createdAt: number
  text: string
}

export type RecommenderChatAssistantMessage = {
  id: string
  role: 'assistant'
  createdAt: number
  query: string
  status: RecommenderChatStatus
  response?: RecommendationResponse
  error?: RecommenderChatError
}

export type RecommenderChatMessage =
  | RecommenderChatUserMessage
  | RecommenderChatAssistantMessage

export type RecommenderChatState = {
  messages: RecommenderChatMessage[]
  activeContext: RecommendationParsedIntent | null
}

export const MAX_CHAT_MESSAGES = 20
