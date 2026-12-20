import { useOptionalLocale } from './I18nContext'

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const ctx = useOptionalLocale()
  if (!ctx) return null
  const { locale, setLocale } = ctx
  const groupLabel = locale === 'en' ? 'Language' : 'Ngôn ngữ'

  return (
    <div
      className={`lang-switcher${compact ? ' is-compact' : ''}`}
      role="group"
      aria-label={groupLabel}
    >
      <button
        type="button"
        className={locale === 'vi' ? 'active' : ''}
        aria-pressed={locale === 'vi'}
        aria-label="Tiếng Việt"
        lang="vi"
        onClick={() => setLocale('vi')}
      >
        VI
      </button>
      <button
        type="button"
        className={locale === 'en' ? 'active' : ''}
        aria-pressed={locale === 'en'}
        aria-label="English"
        lang="en"
        onClick={() => setLocale('en')}
      >
        EN
      </button>
    </div>
  )
}
