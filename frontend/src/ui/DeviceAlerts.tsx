import { useEffect, useState } from 'react'
import { deviceAlerts } from '../lib/native'
import { Button, Icon } from '.'

/** Turns on the device's own notifications. Shown until the person has answered. */
export function DeviceAlerts({ title, text, button, off }: { title: string; text: string; button: string; off: string }) {
  const [state, setState] = useState<'on' | 'ask' | 'off' | null>(null)
  useEffect(() => { deviceAlerts().then(setState, () => {}) }, [])
  if (!state || state === 'on') return null
  return (
    <section className="flex flex-col gap-4 rounded-card bg-brand-tint p-5 sm:flex-row sm:items-center">
      <span className="flex min-w-0 flex-1 gap-3"><span className="text-brand"><Icon name="bell" /></span>
        <span><strong className="block">{title}</strong>{state === 'off' ? off : text}</span></span>
      {state === 'ask' && <Button size="desk" onClick={() => { deviceAlerts(true).then(setState, () => {}) }}>{button}</Button>}
    </section>
  )
}
