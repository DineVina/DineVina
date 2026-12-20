import PassportModal from './auth/PassportModal'
import ProfileModal from './auth/ProfileModal'

export default function AccountModal({
  user,
  onClose,
  onLogin,
  onLogout,
}: {
  user: string
  onClose: () => void
  onLogin: (name: string, email: string, customerId: string) => void
  onLogout: () => void
}) {
  if (user) return <ProfileModal name={user} onClose={onClose} onLogout={onLogout} />

  return (
    <PassportModal
      onClose={onClose}
      onSignedIn={(account) => {
        onLogin(account.name, account.email, account.customerId)
        onClose()
      }}
    />
  )
}
