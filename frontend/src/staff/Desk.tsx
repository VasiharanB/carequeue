import QRCode from 'qrcode'
import { useEffect, useState, type FormEvent } from 'react'
import { SITE } from '../lib/native'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockTime } from '../lib/time'
import type { Overview, StaffQueue } from '../lib/types'
import { Button } from '../ui'
import { Columns, Page, Panel, Phone, Problem } from './StaffApp'

function Expected({ doctorId, phone, find }: { doctorId: number; phone: string; find: string }) {
  const { api } = useSession()
  const { data, replace, reload } = useLoad<StaffQueue>(`staff/doctors/${doctorId}/queue`)
  const { busy, error, run } = useAction()
  const word = find.trim().toLowerCase()
  const list = data?.expected.filter((v) => !word || String(v.token) === word || v.name.toLowerCase().includes(word)) ?? []
  if (!data || !list.length) return null
  const checkIn = (id: number) =>
    run(async () => replace(await api<StaffQueue>('POST', `staff/doctors/${doctorId}/visits/${id}/check-in`))).then((ok) => ok || reload())
  return (
    <div>
      <h3 className="pb-2 font-semibold">{data.doctor.name}, Room {data.doctor.room}{phone && <> <Phone number={phone} /></>}</h3>
      <Problem code={error} />
      {list.map((v) => (
        <div key={v.visit_id} className="flex items-center gap-4 border-t border-line py-3.5">
          <span className="w-8 flex-none text-2xl font-semibold tabular-nums">{v.token}</span>
          <div className="min-w-0 flex-1"><strong>{v.name}</strong><p className="text-sm text-muted">Booked {clockTime(v.slot)}{v.phone && <>. <Phone number={v.phone} /></>}</p></div>
          <Button size="desk" className="fit flex-none max-sm:!px-4" disabled={busy} aria-label={`Check in token ${v.token}`} onClick={() => checkIn(v.visit_id)}>Check in</Button>
        </div>
      ))}
    </div>
  )
}

export function Desk({ overview }: { overview: Overview }) {
  const { api } = useSession()
  const { busy, error, run } = useAction()
  const [find, setFind] = useState('')
  const [given, setGiven] = useState<{ token: number; doctor: string } | null>(null)
  const [qr, setQr] = useState('')
  const code = overview.checkin_code
  useEffect(() => {
    if (code) QRCode.toDataURL(`${SITE}/checkin?code=${code}`, { width: 360, margin: 2 }).then(setQr)
  }, [code])
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const element = event.currentTarget
    const form = new FormData(element)
    run(async () => {
      const queue = await api<StaffQueue>('POST', `staff/doctors/${form.get('doctor')}/walk-in`, { name: form.get('name'), phone: form.get('phone') })
      setGiven({ token: Math.max(...queue.rows.filter((r) => r.walk_in).map((r) => r.token)), doctor: queue.doctor.name })
      element.reset()
    })
  }
  return (
    <Page title="Check someone in" sub="For people without a phone, or anyone who would like help.">
      <Columns
        wide={
          <Panel title="Booked and not here yet">
            <label className="flex flex-col gap-2 font-semibold">Token or name
              <input className="field" type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
            {overview.doctors.map((d) => <Expected key={d.id} doctorId={d.id} phone={d.phone} find={find} />)}
          </Panel>
        }
        side={
          <>
            <Panel title="Add a walk-in">
              <form onSubmit={add} className="flex flex-col gap-4">
                <label className="flex flex-col gap-2 font-semibold">Name<input name="name" className="field" required maxLength={80} /></label>
                <label className="flex flex-col gap-2 font-semibold">Phone, if they have one
                  <input name="phone" type="tel" className="field" pattern="\+?[0-9 ]{10,15}" title="10 to 15 digits" /></label>
                <label className="flex flex-col gap-2 font-semibold">Doctor
                  <select name="doctor" className="field">{overview.doctors.filter((d) => d.is_available).map((d) => <option key={d.id} value={d.id}>{d.name}, {d.waiting} waiting</option>)}</select></label>
                <Problem code={error} />
                <Button type="submit" size="desk" disabled={busy}>Give a token</Button>
              </form>
              {given && <p role="status" className="rounded-card bg-good-soft p-4 font-semibold text-good">Token {given.token} for {given.doctor}. Tell the patient their number.</p>}
              <p className="text-sm text-muted">Walk-ins join by the time they arrive.</p>
            </Panel>
            {code && (
              <Panel title="Check-in code for the door">
                {qr && <img src={qr} alt="QR code that opens check-in" width={180} height={180} />}
                <p>Or type <strong>{code}</strong></p>
              </Panel>
            )}
          </>
        }
      />
    </Page>
  )
}
