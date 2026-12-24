import { useState } from 'react'
import { validatePasswordConfirm } from '../auth/authValidation'
import AuthField from './AuthField'

type NewPasswordFieldsProps = {
  helper: string
  passwordError?: string
  confirmError?: string
  /** Called on every edit so the form can drop a confirmation error from an earlier submit. */
  onEdit: () => void
  required?: boolean
}

/** "Mật khẩu" + "Nhập lại mật khẩu" for registration forms, compared while the user types.
 * A confirmation that is still a prefix of the password is not reported until the field loses focus. */
export default function NewPasswordFields({ helper, passwordError, confirmError, onEdit, required }: NewPasswordFieldsProps) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [typingConfirm, setTypingConfirm] = useState(false)
  const mark = required ? ' *' : ''
  const stillTyping = typingConfirm && password.startsWith(confirm)
  const mismatch = confirm && !stillTyping ? validatePasswordConfirm(password, confirm) : undefined
  const matched = confirm !== '' && password === confirm

  return (
    <>
      <AuthField
        label={`Mật khẩu${mark}`}
        name="password"
        type="password"
        autoComplete="new-password"
        helper={helper}
        error={passwordError}
        value={password}
        onChange={(event) => {
          setPassword(event.target.value)
          onEdit()
        }}
      />
      <AuthField
        label={`Nhập lại mật khẩu${mark}`}
        name="confirm"
        type="password"
        autoComplete="new-password"
        className={matched ? 'is-matched' : undefined}
        helper={matched ? 'Mật khẩu đã khớp.' : undefined}
        error={confirmError ?? mismatch}
        value={confirm}
        onChange={(event) => {
          setConfirm(event.target.value)
          setTypingConfirm(true)
          onEdit()
        }}
        onBlur={() => setTypingConfirm(false)}
      />
    </>
  )
}
