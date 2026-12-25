import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

/** Dùng chung với đoạn script đặt theme sớm trong apps/web/index.html. */
export const THEME_STORAGE_KEY = 'dinevina.theme'

function savedTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

/** Đọc và đổi chế độ sáng/tối. Khi khách chưa chọn thì theo cài đặt của thiết bị. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const followSystem = () => {
      if (!savedTheme()) setTheme(system.matches ? 'dark' : 'light')
    }
    system.addEventListener('change', followSystem)
    return () => system.removeEventListener('change', followSystem)
  }, [])

  const toggleTheme = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Trình duyệt chặn lưu trữ: vẫn đổi giao diện cho lần xem này.
    }
    setTheme(next)
  }, [theme])

  return { theme, toggleTheme }
}
