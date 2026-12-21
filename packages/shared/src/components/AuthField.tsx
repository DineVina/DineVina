import { useId, useState } from 'react'
import type { InputHTMLAttributes } from 'react'

type AuthFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: string
  helper?: string
  error?: string
}

const EyeIcon = ({ crossed }: { crossed: boolean }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {crossed && <path d="M3 3l18 18" />}
  </svg>
)

/** Labelled text field matching the Figma "Input / Field" component (default and error states).
 * Password fields get a show/hide toggle; each field keeps its own visibility state. */
export default function AuthField({ label, helper, error, className, type, ...inputProps }: AuthFieldProps) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const noteId = `${id}-note`
  const note = error || helper
  const isPassword = type === 'password'
  const input = (
    <input
      id={id}
      type={isPassword && visible ? 'text' : type}
      aria-invalid={error ? true : undefined}
      aria-describedby={note ? noteId : undefined}
      {...inputProps}
    />
  )
  return (
    <div className={`auth-field${error ? ' has-error' : ''}${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>{label}</label>
      {isPassword ? (
        <div className="auth-password">
          {input}
          <button
            type="button"
            className="auth-password-toggle"
            aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={visible}
            aria-controls={id}
            title={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            onClick={() => setVisible((v) => !v)}
          >
            <EyeIcon crossed={visible} />
          </button>
        </div>
      ) : input}
      {note && (
        <p id={noteId} className="auth-field-note" role={error ? 'alert' : undefined}>
          {note}
        </p>
      )}
    </div>
  )
}
