import { useState } from 'react'
import { useAi } from '../lib/ai'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockRange, clockTime } from '../lib/time'
import type { Overview, QueueRow, StaffHelp, StaffQueue } from '../lib/types'
import { Button, Chip, LinkButton, Radios } from '../ui'
import { TokenKolam } from '../ui/Kolam'
import { Columns, Page, Panel, Problem } from './StaffApp'
import { AiSource } from './AiSource'
import { draftDelay, limitText } from './words'

type Act = (method: string, path: string, body?: unknown) => Promise<boolean>

function status(row: QueueRow) {
  if (row.priority) return <Chip tone="brand">Clinical priority</Chip>
  if (row.conflicts.length) return <Chip tone="warn">Time clash</Chip>
  if (row.stepped_out) return <Chip tone="brand">Stepped out</Chip>
  return <Chip>Waiting</Chip>
}

function facts(row: QueueRow) {
  return [
    row.walk_in ? 'Walk-in' : `Booked ${clockTime(row.slot)}`,
    ...(row.has_app ? [] : ['No app, call by voice']),
    ...row.commitments.map((c) => `${c.label} at ${clockTime(c.time)}`),
    ...row.limits.map(limitText),
    ...(row.move_open ? ['Has asked for a new time'] : []),
    ...(row.help_open ? ['Has asked for help'] : []),
  ].join('. ')
}

const reasons = [
  ['needs_support', 'Needs mobility or other support'],
  ['patient_asked', 'Patient asked to go later'],
  ['missed_call', 'Missed the call'],
  ['clinic_error', 'Clinic made a mistake'],
] as const

