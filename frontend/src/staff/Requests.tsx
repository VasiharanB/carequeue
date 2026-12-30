import { useState } from 'react'
import { useAction, useLoad, useSession } from '../lib/session'
import { addDays, clockTime, dayName, minutes } from '../lib/time'
import type { StaffHelp, StaffMove } from '../lib/types'
import { Button, Chip, DayStrip, doctorLane } from '../ui'
import { Columns, Page, Panel, Problem } from './StaffApp'
import { limitText } from './words'

const at = (date: string, slot: string) => `${dayName(date, false)}, ${clockTime(slot)}`

export function Requests() {
  const { data, reload } = useLoad<{ moves: StaffMove[]; helps: StaffHelp[] }>('staff/requests')
  if (!data) return null
  const mine = data.moves.filter((m) => m.status === 'waiting_staff')
  const theirs = data.moves.filter((m) => m.status === 'waiting_patient')
  return (
    <Page title="Requests" sub="Patients keep their current place until you confirm a new time.">
      <Columns
        wide={
          <>
            {!mine.length && !data.helps.length && <Panel><p>No requests are waiting.</p></Panel>}
            {mine.map((m) => <MoveCard key={m.id} move={m} reload={reload} />)}
            {data.helps.map((h) => <HelpCard key={h.id} help={h} reload={reload} />)}
          </>
        }
        side={
          <>
            {theirs.map((m) => (
              <Panel key={m.id} title={`Waiting for token ${m.token}`}><p>You offered {at(m.to_date, m.to_slot)}. The patient keeps today’s place until they accept.</p></Panel>
            ))}
            <Panel title="How a change works" className="!bg-neutral-soft">
              <p>We check the slot once more when you confirm. The old place is released only after the new time is saved. If the slot has gone, nothing changes for the patient.</p>
            </Panel>
          </>
        }
      />
    </Page>
  )
}

function MoveCard({ move: m, reload }: { move: StaffMove; reload: () => void }) {
  const { api } = useSession()
  const { busy, error, run } = useAction()
  const [offering, setOffering] = useState(false)
  const decide = (decision: string) => run(() => api('POST', `staff/moves/${m.id}/decide`, { decision })).then(reload)
  const offer = (date: string, slot: string) => run(async () => {
    await api('POST', `staff/moves/${m.id}/decide`, { decision: 'declined' })
    await api('POST', `staff/doctors/${m.doctor.id}/visits/${m.visit_id}/offer`, { date, slot })
  }).then(reload)
  const others = m.commitments.map((c) => ({ name: c.label, start: minutes(c.time), end: minutes(c.time) + c.minutes, kind: 'other' as const }))
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Token {m.token}, {m.name}</h2>
        <Chip tone="warn">Waiting for you since {clockTime(m.created_at)}</Chip>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="flex-[1_1_220px] rounded-2xl bg-neutral-soft p-4">
          <span className="text-sm text-muted">Has now</span><p><strong>{at(m.from_date, m.from_slot)}</strong></p>
          <p className="text-sm text-muted">Token {m.token}, {m.doctor.name}</p></div>
        <div className="flex-[1_1_220px] rounded-2xl bg-good-soft p-4">
          <span className="text-sm text-muted">Asks for</span><p><strong>{at(m.to_date, m.to_slot)}</strong></p>
          <p className={`text-sm font-bold ${m.slot_free ? 'text-good' : 'text-warn'}`}>{m.slot_free ? 'Free, and held for this patient' : 'No longer free'}</p></div>
      </div>
      {(others.length > 0 || m.limits.length > 0) && <>
        <div><h2>Their day if nothing changes</h2><p className="text-sm text-muted">Shared by the patient to help plan the visit.</p></div>
        <DayStrip lanes={[...(m.estimate ? [doctorLane(m.doctor.name, m.estimate)] : []), ...others]}
          limits={m.limits.map((l) => ({ label: limitText(l), at: minutes(l.time) }))} />
      </>}
      <Problem code={error} />
      <div className="flex flex-wrap gap-3">
        <Button size="desk" disabled={busy || !m.slot_free} onClick={() => decide('confirmed')}>Confirm {at(m.to_date, m.to_slot)}</Button>
        <Button size="desk" look="secondary" aria-expanded={offering} disabled={busy} onClick={() => setOffering(!offering)}>Offer another time</Button>
        <Button size="desk" look="secondary" disabled={busy} onClick={() => decide('declined')}>Can’t change, keep the visit</Button>
      </div>
      {offering && <OfferSlots doctorId={m.doctor.id} from={m.from_date} busy={busy} choose={offer} />}
    </Panel>
  )
}

