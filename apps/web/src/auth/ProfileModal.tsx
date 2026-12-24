import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthField, ReservationDialog, authIcons, hasErrors, validateName, validatePhone } from '@dinevina/shared'
import type { FieldErrors } from '@dinevina/shared'
import { loadCustomerProfile, saveCustomerProfile } from './customerAuth'
import type { CustomerProfile } from './customerAuth'

const CUISINES = ['Món Việt', 'Món Nhật', 'Hải sản', 'Món chay']
const AREAS = ['Quận 1', 'Quận 3', 'Quận 7']
const BUDGETS = ['150K – 300K', '300K – 500K', 'Trên 500K']
const GROUPS = ['2 người', '4–6 người', '8+ người']

function ChipGroup({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string
  options: string[]
  selected: string[]
  onToggle: (option: string) => void
}) {
  return (
    <fieldset className="chip-group">
      <legend>{legend}</legend>
      <div className="chip-row">
        {options.map((option) => (
          <button key={option} type="button" className="chip" aria-pressed={selected.includes(option)} onClick={() => onToggle(option)}>
            {option}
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
    const next = { name: validateName(profile.name), phone: validatePhone(profile.phone, false) }
    setErrors(next)
    if (hasErrors(next) || status === 'saving') return
    setStatus('saving')
    const result = await saveCustomerProfile(profile)
    if (result.ok) {
      setStatus('saved')
      onSaved?.(profile)
      return
    }
    if (result.reason === 'phone_taken') {
      setErrors({ phone: 'Số điện thoại này đã được dùng bởi tài khoản khác.' })
      setStatus('idle')
      return
    }
    setStatus('failed')
  }

  return (
    <ReservationDialog label="Hồ sơ & sở thích" className="passport-modal profile-modal" onClose={onClose}>
      <header className="passport-head">
        <p className="auth-overline">Hồ sơ &amp; sở thích</p>
        <h2>Xin chào, {profile.name.trim() || name}</h2>
        <p>Lưu sở thích để DineVina gợi ý nhà hàng hợp gu, hợp ngân sách hơn.</p>
      </header>
      <form onSubmit={submit} noValidate>
        <div className="profile-body">
          <div className="profile-contact">
            <AuthField label="Họ và tên" name="name" autoComplete="name" value={profile.name} error={errors.name} onChange={(event) => update({ name: event.target.value })} />
            <AuthField label="Số điện thoại" name="phone" type="tel" autoComplete="tel" placeholder="0901 234 567" value={profile.phone} error={errors.phone} onChange={(event) => update({ phone: event.target.value })} />
          </div>
          <ChipGroup legend="Ẩm thực yêu thích" options={CUISINES} selected={profile.cuisines} onToggle={toggleCuisine} />
          <ChipGroup legend="Khu vực thường chọn" options={AREAS} selected={[profile.area]} onToggle={(area) => update({ area })} />
          <ChipGroup legend="Ngân sách/người" options={BUDGETS} selected={[profile.budget]} onToggle={(budget) => update({ budget })} />
          <ChipGroup legend="Quy mô nhóm" options={GROUPS} selected={[profile.groupSize]} onToggle={(groupSize) => update({ groupSize })} />
          {status === 'saved' && <p className="success-note" role="status">✓ Đã lưu hồ sơ và sở thích.</p>}
          {status === 'failed' && <p className="auth-alert is-error" role="alert">Chưa lưu được hồ sơ, vui lòng thử lại.</p>}
        </div>
        <footer className="profile-footer">
          <button type="button" className="icon-link" onClick={onLogout}>
            <img src={authIcons.logOut} alt="" width={16} height={16} />
            Đăng xuất
          </button>
          <button type="submit" className="auth-submit" disabled={status === 'saving'}>
            {status === 'saving' ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </footer>
      </form>
    </ReservationDialog>
  )
}
