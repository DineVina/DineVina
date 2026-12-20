// Client-side checks for F1 account forms (#103). The backend must repeat
// every rule; these only give the user immediate feedback.
import type { Locale } from '../i18n/types'

export type FieldErrors<K extends string> = Partial<Record<K, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const VN_PHONE_PATTERN = /^(0|\+84)(3|5|7|8|9)\d{8}$/

export function normalizePhone(value: string): string {
  return value.replace(/[\s.-]/g, '')
}

export function validateEmail(value: string, locale: Locale = 'vi'): string | undefined {
  const email = value.trim()
  if (!email) return locale === 'en' ? 'Please enter your email.' : 'Vui lòng nhập email.'
  if (!EMAIL_PATTERN.test(email)) {
    return locale === 'en'
      ? 'Invalid email format, e.g. name@email.com.'
      : 'Email chưa đúng định dạng, ví dụ: ten@email.vn.'
  }
  return undefined
}

export function validatePhone(value: string, required = true, locale: Locale = 'vi'): string | undefined {
  const phone = normalizePhone(value)
  if (!phone) return required ? (locale === 'en' ? 'Please enter your phone number.' : 'Vui lòng nhập số điện thoại.') : undefined
  if (!VN_PHONE_PATTERN.test(phone)) {
    return locale === 'en'
      ? 'Vietnamese phone number must have 10 digits, e.g. 0901 234 567.'
      : 'Số điện thoại Việt Nam gồm 10 số, ví dụ: 0901 234 567.'
  }
  return undefined
}

export function validateEmailOrPhone(value: string, locale: Locale = 'vi'): string | undefined {
  const raw = value.trim()
  if (!raw) return locale === 'en' ? 'Please enter your email or phone number.' : 'Vui lòng nhập email hoặc số điện thoại.'
  if (raw.includes('@')) return validateEmail(raw, locale)
  return validatePhone(raw, true, locale)
}

export function validateName(value: string, locale: Locale = 'vi'): string | undefined {
  const name = value.trim()
  if (!name) return locale === 'en' ? 'Please enter your full name.' : 'Vui lòng nhập họ và tên.'
  if (name.length < 2) return locale === 'en' ? 'Full name must be at least 2 characters.' : 'Họ và tên cần ít nhất 2 ký tự.'
  if (name.length > 80) return locale === 'en' ? 'Full name must be at most 80 characters.' : 'Họ và tên tối đa 80 ký tự.'
  return undefined
}

export function validateNewPassword(value: string, locale: Locale = 'vi'): string | undefined {
  if (!value) return locale === 'en' ? 'Please enter a password.' : 'Vui lòng nhập mật khẩu.'
  if (value.length < 8) return locale === 'en' ? 'Password must be at least 8 characters.' : 'Mật khẩu tối thiểu 8 ký tự.'
  if (!/[A-Za-zÀ-ỹ]/.test(value) || !/\d/.test(value)) {
    return locale === 'en' ? 'Password must contain both letters and numbers.' : 'Mật khẩu cần có cả chữ và số.'
  }
  return undefined
}

/** Partner and staff accounts also require upper- and lower-case letters (Figma B0-reg helper text). */
export function validateStrongPassword(value: string, locale: Locale = 'vi'): string | undefined {
  const basic = validateNewPassword(value, locale)
  if (basic) return basic
  if (!/[a-zà-ỹ]/.test(value) || !/[A-ZÀ-Ỹ]/.test(value)) {
    return locale === 'en'
      ? 'Password must contain uppercase, lowercase, and numbers.'
      : 'Mật khẩu cần có chữ hoa, chữ thường và số.'
  }
  return undefined
}

export function validateRequired(value: string, label: string, locale: Locale = 'vi'): string | undefined {
  return value.trim() ? undefined : (locale === 'en' ? `Please enter ${label}.` : `Vui lòng nhập ${label}.`)
}

export function validatePasswordPresent(value: string, locale: Locale = 'vi'): string | undefined {
  return value ? undefined : (locale === 'en' ? 'Please enter your password.' : 'Vui lòng nhập mật khẩu.')
}

export function validatePasswordConfirm(password: string, confirm: string, locale: Locale = 'vi'): string | undefined {
  if (!confirm) return locale === 'en' ? 'Please confirm your password.' : 'Vui lòng nhập lại mật khẩu.'
  if (password !== confirm) return locale === 'en' ? 'Passwords do not match.' : 'Mật khẩu nhập lại chưa khớp.'
  return undefined
}

export function hasErrors<K extends string>(errors: FieldErrors<K>): boolean {
  return Object.values(errors).some(Boolean)
}
