import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  AuthField,
  ReservationDialog,
  authIcons,
  hasErrors,
  localizeCuisine,
  localizeDistrict,
  validateName,
  validatePhone,
} from '@dinevina/shared'
import type { FieldErrors } from '@dinevina/shared'
import { useT } from '../i18n'
import { loadCustomerProfile, saveCustomerProfile } from './customerAuth'
import type { CustomerProfile } from './customerAuth'

const CUISINES = ['Món Việt', 'Món Nhật', 'Hải sản', 'Món chay']
const AREAS = ['Quận 1', 'Quận 3', 'Quận 7']
const BUDGETS = [
  { value: '150K – 300K', en: '150K – 300K' },
  { value: '300K – 500K', en: '300K – 500K' },
  { value: 'Trên 500K', en: 'Over 500K' },
]
const GROUPS = [
  { value: '2 người', en: '2 guests' },
  { value: '4–6 người', en: '4–6 guests' },
  { value: '8+ người', en: '8+ guests' },
]

function ChipGroup({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string
  options: Array<{ value: string; label: string }>
  selected: string[]
  onToggle: (option: string) => void
}) {
  return (
    <fieldset className="chip-group">
      <legend>{legend}</legend>
      <div className="chip-row">
        {options.map((option) => (
          <button key={option.value} type="button" className="chip" aria-pressed={selected.includes(option.value)} onClick={() => onToggle(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export default function ProfileModal({
  name,
  onClose,
  onLogout,
  onSaved,
}: {
  name: string
  onClose: () => void
  onLogout: () => void
  onSaved?: (profile: CustomerProfile) => void
}) {
  const { locale, t } = useT()
  const [profile, setProfile] = useState<CustomerProfile>({
    name,
    phone: '',
    cuisines: ['Món Việt', 'Hải sản'],
    area: 'Quận 1',
    budget: '150K – 300K',
    groupSize: '2 người',
  })
  const [errors, setErrors] = useState<FieldErrors<'name' | 'phone'>>({})
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')

  useEffect(() => {
    const controller = new AbortController()
    loadCustomerProfile(controller.signal).then((loaded) => {
      if (loaded) setProfile(loaded)
    })
    return () => controller.abort()
  }, [])

  const update = (patch: Partial<CustomerProfile>) => {
    setProfile((current) => ({ ...current, ...patch }))
    setStatus('idle')
  }
  const toggleCuisine = (option: string) =>
    update({
      cuisines: profile.cuisines.includes(option)
        ? profile.cuisines.filter((item) => item !== option)
        : [...profile.cuisines, option],
    })

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next = {
      name: validateName(profile.name, locale),
      phone: validatePhone(profile.phone, false, locale),
    }
    setErrors(next)
    if (hasErrors(next) || status === 'saving') return
    setStatus('saving')
    const result = await saveCustomerProfile(profile)
    setStatus(result.ok ? 'saved' : 'failed')
    if (result.ok) onSaved?.(profile)
  }

  return (
    <ReservationDialog label={t('auth.profileTitle')} className="passport-modal profile-modal" onClose={onClose}>
      <header className="passport-head">
        <p className="auth-overline">{t('auth.profileTitle')}</p>
        <h2>{t('auth.profileHello', { name: profile.name.trim() || name })}</h2>
        <p>{t('auth.profileSub')}</p>
      </header>
      <form onSubmit={submit} noValidate>
        <div className="profile-body">
          <div className="profile-contact">
            <AuthField label={t('auth.fullName')} name="name" autoComplete="name" value={profile.name} error={errors.name} onChange={(event) => update({ name: event.target.value })} />
            <AuthField label={t('auth.phone')} name="phone" type="tel" autoComplete="tel" placeholder="0901 234 567" value={profile.phone} error={errors.phone} onChange={(event) => update({ phone: event.target.value })} />
          </div>
          <ChipGroup legend={t('auth.prefCuisine')} options={CUISINES.map((c) => ({ value: c, label: localizeCuisine(c, locale) }))} selected={profile.cuisines} onToggle={toggleCuisine} />
          <ChipGroup legend={t('auth.prefArea')} options={AREAS.map((a) => ({ value: a, label: localizeDistrict(a, locale) }))} selected={[profile.area]} onToggle={(area) => update({ area })} />
          <ChipGroup legend={t('auth.prefBudget')} options={BUDGETS.map((b) => ({ value: b.value, label: locale === 'en' ? b.en : b.value }))} selected={[profile.budget]} onToggle={(budget) => update({ budget })} />
          <ChipGroup legend={t('auth.prefGroup')} options={GROUPS.map((g) => ({ value: g.value, label: locale === 'en' ? g.en : g.value }))} selected={[profile.groupSize]} onToggle={(groupSize) => update({ groupSize })} />
          {status === 'saved' && <p className="success-note" role="status">{t('auth.profileSaved')}</p>}
          {status === 'failed' && <p className="auth-alert is-error" role="alert">{t('auth.profileFailed')}</p>}
        </div>
        <footer className="profile-footer">
          <button type="button" className="icon-link" onClick={onLogout}>
            <img src={authIcons.logOut} alt="" width={16} height={16} />
            {t('auth.logout')}
          </button>
          <button type="submit" className="auth-submit" disabled={status === 'saving'}>
            {status === 'saving' ? t('auth.saving') : t('auth.saveChanges')}
          </button>
        </footer>
      </form>
    </ReservationDialog>
  )
}
