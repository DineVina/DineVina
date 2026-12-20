import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Locale } from './types'

const STORAGE_KEY = 'dinevina.locale'

type I18nContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  toggleLocale: () => void
}

const I18nContext = createContext<I18nContextValue | null>(null)

function readStoredLocale(defaultLocale: Locale): Locale {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'vi' || saved === 'en') return saved
  } catch {
    // Storage may be unavailable (e.g., private mode restrictions).
  }
  return defaultLocale
}

function writeStoredLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // Keep session-only state when storage is unavailable.
  }
}

export function I18nProvider({
  defaultLocale = 'vi',
  children,
}: {
  defaultLocale?: Locale
  children: ReactNode
}) {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale(defaultLocale))

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    writeStoredLocale(next)
  }, [])

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'vi' ? 'en' : 'vi'
      writeStoredLocale(next)
      return next
    })
  }, [])

  const value = useMemo(() => ({ locale, setLocale, toggleLocale }), [locale, setLocale, toggleLocale])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useOptionalLocale(): I18nContextValue | null {
  return useContext(I18nContext)
}

export function useLocale(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    return {
      locale: 'vi',
      setLocale: () => {},
      toggleLocale: () => {},
    }
  }
  return ctx
}
