import type { ReactNode } from 'react'
import { authIcons } from '../assets/icons'
import { useOptionalLocale } from '../i18n/I18nContext'
import { LanguageSwitcher } from '../i18n/LanguageSwitcher'
import { Logo } from './SiteChrome'

export type AuthPerk = { text: string; icon?: string; iconSize?: number; glyph?: string }

/** Split sign-in layout shared by /login/user, /login/business and /login/admin (Figma "Brand panel" + "Form area"). */
export function AuthSplitLayout({
  overline,
  title,
  emphasis,
  description,
  perks,
  footer,
  children,
}: {
  overline: string
  title: string
  emphasis: string
  description: string
  perks: AuthPerk[]
  footer: { kind: 'url' | 'tagline'; text: string }
  children: ReactNode
}) {
  const localeCtx = useOptionalLocale()
  const en = localeCtx?.locale === 'en'
  return (
    <main className="auth-page">
      <section className="auth-brand" aria-label={en ? 'About DineVina' : 'Giới thiệu DineVina'}>
        <Logo />
        <p className="auth-overline">{overline}</p>
        <h1>{title}<em>{emphasis}</em></h1>
        <p>{description}</p>
        <ul className="auth-perks">
          {perks.map((perk) => (
            <li key={perk.text}>
              <span aria-hidden="true">
                {perk.icon
                  ? <img src={perk.icon} alt="" width={perk.iconSize ?? 18} height={perk.iconSize ?? 18} />
                  : <b>{perk.glyph}</b>}
              </span>
              {perk.text}
            </li>
          ))}
        </ul>
        {footer.kind === 'url'
          ? <p className="auth-url"><img src={authIcons.lock} alt="" width={12} height={12} />{footer.text}</p>
          : <p className="auth-tagline">{footer.text}</p>}
      </section>
      <div className="auth-form-area">
        {localeCtx && (
          <div className="auth-lang-slot">
            <LanguageSwitcher />
          </div>
        )}
        {children}
      </div>
    </main>
  )
}

/** Figma "Banner" component (Info / Error tone). */
export function AuthBanner({
  tone,
  title,
  children,
  action,
}: {
  tone: 'info' | 'error'
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={`auth-banner is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="auth-banner-icon" aria-hidden="true">
        <img src={tone === 'error' ? authIcons.bannerError : authIcons.bannerInfo} alt="" width={14} height={14} />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
      {action}
    </div>
  )
}
