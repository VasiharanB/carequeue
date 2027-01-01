import { useEffect, useState } from 'react'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockTime, dayName, today } from '../lib/time'
import { Button, Chip } from '../ui'
import { Columns, Page, Panel, Phone, Problem } from './StaffApp'
import { actionText } from './words'

interface Log { id: number; at: string; action: string; token: number | null; actor: string | null; role: string | null; doctor: string | null }
interface Rules { allow_wait_elsewhere: boolean; return_when_ahead: number; late_grace_minutes: number; rejoin_after: number }
interface Account { id: number; name: string; username: string; role: string; phone: string; is_active: boolean; can_set_priority: boolean | null }

function ClinicRules() {
  const { api } = useSession()
  const { data } = useLoad<Rules>('staff/settings')
  const { busy, error, run } = useAction()
  const [rules, setRules] = useState<Rules | null>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (data) setRules((mine) => mine ?? data)
  }, [data])
  if (!rules) return null
  const change = (part: Partial<Rules>) => { setRules({ ...rules, ...part }); setSaved(false) }
  const number = (key: 'return_when_ahead' | 'late_grace_minutes' | 'rejoin_after', text: string, min: number, max: number) => (
    <label className="flex flex-col gap-2 font-semibold">{text}
      <input type="number" min={min} max={max} className="field" value={rules[key]} onChange={(e) => change({ [key]: Number(e.target.value) })} /></label>
  )
  return (
    <Panel title="Clinic rules">
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" checked={rules.allow_wait_elsewhere} onChange={(e) => change({ allow_wait_elsewhere: e.target.checked })} />Patients may wait elsewhere</label>
      {number('return_when_ahead', 'Call people back when this many are before them', 1, 10)}
      {number('late_grace_minutes', 'Minutes late before a booked place is lost', 0, 60)}
      {number('rejoin_after', 'After a missed call, rejoin behind this many', 0, 10)}
      <Problem code={error} />
      <Button size="desk" disabled={busy} onClick={() => run(() => api('PUT', 'staff/settings', rules)).then(setSaved)}>Save rules</Button>
      {saved && <p role="status" className="font-semibold text-good">Saved</p>}
    </Panel>
  )
}

function Accounts() {
  const { api, user } = useSession()
  const { data, replace } = useLoad<Account[]>('staff/accounts')
  const { busy, error, run } = useAction()
  const change = (id: number, body: Partial<Account>) => run(async () => replace(await api<Account[]>('PATCH', `staff/accounts/${id}`, body)))
  return (
    <Panel title="Staff accounts">
      <Problem code={error} />
      {data?.map((a) => (
        <div key={a.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3">
          <div className="flex-[1_1_160px]"><strong>{a.name}</strong><p className="text-sm text-muted">{a.username}, {a.role}{a.phone && <>. <Phone number={a.phone} /></>}</p></div>
          {a.can_set_priority !== null && (
            <label className="flex min-h-12 items-center gap-3">
              <input type="checkbox" disabled={busy} checked={a.can_set_priority} onChange={(e) => change(a.id, { can_set_priority: e.target.checked })} />May set clinical priority</label>
          )}
          {a.id === user?.id ? <Chip>You</Chip>
            : <Button size="desk" look="secondary" disabled={busy} aria-label={`${a.is_active ? 'Switch off' : 'Switch on'} ${a.name}`} onClick={() => change(a.id, { is_active: !a.is_active })}>{a.is_active ? 'Switch off' : 'Switch on'}</Button>}
        </div>
      ))}
    </Panel>
  )
}

interface Setup { live: boolean; database: boolean; phones: number; doctors: number; ai: string | null; ai_used: number; ai_limit: number }

/** Shows whether the private settings reached the server. Their values never leave it. */
function Status() {
  const { data } = useLoad<Setup>('staff/status')
  if (!data?.live) return null
  const rows: [string, boolean, string][] = [
    ['Database', data.database, data.database ? 'Visits are kept' : 'Visits are lost when the server sleeps. Add DATABASE_URL.'],
    ['Doctors’ numbers', data.phones === data.doctors, `${data.phones} of ${data.doctors} added`],
    ['Gemini', !data.ai, data.ai === 'not_configured' ? 'Add GEMINI_API_KEY' : data.ai ? 'Turned off' : `Key added. ${data.ai_used} of ${data.ai_limit} calls used today`],
  ]
  return (
    <Panel title="Setup">
      <ul>
        {rows.map(([name, ok, text]) => (
          <li key={name} className="flex items-center justify-between gap-4 border-t border-line py-3"><span><strong>{name}</strong><br /><span className="text-sm text-muted">{text}</span></span><Chip tone={ok ? 'good' : 'warn'}>{ok ? 'Ready' : 'Missing'}</Chip></li>
        ))}
      </ul>
    </Panel>
  )
}

export function Admin() {
  const logs = useLoad<Log[]>('staff/audit').data
  return (
    <Page title="Hospital admin" sub="Accounts, clinic rules and the activity log.">
      <Columns
        wide={
          <>
            <Accounts />
            <Panel title="Activity log">
              <p className="text-sm text-muted">Tokens only. No patient names or medical details are kept here.</p>
              <ol>
                {logs?.map((l) => (
                  <li key={l.id} className="flex gap-4 border-t border-line py-3"><span className="w-20 flex-none"><strong>{clockTime(l.at)}</strong><br /><span className="text-sm text-muted">{dayName(today(l.at), false)}</span></span>
                    <div><strong>{actionText(l.action, l.token)}</strong><p className="text-sm text-muted">{[l.doctor, `By ${l.actor ?? l.role ?? 'the system'}`].filter(Boolean).join('. ')}</p></div></li>
                ))}
                {logs?.length === 0 && <li>Nothing yet.</li>}
              </ol>
            </Panel>
          </>
        }
        side={<><Status /><ClinicRules /></>}
      />
    </Page>
  )
}