function ChangePlace({ row, act, busy, close }: { row: QueueRow; act: Act; busy: boolean; close: () => void }) {
  const [reason, setReason] = useState('')
  const move = (direction: string) => act('POST', `staff/entries/${row.id}/move`, { direction, reason })
  return (
    <div className="flex w-full flex-wrap items-end gap-3 rounded-2xl bg-neutral-soft p-4">
      <label className="flex flex-[1_1_240px] flex-col gap-2 font-bold">Why change this place? The reason is recorded.
        <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose a reason</option>
          {reasons.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      </label>
      <Button size="desk" look="secondary" disabled={!reason || busy} onClick={() => move('up')}>Move up one</Button>
      <Button size="desk" look="secondary" disabled={!reason || busy} onClick={() => move('down')}>Move down one</Button>
      <Button size="desk" look="quiet" onClick={close}>Close</Button>
      <p className="w-full text-sm">If someone looks unwell, call the clinical team. Do not use this for medical urgency.</p>
    </div>
  )
}

function Priority({ row, act, busy, close }: { row: QueueRow; act: Act; busy: boolean; close: () => void }) {
  const [level, setLevel] = useState<'emergency' | 'priority' | 'usual' | ''>('')
  const save = async () => {
    if (await act('POST', `staff/entries/${row.id}/priority`, { level })) close()
  }
  return (
    <div className="flex w-full flex-col gap-3 rounded-2xl bg-neutral-soft p-4">
      <p>Emergency care always comes first, so start care before you fill this in.</p>
      <Radios name={`level${row.id}`} label={`Your clinical decision for token ${row.token}`} value={level} onChange={setLevel}
        choices={[['emergency', 'Emergency: seen now, outside this queue'], ['priority', 'Priority: next in this queue'], ['usual', 'Back to the usual order']]} />
      <p className="text-sm">Others see “An urgent case is being seen first”, with no name or details. Your decision goes in the activity log.</p>
      <div className="flex flex-wrap gap-3">
        <Button size="desk" disabled={!level || busy} onClick={save}>Record decision</Button>
        <Button size="desk" look="quiet" onClick={close}>Close</Button>
      </div>
    </div>
  )
}

export function Queues({ overview }: { overview: Overview }) {
  const { user } = useSession()
  const [query, setQuery] = useSearchParams()
  const chosen = Number(query.get('doctor')) || overview.doctors[0]?.id
  if (!chosen) return <Page title="Queues"><p>No doctor is linked to this account.</p></Page>
  const doctorRole = user?.role === 'doctor'
  return (
    <Page title={doctorRole ? 'Your patients today' : 'Doctor queues'}
      sub={doctorRole ? `${overview.doctors[0].name}, Room ${overview.doctors[0].room}` : 'Each doctor has a separate queue.'}>
      {!doctorRole && (
        <div className="flex flex-wrap gap-3">
          {overview.doctors.map((d) => (
            <button key={d.id} type="button" aria-pressed={d.id === chosen} onClick={() => setQuery({ doctor: String(d.id) })}
              className={`flex flex-[1_1_200px] flex-col gap-0.5 rounded-2xl bg-white px-5 py-3 text-left ${d.id === chosen ? 'border-[2.5px] border-brand' : 'border-[1.5px] border-line'}`}>
              <strong className="text-lg">{d.name}</strong>
              <span className="text-sm text-muted">Room {d.room}, {d.waiting} waiting</span>
              <strong className={`text-sm ${d.delay || !d.is_available ? 'text-warn' : ''}`}>
                {!d.is_available ? 'Not available' : d.delay ? `About ${d.delay.minutes} minutes late` : 'No delay announced'}
              </strong>
            </button>
          ))}
        </div>
      )}
      <DoctorQueue key={chosen} doctorId={chosen} />
    </Page>
  )
}

function DoctorQueue({ doctorId }: { doctorId: number }) {
  const { user, api } = useSession()
  const { data: queue, reload, replace } = useLoad<StaffQueue>(`staff/doctors/${doctorId}/queue`)
  const { busy, error, run } = useAction()
  const [open, setOpen] = useState<string | null>(null)
  if (!queue) return null
  const act: Act = async (method, path, body) => {
    const ok = await run(async () => replace(await api<StaffQueue>(method, path, body)))
    if (!ok) reload()
    return ok
  }
  const works = user?.role !== 'admin'
  const reception = user?.role === 'reception'
  const current = queue.rows.find((r) => r.state === 'called' || r.state === 'in_room')
  const waiting = queue.rows.filter((r) => r.state === 'waiting')
  const missed = queue.rows.filter((r) => r.state === 'missed')
  const done = queue.rows.filter((r) => r.state === 'done' || r.state === 'emergency')
  const next = waiting[0]
  const clashing = waiting.filter((r) => r.conflicts.length)
  const step = (row: QueueRow, name: string) => act('POST', `staff/entries/${row.id}/${name}`)

  return (
    <Columns
      wide={
        <>
          <Problem code={error} />
          <section aria-live="polite" className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[20px] bg-brand p-6 text-white">
            <span className="pt-2 text-[5.5rem] leading-[0.8] font-extrabold tracking-[-3px] tabular-nums">{(current ?? next)?.token ?? '–'}</span>
            <div className="flex-[1_1_220px]">
              <span>{current ? (current.state === 'called' ? 'Called, waiting for them to come in' : 'With the doctor') : next ? 'Next patient' : 'Queue'}</span>
              <p className="text-[1.375rem] leading-[1.875rem] font-extrabold">{(current ?? next)?.name ?? 'Nobody is waiting'}</p>
              <span>{current?.state === 'in_room' && current.started_at ? `Since ${clockTime(current.started_at)}`
                : current?.called_at ? `Called at ${clockTime(current.called_at)}` : next && facts(next)}</span>
            </div>
            {works && (
              <div className="flex flex-wrap gap-3">
                {!current && <Button size="desk" look="secondary" disabled={!next || busy || !queue.doctor.is_available}
                  onClick={() => act('POST', `staff/doctors/${doctorId}/call-next`)}>
                  {next ? `Call token ${next.token}` : 'Call next'}</Button>}
                {current?.state === 'called' && <>
                  <Button size="desk" look="secondary" disabled={busy} onClick={() => step(current, 'start')}>They came in</Button>
                  <Button size="desk" look="quiet" className="!text-white" disabled={busy} onClick={() => step(current, 'miss')}>Did not come</Button></>}
                {current?.state === 'in_room' && <Button size="desk" look="secondary" disabled={busy} onClick={() => step(current, 'finish')}>Visit finished</Button>}
              </div>
            )}
            {waiting.length > 0 && (
              <div className="flex w-full flex-col gap-3 border-t border-white/30 pt-5">
                <p className="text-xl font-bold">{waiting.length === 1 ? '1 person is' : `${waiting.length} people are`} waiting
                  {clashing.length > 0 && <span className="block text-base font-medium">{clashing.length === 1 ? `Token ${clashing[0].token} has a time clash` : `Tokens ${clashing.map((r) => r.token).join(', ')} have a time clash`}</span>}</p>
                <TokenKolam tokens={waiting.map((r) => ({ token: r.token, clash: r.conflicts.length > 0 }))} />
              </div>
            )}
          </section>

          <Panel title={<span className="flex flex-wrap items-center justify-between gap-2">Waiting for {queue.doctor.name}
            <span className="text-sm font-medium text-muted">Order set by appointment time and check-in</span></span>}>
            {!waiting.length && <p className="text-muted">Nobody is waiting.</p>}
            <ol>
              {waiting.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line py-3.5">
                  <span className="w-12 text-[2.125rem] leading-none font-extrabold tabular-nums">{row.token}</span>
                  <div className="flex-[1_1_220px]">
                    <strong>{row.name}</strong>
                    <p className="text-sm text-muted">{facts(row)}</p>
                    {row.estimate && <p className="text-sm">Likely {clockRange(row.estimate.start_low, row.estimate.start_high)}</p>}
                  </div>
                  <span className="flex self-center">{status(row)}</span>
                  {reception && !row.priority && <Button size="desk" look="secondary" aria-label={`Change place for token ${row.token}`}
                    aria-expanded={open === `place${row.id}`} onClick={() => setOpen(`place${row.id}`)}>Change place</Button>}
                  {queue.can_set_priority && <Button size="desk" look="secondary" aria-label={`Set priority for token ${row.token}`}
                    aria-expanded={open === `priority${row.id}`} onClick={() => setOpen(`priority${row.id}`)}>Set priority</Button>}
                  {open === `place${row.id}` && <ChangePlace row={row} act={act} busy={busy} close={() => setOpen(null)} />}
                  {open === `priority${row.id}` && <Priority row={row} act={act} busy={busy} close={() => setOpen(null)} />}
                </li>
              ))}
            </ol>
          </Panel>

          {missed.length > 0 && (
            <Panel title="Missed their call">
              {missed.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center gap-5">
                  <span className="w-12 text-[2.125rem] leading-none font-extrabold">{row.token}</span>
                  <strong className="flex-1">{row.name}</strong>
                  {works && <Button size="desk" look="secondary" disabled={busy} onClick={() => step(row, 'rejoin')}>Back in the queue</Button>}
                </div>
              ))}
            </Panel>
          )}
          <p className="text-sm text-muted">{queue.expected.length} booked and not here yet. {done.length} seen today.</p>
        </>
      }
      side={
        <>
          <DelayPanel queue={queue} act={act} busy={busy} works={works} />
          {user?.role === 'doctor' && <>
            <OrderQuestions />
            <Panel title="Are you available?">
              <p>{queue.doctor.is_available ? 'Reception can call your next patient.' : 'No one can be called for you now.'}</p>
              <Button size="desk" look="secondary" disabled={busy}
                onClick={() => act('POST', `staff/doctors/${doctorId}/availability`, { available: !queue.doctor.is_available })}>
                {queue.doctor.is_available ? 'I’m not available' : 'I’m available now'}</Button>
            </Panel>
          </>}
          {reception && <Panel title="Someone at the desk?"><LinkButton size="desk" look="secondary" to="/staff/desk">Check in or add a walk-in</LinkButton></Panel>}
          <p className="text-sm text-muted">{queue.can_set_priority
            ? 'CareQueue never suggests who is urgent. If two people are critical, the emergency team decides using its own protocol.'
            : 'Only an authorised doctor can change someone’s medical priority. If someone looks unwell, call the clinical team.'}</p>
        </>
      }
    />
  )
}

