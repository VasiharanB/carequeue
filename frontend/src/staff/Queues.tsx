import { useState, type ReactNode } from 'react'
import { useAi } from '../lib/ai'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useConfig } from '../lib/config'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockRange, clockTime, dayName, today } from '../lib/time'
import type { Overview, QueueRow, StaffHelp, StaffQueue } from '../lib/types'
import { Button, Chip, Icon, LinkButton, Note, Radios } from '../ui'
import { Portrait } from '../ui/Portrait'
import { Columns, Page, Panel, Phone, Problem, Tiles } from './StaffApp'
import { AiSource } from './AiSource'
import { draftDelay, limitText, minutesSince } from './words'

type Act = (method: string, path: string, body?: unknown) => Promise<boolean>

function status(row: QueueRow) {
  if (row.priority) return <Chip tone="danger">Clinical priority</Chip>
  if (row.conflicts.length) return <Chip tone="warn">May overlap</Chip>
  if (row.stepped_out) return <Chip>Stepped out</Chip>
  return <Chip>Waiting</Chip>
}

const lateChip = (q: { doctor: { is_available: boolean }; delay: { minutes: number } | null }) =>
  !q.doctor.is_available ? <Chip>Not available</Chip>
    : q.delay ? <Chip tone="warn">{q.delay.minutes} min late</Chip> : <Chip tone="good">On time</Chip>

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
    <div className="flex w-full flex-wrap items-end gap-3 rounded-card bg-neutral-soft p-4">
      <label className="flex flex-[1_1_240px] flex-col gap-2 font-semibold">Why change this place? The reason is recorded.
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
    <div className="flex w-full flex-col gap-3 rounded-card bg-neutral-soft p-4">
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
  const config = useConfig()
  const [query] = useSearchParams()
  const { doctors, now } = overview
  const when = `${dayName(today(now))}, ${clockTime(now)}`
  if (!doctors.length) return <Page title="Queues"><p>No doctor is linked to this account.</p></Page>
  const mine = user?.role === 'doctor'
  const chosen = mine ? doctors[0] : doctors.find((d) => d.id === Number(query.get('doctor')))
  if (chosen) return <DoctorQueue key={chosen.id} doctorId={chosen.id} when={when} />

  const late = doctors.filter((d) => d.delay)
  const busy = doctors.filter((d) => d.waiting).length
  const waiting = doctors.reduce((n, d) => n + d.waiting, 0)
  const first = overview.longest_wait
  const requests = overview.moves + overview.helps
  const reception = user?.role === 'reception'
  return (
    <Page title="Queues now" sub={`${user?.hospital.name}. ${when}`} actions={reception && <LinkButton size="desk" to="/staff/desk">Check in or add a walk-in</LinkButton>}>
      <Tiles items={[
        ['People waiting', String(waiting), busy ? `In ${busy} ${busy === 1 ? 'queue' : 'queues'}` : 'All queues are empty'],
        ['Longest wait', first ? `${minutesSince(first.since, now)} min` : 'None', first ? `Token ${first.token}, ${first.doctor}` : 'Nobody is waiting'],
        ['Doctors with a delay', String(late.length), late.map((d) => `${d.name}, ${d.delay!.minutes} min`).join('. ') || 'No delay announced'],
        ['Requests to answer', String(requests), overview.oldest_request ? `Oldest: ${minutesSince(overview.oldest_request, now)} min` : 'Nothing is waiting'],
      ]} />
      {config?.live && <p className="-my-2 text-sm text-muted">Most patients here are assumed. They check in by themselves, and are seen by themselves until someone uses that doctor’s queue today.</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-5">
        {doctors.map((d) => <QueueColumn key={d.id} doctorId={d.id} name={d.name} />)}
      </div>
    </Page>
  )
}

/** One doctor's queue, its data and the change that keeps it fresh */
function useQueue(doctorId: number) {
  const { api } = useSession()
  const { data: queue, reload, replace } = useLoad<StaffQueue>(`staff/doctors/${doctorId}/queue`)
  const { busy, error, run } = useAction()
  const act: Act = async (method, path, body) => {
    const ok = await run(async () => replace(await api<StaffQueue>(method, path, body)))
    if (!ok) reload()
    return ok
  }
  const current = queue?.rows.find((r) => r.state === 'called' || r.state === 'in_room')
  const waiting = queue?.rows.filter((r) => r.state === 'waiting') ?? []
  return { queue, act, busy, error, current, waiting }
}

