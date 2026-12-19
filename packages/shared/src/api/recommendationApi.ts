import type {
  RecommendationOptions,
  RecommendationRequest,
  RecommendationResponse,
} from '../types/recommendation'
import { apiFetch } from './client'

export class RecommendationApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message)
  }
}

async function parseError(response: Response): Promise<RecommendationApiError> {
  let code: string | undefined
  let message = `Không thể tải gợi ý (HTTP ${response.status}).`
  try {
    const body = (await response.json()) as {
      detail?: { code?: string; message?: string } | string
    }
    if (typeof body.detail === 'string') {
      message = body.detail
    } else if (body.detail && typeof body.detail === 'object') {
      code = body.detail.code
      if (body.detail.message) message = body.detail.message
    }
  } catch {
    // keep default message
  }
  return new RecommendationApiError(response.status, code, message)
}

export async function fetchRecommendationOptions(
  signal?: AbortSignal,
): Promise<RecommendationOptions> {
  const response = await apiFetch('/api/recommendations/options', { signal })
  if (!response.ok) throw await parseError(response)
  return (await response.json()) as RecommendationOptions
}

export async function fetchRecommendations(
  payload: RecommendationRequest,
  signal?: AbortSignal,
): Promise<RecommendationResponse> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal?.aborted) abort()
  else signal?.addEventListener('abort', abort, { once: true })

  const timeoutId = window.setTimeout(abort, 6_000)
  try {
    const response = await apiFetch('/api/recommendations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (!response.ok) throw await parseError(response)
    return (await response.json()) as RecommendationResponse
  } finally {
    window.clearTimeout(timeoutId)
    signal?.removeEventListener('abort', abort)
  }
}