function DelayPanel({ queue, act, busy, works }: { queue: StaffQueue; act: Act; busy: boolean; works: boolean }) {
  const d = queue.delay
  const link = `/staff/delay/${queue.doctor.id}`
  if (!d)
    return (
      <Panel title="Is the doctor running late?">
        <p>Tell patients early, so they can plan. {queue.affected} would get the message.</p>
        {works && <LinkButton size="desk" to={link}>Write a delay notice</LinkButton>}
      </Panel>
    )
  return (
    <Panel title={`About ${d.minutes} minutes late`} className="!bg-turmeric">
      <p>Patients were told at {clockTime(d.announced_at)}. Expected back at about {clockTime(d.resumes_at)}.</p>
      {works && <>
        <LinkButton size="desk" look="secondary" to={link}>Change the delay</LinkButton>
        <Button size="desk" look="quiet" className="!text-ink" disabled={busy} onClick={() => act('DELETE', `staff/doctors/${queue.doctor.id}/delay`)}>The delay is over</Button>
      </>}
    </Panel>
  )
}

/** The doctor's part of "can the test go first?" */
function OrderQuestions() {
  const { api } = useSession()
  const { data, reload } = useLoad<{ helps: StaffHelp[] }>('staff/requests')
  const { busy, error, run } = useAction()
  const asks = data?.helps.filter((h) => h.lab_agreed && h.doctor_agreed === null) ?? []
  const answer = (id: number, agreed: boolean) =>
    run(() => api('POST', `staff/helps/${id}/answer`, { agreed })).then(reload)
  return asks.map((h) => (
    <Panel key={h.id} title="Reception asks" className="border-[1.5px] border-brand">
      <p>Token {h.token}, {h.name}. Can the {h.label?.toLowerCase()} go before your consultation, at {h.new_time && clockTime(h.new_time)}? The lab has agreed.</p>
      <Problem code={error} />
      <div className="flex flex-wrap gap-3">
        <Button size="desk" look="secondary" disabled={busy} onClick={() => answer(h.id, true)}>Yes, test first</Button>
        <Button size="desk" look="secondary" disabled={busy} onClick={() => answer(h.id, false)}>No, see me first</Button>
      </div>
    </Panel>
  ))
}