/** The next step for this queue: call, came in or not, then finished. */
function QueueSteps({ queue, current, next, act, busy }: { queue: StaffQueue; current?: QueueRow; next?: QueueRow; act: Act; busy: boolean }) {
  const step = (name: string) => act('POST', `staff/entries/${current!.id}/${name}`)
  if (current?.state === 'called')
    return (
      <>
        <Button size="desk" disabled={busy} onClick={() => step('start')}>They came in</Button>
        <Button size="desk" look="secondary" disabled={busy} onClick={() => step('miss')}>Did not come</Button>
      </>
    )
  if (current) return <Button size="desk" disabled={busy} onClick={() => step('finish')}>Visit finished</Button>
  return (
    <Button size="desk" disabled={!next || busy || !queue.doctor.is_available} onClick={() => act('POST', `staff/doctors/${queue.doctor.id}/call-next`)}>
      {next ? `Call token ${next.token}` : 'Call next'}</Button>
  )
}

const nowText = (row: QueueRow) => row.state === 'called' ? `Called at ${clockTime(row.called_at!)}` : 'With the doctor'

/** A doctor's queue on the board. The buttons line up along the bottom of every column. */
function QueueColumn({ doctorId, name }: { doctorId: number; name: string }) {
  const { user } = useSession()
  const { queue, act, busy, error, current, waiting } = useQueue(doctorId)
  // Each column keeps its place while it loads, so nothing moves under the pointer.
  if (!queue) return <div className="min-h-96 rounded-card bg-white p-5 shadow-card"><h2>{name}</h2><p className="pt-2 text-sm text-muted">Loading the queue…</p></div>
  const works = user?.role === 'reception'
  const line = 'flex items-center gap-4 border-t border-line px-5 py-3.5'
  const row = (r: QueueRow, sub: string, chip: ReactNode) => (
    <li key={r.id} className={line}>
      <span className="w-8 flex-none text-2xl font-semibold tabular-nums">{r.token}</span>
      <span className="min-w-0 flex-1"><strong>{r.name}</strong><br /><span className="text-sm text-muted">{sub}{r.phone && <>. <Phone number={r.phone} /></>}</span></span>
      <span className="flex-none">{chip}</span>
    </li>
  )
  const missed = queue.rows.filter((r) => r.state === 'missed').length
  return (
    <section aria-label={queue.doctor.name} className="flex flex-col overflow-hidden rounded-card bg-white shadow-card">
      <div className="relative flex min-h-[120px] flex-col overflow-hidden bg-brand-tint py-2.5 pr-4 pl-26">
        <Portrait who={queue.doctor.portrait} className="absolute bottom-[min(0px,calc(100%-158px))] -left-3 w-[120px]" />
        <h2 className="!leading-tight"><Link to={`/staff?doctor=${doctorId}`} className="inline-flex min-h-11 items-center gap-1 hover:text-brand">{queue.doctor.name}<Icon name="next" size={18} /></Link></h2>
        <p className="pb-2 text-sm text-muted">{queue.doctor.department.name}, Room {queue.doctor.room}</p>
        {lateChip(queue)}
      </div>
      <ol>
        {current && row(current, nowText(current), <Chip tone="brand">{current.state === 'called' ? 'Called' : 'In room'}</Chip>)}
        {waiting.map((r, i) => row(r, [
          r.walk_in ? 'Walk-in' : `Booked ${clockTime(r.slot)}`, ...(r.has_app ? [] : ['No app']), ...r.limits.map(limitText),
          ...(r.move_open ? ['Asked for a new time'] : []), ...(r.help_open ? ['Asked for help'] : []),
        ].join('. '), i === 0 && !r.priority && !r.conflicts.length && !r.stepped_out ? <Chip>Next</Chip> : status(r)))}
        {!current && !waiting.length && <li className={`${line} text-muted`}>Nobody is waiting.</li>}
      </ol>
      <div className="mt-auto flex flex-col gap-3 p-5">
        <p className="text-sm text-muted">{queue.expected.length} booked and not here yet.{missed > 0 && ` ${missed} missed the call.`}</p>
        <Problem code={error} />
        {works && (
          <div className="grid grid-cols-2 gap-2.5 [&>*]:!px-2">
            <QueueSteps queue={queue} current={current} next={waiting[0]} act={act} busy={busy} />
            <LinkButton size="desk" look="secondary" className={current?.state === 'called' ? 'col-span-2' : ''} to={`/staff/delay/${doctorId}`}>{queue.delay ? 'Change the delay' : 'Delay notice'}</LinkButton>
            {queue.delay && <Button size="desk" look="quiet" className="col-span-2" disabled={busy} onClick={() => act('DELETE', `staff/doctors/${doctorId}/delay`)}>The delay is over</Button>}
          </div>
        )}
      </div>
    </section>
  )
}

