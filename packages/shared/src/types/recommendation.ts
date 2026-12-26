import type { ApiVenueSummary } from './venue'

export type RecommendationIntentContext = {
  party_size?: number
  reserved_date?: string
  reserved_time?: string | null
  district?: string | null
  cuisine?: string | null
  min_budget_vnd?: number | null
  max_budget_vnd?: number | null
  occasion?: string | null
  amenities?: string[]
  mandatory_amenities?: string[]
  dish_keywords?: string[]
}

export type RecommendationRequest = {
  consent_granted: boolean
  party_size?: number
  reserved_date?: string
  reserved_time?: string
  district?: string
  cuisine?: string
  min_budget_vnd?: number
  max_budget_vnd?: number
  occasion?: string
  amenities?: string[]
  mandatory_amenities?: string[]
  natural_query?: string
  context?: RecommendationIntentContext | null
  limit?: number
}

export type RecommendationParsedIntent = {
  party_size: number
  reserved_date: string
  reserved_time: string | null
  district: string | null
  cuisine: string | null
  min_budget_vnd: number | null
  max_budget_vnd: number | null
  occasion: string | null
  amenities: string[]
  mandatory_amenities: string[]
  dish_keywords: string[]
}

export type RecommendationScoreBreakdown = {
  district_score: number
  cuisine_score: number
  budget_score: number
  occasion_amenity_dish_score: number
  quality_slot_score: number
  total_score: number
}

export type RecommendationAvailabilitySnapshot = {
  date: string
  time: string | null
  party_size: number
  remaining_capacity: number
  total_capacity: number
  available_times: string[]
  discount_percent: number
  snapshot_note: string
}

export type RecommendationItem = {
  rank: number
  venue: ApiVenueSummary
  score: number
  score_breakdown: RecommendationScoreBreakdown
  matched_attributes: string[]
  matched_dishes: string[]
  explanation: string
  factual_badges: string[]
  recommended_slot: string
  availability_snapshot: RecommendationAvailabilitySnapshot
}

export type RecommendationF3Fallback = {
  q: string | null
  district: string | null
  cuisine: string | null
  min_budget: number | null
  max_budget: number | null
  party_size: number
  amenity: string | null
}

export type RecommendationResponse = {
  items: RecommendationItem[]
  total_eligible: number
  parsed_intent: RecommendationParsedIntent
  relaxed_constraints: string[]
  suggested_times: string[]
  explanation_mode: 'deterministic' | 'llm_grounded' | 'rule_based_fallback'
  fallback_used: boolean
  fallback_reason: string | null
  notice: string | null
  f3_fallback_filters: RecommendationF3Fallback
  latency_ms: number
  generated_at: string
}

export type RecommendationOptions = {
  districts: string[]
  cuisines: string[]
  amenities: string[]
  occasions: string[]
  min_budget_vnd: number
  max_budget_vnd: number
  max_capacity: number
  total_approved_venues: number
}
