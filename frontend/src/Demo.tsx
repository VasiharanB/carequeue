import { useState } from 'react'
import { useAction } from './lib/session'
import { call } from './lib/api'
import { useConfig } from './lib/config'
import { clockTime } from './lib/time'
import { Button, Logo } from './ui'

/** Patient phone and staff screen side by side, for presenting. Demo mode only. */
export default function Demo() {
  const config = useConfig()
  const { busy, error, run } = useAction()
  const [now, setNow] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const send = (action: 'reset' | 'forward') => run(async () => {
    setNow((await call<{ now: string }>('patient', 'POST', 'demo', { action })).now)
    if (action === 'reset') setRound((r) => r + 1) // Old visit pages no longer exist.
  })
  if (config && !config.demo) return <p className="p-8">The demo page is off on this server.</p>
  return (
    <main className="flex h-dvh min-w-[1100px] flex-col">
      <header className="flex items-center gap-4 border-b border-line bg-white px-6 py-3">
        <h1 className="flex flex-1 items-center gap-3 !text-xl"><Logo />CareQueue demo</h1>
        <span role="status">{error ? 'That did not work. Try again.' : (now ?? config?.now) && `Clinic time ${clockTime((now ?? config?.now)!)}`}</span>
        <a href="/" target="_blank" rel="noreferrer" className="flex min-h-12 items-center px-2 font-semibold text-brand underline-offset-4 hover:underline">Patient website</a>
        <Button size="desk" look="secondary" disabled={busy} onClick={() => send('forward')}>10 minutes later</Button>
        <Button size="desk" look="secondary" disabled={busy} onClick={() => send('reset')}>Start the story again</Button>
      </header>
      <div className="flex min-h-0 flex-1 gap-6 bg-neutral-soft p-6">
        <iframe key={`p${round}`} title="Patient phone" src="/" allow="microphone" className="h-full w-[390px] flex-none rounded-[32px] border-8 border-brand-dark bg-page" />
        <iframe key={`s${round}`} title="Staff screen" src="/staff" className="h-full min-w-0 flex-1 rounded-card border border-line bg-page" />
      </div>
    </main>
  )
}
