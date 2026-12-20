import { useCallback } from 'react'
import { useLocale } from '@dinevina/shared'
import type { Locale } from '@dinevina/shared'
import { authMessages } from './auth'
import { bookingMessages } from './booking'
import { detailMessages } from './detail'
import { discoveryMessages } from './discovery'
import { recommenderMessages } from './recommender'

export const messages = {
  vi: {
    ...discoveryMessages.vi,
    ...detailMessages.vi,
    ...bookingMessages.vi,
    ...recommenderMessages.vi,
    ...authMessages.vi,
  },
  en: {
    ...discoveryMessages.en,
    ...detailMessages.en,
    ...bookingMessages.en,
    ...recommenderMessages.en,
    ...authMessages.en,
  },
} as const

export type MessageKey = keyof typeof messages.vi

export function formatMessage(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, token: string) =>
    token in vars ? String(vars[token]) : `{${token}}`,
  )
}

export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: Record<string, string | number>,
  fallback?: string,
): string {
  const raw = messages[locale]?.[key] || messages.vi[key] || fallback || ''
  return formatMessage(raw, vars)
}

export function useT() {
  const { locale, setLocale, toggleLocale } = useLocale()
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>, fallback?: string) =>
      translate(locale, key, vars, fallback),
    [locale],
  )
  return { locale, setLocale, toggleLocale, t }
}
