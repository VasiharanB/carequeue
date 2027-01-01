import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** In the app only: a slow first answer usually means the free server is waking up, so say that. */
export function Waking() {
  const { t } = useTranslation()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const hear = (event: Event) => setSlow((event as CustomEvent<boolean>).detail)
    window.addEventListener('carequeue:slow', hear)
    return () => window.removeEventListener('carequeue:slow', hear)
  }, [])
  return (
    <div role="status" className="fixed inset-x-4 bottom-4 z-30 rounded-card bg-deep p-4 font-semibold text-white shadow-lift empty:hidden">
      {slow ? t('waking') : ''}
    </div>
  )
}