/** Everything about one queue: the doctor's own page, and what reception opens from the board. */
function DoctorQueue({ doctorId, when }: { doctorId: number; when: string }) {
  const { user } = useSession()
  const { queue, act, busy, error, current, waiting } = useQueue(doctorId)
  const [open, setOpen] = useState<string | null>(null)
  if (!queue) return null
  const works = user?.role !== 'admin'
  const reception = user?.role === 'reception'
  const doctorRole = user?.role === 'doctor'
  const missed = queue.rows.filter((r) => r.state === 'missed')
  const done = queue.rows.filter((r) => r.state === 'done' || r.state === 'emergency')
  const next = waiting[0]
  const shown = current ?? next

  return (
    <Page title={`${queue.doctor.name}, Room ${queue.doctor.room}`} sub={when} actions={
      <>
        {lateChip(queue)}
        {doctorRole ? (
          <Button size="desk" look="secondary" disabled={busy}
            onClick={() => act('POST', `staff/doctors/${doctorId}/availability`, { available: !queue.doctor.is_available })}>
            {queue.doctor.is_available ? 'I’m not available' : 'I’m available now'}</Button>
        ) : <LinkButton size="desk" look="secondary" to="/staff">All queues</LinkButton>}
      </>
    }>
      <Columns
        wide={
          <>
            <Problem code={error} />
            <section aria-live="polite" className="on-dark flex flex-wrap items-center gap-x-7 gap-y-4 rounded-card bg-brand-dark p-6 text-white">
              <span className="text-[4rem] leading-none font-bold tabular-nums">{shown?.token ?? '–'}</span>
              <div className="flex-[1_1_200px]">
                <span>{current ? (current.state === 'called' ? 'Called, waiting for them to come in' : doctorRole ? 'With you now' : 'With the doctor') : next ? 'Next patient' : 'Queue'}</span>
                <p className="text-2xl leading-[1.3] font-semibold">{shown?.name ?? 'Nobody is waiting'}</p>
                {shown?.phone && <p><Phone number={shown.phone} /></p>}
                <span>{current?.state === 'in_room' && current.started_at ? `Started ${clockTime(current.started_at)}`
                  : current?.called_at ? `Called at ${clockTime(current.called_at)}` : next && facts(next)}</span>
              </div>
              {works && <div className="flex flex-wrap gap-3 max-sm:w-full"><QueueSteps queue={queue} current={current} next={next} act={act} busy={busy} /></div>}
            </section>

            <Panel title={<span className="flex flex-wrap items-center justify-between gap-2">{doctorRole ? 'Next in your queue' : `Waiting for ${queue.doctor.name}`}
              <span className="text-sm font-normal text-muted">Order set by appointment time and check-in</span></span>}>
              {!waiting.length && <p className="text-muted">Nobody is waiting.</p>}
              <ol>
                {waiting.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line py-3.5">
                    <span className="w-9 text-2xl font-semibold tabular-nums">{row.token}</span>
                    <div className="flex-[1_1_200px]">
                      <strong>{row.name}</strong>{row.phone && <> <Phone number={row.phone} /></>}
                      <p className="text-sm text-muted">{facts(row)}{row.estimate && `. Likely ${clockRange(row.estimate.start_low, row.estimate.start_high)}`}</p>
                    </div>
                    <span className="flex self-center max-sm:mr-auto max-sm:pl-14">{status(row)}</span>
                    {reception && !row.priority && <Button size="desk" look="quiet" className="!px-2" aria-label={`Change place for token ${row.token}`}
                      aria-expanded={open === `place${row.id}`} onClick={() => setOpen(`place${row.id}`)}>Change place</Button>}
                    {queue.can_set_priority && <Button size="desk" look="quiet" className="!px-2" aria-label={`Set priority for token ${row.token}`}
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
                    <span className="w-9 text-2xl font-semibold tabular-nums">{row.token}</span>
                    <strong className="flex-1">{row.name}</strong>
                    {works && <Button size="desk" look="secondary" disabled={busy} onClick={() => act('POST', `staff/entries/${row.id}/rejoin`)}>Back in the queue</Button>}
                  </div>
                ))}
              </Panel>
            )}
            <p className="text-sm text-muted">{queue.expected.length} booked and not here yet. {done.length} seen today.</p>
          </>
        }
        side={
          <>
            {doctorRole && <OrderQuestions />}
            <DelayPanel queue={queue} act={act} busy={busy} works={works} />
            <Panel title={<span className="flex items-center gap-2.5"><span className="text-danger"><Icon name="alert" /></span>Clinical priority</span>}>
              <p className="text-muted">{queue.can_set_priority
                ? 'You can move a patient ahead for a clinical reason. We record who decided. If two people are critical, the emergency team decides using its own protocol.'
                : 'Only a doctor with permission can move a patient ahead for a clinical reason. If someone looks unwell, call the clinical team.'}</p>
              <strong>CareQueue never suggests who is urgent.</strong>
            </Panel>
          </>
        }
      />
    </Page>
  )
}