export function DelayNotice() {
  const { doctorId } = useParams()
  const { api } = useSession()
  const go = useNavigate()
  const queue = useLoad<StaffQueue>(`staff/doctors/${doctorId}/queue`).data
  const { busy, error, run } = useAction()
  const [minutes, setMinutes] = useState(40)
  const [reason, setReason] = useState('called_away')
  const [text, setText] = useState<{ en: string; ta: string } | null>(null)
  const [approved, setApproved] = useState(false)
  const [byAi, setByAi] = useState(false)
  // A draft belongs to these exact choices and words. If any change, a late draft is dropped.
  const ai = useAi<{ message_en: string; message_ta: string }>(JSON.stringify([doctorId, minutes, reason, text]))
  if (!queue) return null
  const words = text ?? draftDelay(queue.doctor, minutes, reason)
  const drafted = ai.reply && ai.reply.source !== 'local' ? ai.reply : null
  // Any change to the message needs a fresh read and approval.
  const redraft = (change: () => void) => { change(); setText(null); setByAi(false); setApproved(false) }
  const edit = (part: Partial<typeof words>) => { setText({ ...words, ...part }); setApproved(false) }
  const draft = () => { setApproved(false); ai.ask(`staff/doctors/${doctorId}/delay/draft`, { minutes, reason }) }
  // The draft waits beside the message, so nothing the person wrote is replaced without their say.
  const use = () => {
    if (!drafted) return
    ai.clear() // It has been used, not outdated.
    setText({ en: drafted.data.message_en, ta: drafted.data.message_ta })
    setByAi(true)
    setApproved(false)
  }
  const clashes = queue.rows.filter((r) => r.state === 'waiting' && r.conflicts.length)
  const noApp = queue.rows.filter((r) => r.state === 'waiting' && !r.has_app)
  const send = () => run(async () => {
    await api('POST', `staff/doctors/${doctorId}/delay`, { minutes, reason, message_en: words.en, message_ta: words.ta, approved })
    go(`/staff?doctor=${doctorId}`)
  })
  return (
    <Page title={`Tell ${queue.doctor.name}’s patients about the delay`} sub="Nothing is sent until you approve it.">
      <Columns
        wide={
          <Panel>
            <div className="flex flex-wrap gap-3">
              <label className="flex flex-[1_1_200px] flex-col gap-2 font-bold">How late?
                <select className="field" value={minutes} onChange={(e) => redraft(() => setMinutes(Number(e.target.value)))}>
                  {[10, 20, 30, 40, 60, 90, 120].map((m) => <option key={m} value={m}>About {m} minutes</option>)}
                </select></label>
              <label className="flex flex-[1_1_200px] flex-col gap-2 font-bold">Reason patients will see
                <select className="field" value={reason} onChange={(e) => redraft(() => setReason(e.target.value))}>
                  <option value="called_away">Called away</option><option value="arriving_late">Arriving late</option>
                  <option value="longer_visits">Earlier visits took longer</option><option value="none">No reason given</option>
                </select></label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3"><h2>Message</h2>
              <Chip tone={approved ? 'good' : 'brand'}>{approved ? 'Checked by you' : byAi ? 'AI draft, not checked yet' : text ? 'Edited, not checked yet' : 'Standard wording, not checked yet'}</Chip></div>
            <div className="flex flex-wrap gap-3">
              <Button size="desk" look="secondary" disabled={ai.busy} onClick={draft}>{ai.busy ? 'Drafting' : drafted || byAi ? 'Regenerate' : 'Draft with Gemini'}</Button>
              {text && <Button size="desk" look="secondary" onClick={() => redraft(() => {})}>Use standard wording</Button>}
            </div>
            <Problem code={ai.error} />
            <div role="status" className="empty:hidden">
              {ai.reply?.source === 'local' && <AiSource reply={ai.reply} fallback="Your message is unchanged." />}
              {ai.outdated && !byAi && <p className="text-warn">You changed the notice, so the draft was dropped. Draft again if you want one.</p>}
              {drafted && (
                <div className="flex flex-col gap-3 rounded-2xl border-[1.5px] border-peacock p-4">
                  <h3 className="font-bold">Draft to compare</h3>
                  <p>{drafted.data.message_en}</p><p lang="ta">{drafted.data.message_ta}</p>
                  <div className="flex flex-wrap gap-3">
                    <Button size="desk" look="secondary" onClick={use}>Use this draft</Button>
                    <Button size="desk" look="quiet" onClick={ai.clear}>Discard</Button>
                  </div>
                  <AiSource reply={drafted} />
                </div>
              )}
            </div>
            <label className="flex flex-col gap-2 font-bold">English
              <textarea rows={3} maxLength={300} className="field" value={words.en} onChange={(e) => edit({ en: e.target.value })} /></label>
            <label className="flex flex-col gap-2 font-bold"><span lang="ta">தமிழ் (Tamil)</span>
              <textarea rows={4} maxLength={400} lang="ta" className="field" value={words.ta} onChange={(e) => edit({ ta: e.target.value })} /></label>
            <p className="text-sm text-muted">Leave out any patient’s name or illness.</p>
            <label className="flex min-h-12 items-center gap-3">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />I have read both messages and they are correct</label>
            <Problem code={error} />
            <div className="flex flex-wrap gap-3">
              <Button size="desk" disabled={!approved || busy || !words.en.trim() || !words.ta.trim()} onClick={send}>Approve and send to {queue.affected}</Button>
              <LinkButton size="desk" look="secondary" to={`/staff?doctor=${doctorId}`}>Cancel</LinkButton>
            </div>
          </Panel>
        }
        side={
          <Panel title="Who this affects">
            <p><strong>{queue.affected}</strong> still to be seen today get a new time range.</p>
            {clashes.length > 0 && <p><strong>Time clash already:</strong> token {clashes.map((r) => r.token).join(', ')}.</p>}
            {noApp.length > 0 && <p><strong>No app:</strong> token {noApp.map((r) => r.token).join(', ')}. Please tell them in person.</p>}
          </Panel>
        }
      />
    </Page>
  )
}
