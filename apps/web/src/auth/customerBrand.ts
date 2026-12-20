import { authIcons } from '@dinevina/shared'
import type { AuthPerk } from '@dinevina/shared'
import { translate } from '../i18n'
import type { Locale } from '@dinevina/shared'

/** Brand panel shared by the customer full-page auth screens (Figma C-login, C-reset). */
export function customerBrand(path: string, locale: Locale = 'vi') {
  const perks: AuthPerk[] = [
    { icon: authIcons.sparkles, text: translate(locale, 'auth.perk1') },
    { icon: authIcons.calendarClock, text: translate(locale, 'auth.perk2') },
    { icon: authIcons.partyPopper, text: translate(locale, 'auth.perk3') },
  ]
  return {
    overline: 'Dine local. Feel Vietnam.',
    title: translate(locale, 'auth.brandTitle'),
    emphasis: translate(locale, 'auth.brandEmphasis'),
    description: translate(locale, 'auth.brandDesc'),
    perks,
    footer: { kind: 'url' as const, text: `dinevina.vn${path}` },
  }
}
