import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'

export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : JSON.parse(raw)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // storage blocked: the value lives in memory only
    }
  }, [key, value])
  return [value, setValue]
}

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
  )
}

// The saved choice wins; until there is one, follow the operating system.
export function useTheme() {
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  const [saved, setSaved] = usePersistentState('theme-choice', null)
  const theme = saved ?? (prefersDark ? 'dark' : 'light')
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  return [theme, setSaved]
}
