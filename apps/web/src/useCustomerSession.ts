import { useEffect, useState } from 'react'
import { clearAuthSession, getAuthSession } from '@dinevina/shared'

/** Phiên đăng nhập của thực khách; `restoring` là true cho đến khi biết kết quả kiểm tra phiên cũ. */
export function useCustomerSession() {
  const [userName, setUserName] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [restoring, setRestoring] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    getAuthSession(controller.signal).then((session) => {
      if (!controller.signal.aborted && session?.role === 'customer') {
        setCustomerId(session.user_id)
        setUserName(session.full_name || session.user_id)
      }
    }).catch(() => {}).finally(() => {
      if (!controller.signal.aborted) setRestoring(false)
    })
    return () => controller.abort()
  }, [])

  function signIn(name: string, id: string) {
    setUserName(name)
    setCustomerId(id)
  }

  function signOut() {
    void clearAuthSession()
    signIn('', '')
  }

  return { userName, customerId, restoring, signIn, signOut }
}