function DelayPanel({ queue, act, busy, works }: { queue: StaffQueue; act: Act; busy: boolean; works: boolean }) {
  const d = queue.delay
  const link = `/staff/delay/${queue.doctor.id}`
  if (!d)
    return (
      <Panel title="Is the doctor running late?">
        <p>Tell patients early, so they can plan. {queue.affected} would get the message.</p>
        {works && <LinkButton size="desk" look="secondary" to={link}>Write a delay notice</LinkButton>}
      </Panel>
    )
  return (
    <Panel title={`About ${d.minutes} minutes late`} className="!bg-warn-soft">
      <p>Patients were told at {clockTime(d.announced_at)}. Expected back at about {clockTime(d.resumes_at)}.</p>
      {works && <>
        <LinkButton size="desk" look="secondary" to={link}>Change the delay</LinkButton>
        <Button size="desk" look="quiet" disabled={busy} onClick={() => act('DELETE', `staff/doctors/${queue.doctor.id}/delay`)}>The delay is over</Button>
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
    <Panel key={h.id} className="ring-2 ring-brand" title={<span className="flex items-center gap-2.5"><span className="text-brand"><Icon name="test" /></span>Reception asks</span>}>
      <p>Token {h.token}, {h.name}. Can the {h.label?.toLowerCase()} go before your consultation, at {h.new_time && clockTime(h.new_time)}? The lab has agreed.</p>
      <Problem code={error} />
      <div className="flex flex-col gap-3">
        <Button size="desk" disabled={busy} onClick={() => answer(h.id, true)}>Yes, test first</Button>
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
    go('/staff')
  })
  return (
    <Page title="Tell patients about a delay" sub={`${queue.doctor.name}, ${queue.doctor.department.name}, Room ${queue.doctor.room}`}
      actions={<LinkButton size="desk" look="secondary" to="/staff">Back to queues</LinkButton>}>
      <Columns
        wide={
          <Panel>
            <div className="flex flex-wrap gap-3">
              <label className="flex flex-[1_1_200px] flex-col gap-2 font-semibold">How late?
                <select className="field" value={minutes} onChange={(e) => redraft(() => setMinutes(Number(e.target.value)))}>
                  {[10, 20, 30, 40, 60, 90, 120].map((m) => <option key={m} value={m}>About {m} minutes</option>)}
                </select></label>
              <label className="flex flex-[1_1_200px] flex-col gap-2 font-semibold">Reason patients will see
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
                <div className="flex flex-col gap-3 rounded-card bg-brand-soft p-4">
                  <h3 className="font-semibold">Draft to compare</h3>
                  <p>{drafted.data.message_en}</p><p lang="ta">{drafted.data.message_ta}</p>
                  <div className="flex flex-wrap gap-3">
                    <Button size="desk" look="secondary" onClick={use}>Use this draft</Button>
                    <Button size="desk" look="quiet" onClick={ai.clear}>Discard</Button>
                  </div>
                  <AiSource reply={drafted} />
                </div>
              )}
            </div>
            <label className="flex flex-col gap-2 font-semibold">English
              <textarea rows={3} maxLength={300} className="field" value={words.en} onChange={(e) => edit({ en: e.target.value })} /></label>
            <label className="flex flex-col gap-2 font-semibold"><span lang="ta">தமிழ் (Tamil)</span>
              <textarea rows={4} maxLength={400} lang="ta" className="field" value={words.ta} onChange={(e) => edit({ ta: e.target.value })} /></label>
            <p className="text-sm text-muted">Leave out any patient’s name or illness.</p>
            <label className="flex min-h-12 items-center gap-3">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />I have read both messages and they are correct</label>
            <Problem code={error} />
            <div className="flex flex-wrap gap-3">
              <Button size="desk" disabled={!approved || busy || !words.en.trim() || !words.ta.trim()} onClick={send}>Approve and send to {queue.affected}</Button>
              <LinkButton size="desk" look="secondary" to="/staff">Cancel</LinkButton>
            </div>
          </Panel>
        }
        side={
          <>
            <Panel title="Who this reaches">
              <p className="flex items-center gap-4"><strong className="text-[2rem] leading-none font-bold">{queue.affected}</strong>still to be seen today get a new time range.</p>
              {noApp.length > 0 && <p className="flex gap-3 border-t border-line pt-4"><span className="text-warn"><Icon name="person" /></span>
                <span><strong>No app:</strong> token {noApp.map((r) => r.token).join(', ')}. Please tell them in person.</span></p>}
              {clashes.length > 0 && <p className="flex gap-3 border-t border-line pt-4"><span className="text-warn"><Icon name="clock" /></span>
                <span><strong>Time clash already:</strong> token {clashes.map((r) => r.token).join(', ')}.</span></p>}
            </Panel>
            <Note icon="bell" title="Nothing is sent on its own">Patients see this only after you approve it.</Note>
          </>
        }
      />
    </Page>
  )
}