function OfferSlots({ doctorId, from, busy, choose }: {
  doctorId: number; from: string; busy: boolean; choose: (date: string, slot: string) => void
}) {
  const [date, setDate] = useState(from)
  const slots = useLoad<{ slot: string; free: boolean }[]>(`doctors/${doctorId}/slots?date=${date}`).data
  const free = slots?.filter((s) => s.free) ?? []
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-4">
      <label className="flex flex-col gap-2 font-bold">Day
        <select className="field" value={date} onChange={(e) => setDate(e.target.value)}>
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
        </select></label>
      <div className="flex flex-wrap gap-2">
        {free.slice(0, 18).map((s) => <Button key={s.slot} size="desk" look="secondary" disabled={busy} onClick={() => choose(date, s.slot)}>{clockTime(s.slot)}</Button>)}
        {slots && !free.length && <p>No free times on this day.</p>}
      </div>
      <p className="text-sm">The patient must accept before anything changes.</p>
    </div>
  )
}

function HelpCard({ help: h, reload }: { help: StaffHelp; reload: () => void }) {
  const { api } = useSession()
  const { busy, error, run } = useAction()
  const [test, setTest] = useState('')
  const [time, setTime] = useState('')
  const movable = h.commitments.filter((c) => c.order_rule !== 'after_consult')
  const ask = () => run(() => api('POST', `staff/helps/${h.id}/ask-doctor`, { commitment: Number(test), new_time: time })).then(reload)
  const finish = () => run(() => api('POST', `staff/helps/${h.id}/resolve`)).then(reload)
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Token {h.token}, {h.name} asks for help</h2><Chip tone="warn">Since {clockTime(h.created_at)}</Chip></div>
      <p>{h.doctor.name}. {h.commitments.map((c) => `${c.label} at ${clockTime(c.time)}`).join('. ')}</p>
      {h.lab_agreed ? (
        <p className="rounded-2xl bg-neutral-soft p-4"><strong>{h.doctor_agreed ? 'The doctor agreed. Waiting for the patient to accept.' : `Waiting for ${h.doctor.name} to answer.`}</strong><br />
          {h.label} moved to {h.new_time && clockTime(h.new_time)}, before the consultation.</p>
      ) : movable.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-4">
          <strong>Can a test go before the doctor?</strong>
          <p className="text-sm">You can’t approve this alone. Ask the lab first, then we ask the doctor and the patient.</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-[1_1_180px] flex-col gap-2 font-bold">Test
              <select className="field" value={test} onChange={(e) => setTest(e.target.value)}>
                <option value="">Choose</option>{movable.map((c) => <option key={c.id} value={c.id}>{c.label}, {clockTime(c.time)}</option>)}
              </select></label>
            <label className="flex flex-[1_1_180px] flex-col gap-2 font-bold">Time the lab agreed to
              <input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} /></label>
            <Button size="desk" disabled={!test || !time || busy} onClick={ask}>The lab agreed, ask {h.doctor.name}</Button>
          </div>
        </div>
      )}
      <Problem code={error} />
      <Button size="desk" look="quiet" className="self-start !px-0" disabled={busy} onClick={finish}>I have helped them, close this</Button>
    </Panel>
  )
}
