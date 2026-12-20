import { useId } from 'react'
import type { InputHTMLAttributes } from 'react'

type AuthFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: string
  helper?: string
  error?: string
}

/** Labelled text field matching the Figma "Input / Field" component (default and error states). */
export default function AuthField({ label, helper, error, className, ...inputProps }: AuthFieldProps) {
  const id = useId()
  const noteId = `${id}-note`
  const note = error || helper
  return (
    <div className={`auth-field${error ? ' has-error' : ''}${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        {...inputProps}
      />
      {note && (
        <p id={noteId} className="auth-field-note" role={error ? 'alert' : undefined}>
          {note}
        </p>
      )}
    </div>
  )
}
