import { useSyncExternalStore } from 'react'

const query = matchMedia('(min-width: 64rem)')
const listen = (changed: () => void) => {
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

/** True where the website layout is used. Same width as Tailwind's `lg`. */
export const useWide = () => useSyncExternalStore(listen, () => query.matches)
