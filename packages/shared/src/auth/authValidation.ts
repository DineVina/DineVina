// Client-side checks for F1 account forms (#103). The backend must repeat
// every rule; these only give the user immediate feedback.

export type FieldErrors<K extends string> = Partial<Record<K, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const VN_PHONE_PATTERN = /^(0|\+84)(3|5|7|8|9)\d{8}$/

export function normalizePhone(value: string): string {
  return value.replace(/[\s.-]/g, '')
}

export function validateEmail(value: string): string | undefined {
  const email = value.trim()
  if (!email) return 'Vui lòng nhập email.'
  if (!EMAIL_PATTERN.test(email)) return 'Email chưa đúng định dạng, ví dụ: ten@email.vn.'
  return undefined
}

export function validatePhone(value: string, required = true): string | undefined {
  const phone = normalizePhone(value)
  if (!phone) return required ? 'Vui lòng nhập số điện thoại.' : undefined
  if (!VN_PHONE_PATTERN.test(phone)) return 'Số điện thoại Việt Nam gồm 10 số, ví dụ: 0901 234 567.'
  return undefined
}

export function validateEmailOrPhone(value: string): string | undefined {
  const raw = value.trim()
  if (!raw) return 'Vui lòng nhập email hoặc số điện thoại.'
  if (raw.includes('@')) return validateEmail(raw)
  return validatePhone(raw)
}

export function validateName(value: string): string | undefined {
  const name = value.trim()
  if (!name) return 'Vui lòng nhập họ và tên.'
  if (name.length < 2) return 'Họ và tên cần ít nhất 2 ký tự.'
  if (name.length > 80) return 'Họ và tên tối đa 80 ký tự.'
  return undefined
}

export function validateNewPassword(value: string): string | undefined {
  if (!value) return 'Vui lòng nhập mật khẩu.'
  if (value.length < 8) return 'Mật khẩu tối thiểu 8 ký tự.'
  if (!/[A-Za-zÀ-ỹ]/.test(value) || !/\d/.test(value)) return 'Mật khẩu cần có cả chữ và số.'
  return undefined
}

/** Partner and staff accounts also require upper- and lower-case letters (Figma B0-reg helper text). */
export function validateStrongPassword(value: string): string | undefined {
  const basic = validateNewPassword(value)
  if (basic) return basic
  if (!/[a-zà-ỹ]/.test(value) || !/[A-ZÀ-Ỹ]/.test(value)) return 'Mật khẩu cần có chữ hoa, chữ thường và số.'
  return undefined
}

export function validateRequired(value: string, label: string): string | undefined {
  return value.trim() ? undefined : `Vui lòng nhập ${label}.`
}

export function validatePasswordPresent(value: string): string | undefined {
  return value ? undefined : 'Vui lòng nhập mật khẩu.'
}

export function validatePasswordConfirm(password: string, confirm: string): string | undefined {
  if (!confirm) return 'Vui lòng nhập lại mật khẩu.'
  if (password !== confirm) return 'Mật khẩu nhập lại chưa khớp.'
  return undefined
}

export function hasErrors<K extends string>(errors: FieldErrors<K>): boolean {
  return Object.values(errors).some(Boolean)
}
