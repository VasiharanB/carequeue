import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAction, useLoad, useSession } from '../lib/session'
import { addDays, clockTime, dayName, today } from '../lib/time'
import type { Doctor, TimeBudget, Visit, VisitBrief } from '../lib/types'
import { Button, Card, Chip, ErrorNote, Icon, LinkButton, Note, Tile, type IconName, type Tone } from '../ui'
import { useConfig } from '../lib/config'
import { useWide } from '../lib/wide'
import { Heading, Screen, Welcome } from './PatientApp'
import { doctorAndRoom, labelled, named, when } from './words'

const row = 'flex min-h-[72px] items-center gap-4 rounded-card bg-white p-4 shadow-card lg:p-6 lg:hover:bg-brand-soft'

function VisitRow({ visit }: { visit: VisitBrief }) {
  const { t } = useTranslation()
  const live = visit.state && visit.status === 'checked_in' ? visit.state : visit.status
  const tone: Tone = live === 'called' ? 'brand' : live === 'missed' ? 'warn' : live === 'booked' || live === 'waiting' ? 'good' : 'info'
  return (
    <Link to={`/visit/${visit.id}`} className={row}>
      <div className="flex flex-1 flex-col gap-1">
        <strong>{when(visit.date, visit.slot)}</strong>
        <span className="text-sm text-muted">{doctorAndRoom(visit.doctor)}. {t('token', { token: visit.token })}</span>
        <Chip tone={tone}>{t(`status.${live}` as 'status.booked')}</Chip>
      </div>
      <Icon name="next" />
    </Link>
  )
}

const departmentIcon = (name: string): IconName => (/bone|joint/i.test(name) ? 'bones' : /eye/i.test(name) ? 'eye' : 'doctor')

function DoctorCard({ doctor: d }: { doctor: Doctor & { waiting: number } }) {
  const { t } = useTranslation()
  const wide = useWide()
  const waiting = t('home.waiting', { count: d.waiting })
  const about = (
    <span className="flex min-w-0 flex-1 items-center gap-3.5">
      <span className="max-[340px]:hidden"><Tile icon={departmentIcon(d.department.name)} /></span>
      <span className="flex min-w-0 flex-col">
        <strong className="lg:text-lg">{named(d.department)}</strong>
        <span className="text-sm text-muted">{doctorAndRoom(d)}</span>
        {!wide && <span className="text-sm text-muted">{d.is_available ? waiting : t('home.away')}</span>}
      </span>
    </span>
  )
  if (!wide) return <Link to={`/book/${d.id}`} className={row}>{about}<Icon name="next" /></Link>
  return (
    <section className="flex flex-col gap-4 rounded-card bg-white p-6 shadow-card">
      {about}
      <Chip tone={!d.is_available ? 'warn' : d.waiting ? 'info' : 'good'}>{d.is_available ? waiting : t('home.away')}</Chip>
      <Link to={`/book/${d.id}`} aria-label={`${t('time.title')}, ${named(d)}`}
        className="mt-auto flex min-h-[46px] items-center justify-center rounded-control border-[1.5px] border-control px-3 text-center font-semibold hover:bg-neutral-soft">{t('time.title')}</Link>
    </section>
  )
}

export function Home() {
  const { t } = useTranslation()
  const wide = useWide()
  const doctors = useLoad<(Doctor & { waiting: number })[]>('doctors')
  const visits = useLoad<VisitBrief[]>('my/visits')
  const active = visits.data?.filter((v) => v.status === 'booked' || v.status === 'checked_in') ?? []
  const past = visits.data?.filter((v) => !active.includes(v)) ?? []
  const canCheckIn = active.some((v) => v.status === 'booked')
  return (
    <Screen title="CareQueue" hero={
      <Welcome>{wide && (
        <div className="flex flex-wrap gap-3 pt-2">
          <Button onClick={() => document.getElementById('doctors')?.scrollIntoView()}>{t('home.book')}</Button>
          {canCheckIn && <LinkButton look="secondary" to="/checkin">{t('checkin.submit')}</LinkButton>}
        </div>
      )}</Welcome>
    }>
      {active.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="section">{t('home.yourVisits')}</h2>
          <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-5">{active.map((v) => <VisitRow key={v.id} visit={v} />)}</div>
        </section>
      )}
      <section id="doctors" className="flex scroll-mt-6 flex-col gap-4">
        <h2 className="section">{t('home.title')}</h2>
        <ErrorNote code={doctors.error ?? visits.error} />
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-5 xl:grid-cols-4">{doctors.data?.map((d) => <DoctorCard key={d.id} doctor={d} />)}</div>
      </section>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-5">
        <Note icon="bell" title={t('home.helpTitle')}>{t('home.help')}</Note>
        <Note tone="danger" icon="alert" title={t('home.emergency')}>{t('home.emergencyText')}</Note>
      </div>
      {past.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2>{t('home.past')}</h2>
          {past.slice(0, 5).map((v) => <VisitRow key={v.id} visit={v} />)}
        </section>
      )}
      <LinkButton to="/settings" look="secondary" className="lg:hidden">{t('home.settings')}</LinkButton>
    </Screen>
  )
}

/** The next days to offer. The clinic is closed on Sunday, the same rule as the server's `all_slots`. */
const openDays = (from: string, count: number) =>
  Array.from({ length: count + Math.ceil(count / 6) }, (_, i) => addDays(from, i))
    .filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0).slice(0, count)

const choice = (on: boolean) => on ? 'border-brand bg-brand text-white' : 'border-control bg-white hover:bg-neutral-soft'

/** Days across the top, then the free times of the chosen day. */
function TimePicker({ doctorId, from, chosen, onChoose }: {
  doctorId: string; from: string; chosen: string; onChoose: (value: string) => void
}) {
  const { t } = useTranslation()
  const few = useWide() ? 4 : 3
  const [all, setAll] = useState(false)
  const [date, setDate] = useState(openDays(from, 1)[0])
  const { data } = useLoad<{ slot: string; free: boolean }[]>(`doctors/${doctorId}/slots?date=${date}`)
  const slots = data?.filter((s, i) => s.free || i < 6) ?? []
  const parts = [
    [t('time.morning'), slots.filter((s) => s.slot < '12:00')], [t('time.afternoon'), slots.filter((s) => s.slot >= '12:00')],
  ] as const
  return (
    <>
      <div role="group" aria-label={t('time.day')} className="grid grid-cols-[repeat(auto-fill,minmax(5.6rem,1fr))] gap-2 lg:grid-cols-4">
        {openDays(from, all ? 7 : few).map((d) => (
          <button key={d} type="button" aria-pressed={d === date} onClick={() => setDate(d)}
            className={`min-h-[52px] rounded-control border-[1.5px] px-1.5 py-1 leading-tight font-semibold ${choice(d === date)}`}>
            {d === from && <>{t('options.today')}<br /></>}<span className={d === from ? 'text-sm font-normal' : ''}>{dayName(d, false)}</span>
          </button>
        ))}
      </div>
      {data && !data.some((s) => s.free) && <p className="text-muted">{t('time.none')}</p>}
      {parts.map(([name, list]) => list.length > 0 && (
        <section key={name} className="flex flex-col gap-2.5">
          <h3 className="font-semibold">{name}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5.6rem,1fr))] gap-2 lg:grid-cols-5 xl:grid-cols-6">
            {list.map(({ slot, free }) => {
              const on = chosen === `${date} ${slot}`
              return (
                <button key={slot} type="button" disabled={!free} aria-pressed={free ? on : undefined}
                  onClick={() => onChoose(`${date} ${slot}`)}
                  className={`min-h-[48px] rounded-control border-[1.5px] px-1 ${free ? `font-semibold ${choice(on)}` : 'border-transparent bg-neutral-soft text-sm text-muted'}`}>
                  {free ? clockTime(slot) : t('time.full', { time: clockTime(slot) })}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      {!all && <Button look="quiet" size="desk" className="self-start !px-0" onClick={() => setAll(true)}>{t('time.later')}</Button>}
    </>
  )
}

/** On a phone, time details are the next step. A website has room for both, beside a summary. */
export function ChooseTime() {
  const { t } = useTranslation()
  const { doctorId = '' } = useParams()
  const go = useNavigate()
  const wide = useWide()
  const config = useConfig()
  const doctor = useLoad<Doctor[]>('doctors').data?.find((d) => String(d.id) === doctorId)
  const [chosen, setChosen] = useState('')
  const [date, slot] = chosen.split(' ')
  const plan = usePlan({ doctorId, date, slot })
  if (!doctor || !config) return <Screen title={t('time.title')} back="/">{null}</Screen>
  const about = `${named(doctor.department)}, ${t('room', { room: doctor.room })}`
  const picker = <TimePicker doctorId={doctorId} from={today(config.now)} chosen={chosen} onChoose={setChosen} />
  if (!wide)
    return (
      <Screen title={named(doctor)} back="/" footer={chosen && (
        <>
          <p><strong>{when(date, slot)}</strong></p>
          <Button onClick={() => go(`plan?date=${date}&slot=${slot}`)}>{t('time.continue')}</Button>
        </>
      )}>
        <Heading title={t('time.title')}>{about}</Heading>
        <Card>{picker}</Card>
        <p className="text-sm text-muted">{t('time.note')}</p>
      </Screen>
    )
  return (
    <Screen title={named(doctor)} back="/" hero={<Heading title={t('plan.heading', { doctor: named(doctor) })}>{about}</Heading>} aside={
      <>
        <Card>
          <h2>{t('time.yours')}</h2>
          {chosen ? <p role="status"><strong className="text-2xl">{when(date, slot)}</strong><br /><span className="text-muted">{doctorAndRoom(doctor)}</span></p>
            : <p className="text-muted">{t('time.pick')}</p>}
          {plan.summary}
          <ErrorNote code={plan.error} />
          <Button disabled={!chosen || plan.busy} onClick={() => plan.save(false)}>{t('plan.saveBook')}</Button>
        </Card>
        <p className="text-sm text-muted">{t('time.note')} {t('plan.privacy')}</p>
      </>
    }>
      <Card className="!gap-5"><h2>{t('time.title')}</h2>{picker}</Card>
      <div><h2 className="pb-1">{t('plan.title')}</h2><p className="text-muted">{t('plan.intro')}</p></div>
      {plan.fields}
    </Screen>
  )
}

const kinds = ['leave_by', 'transport_at', 'caregiver_until'] as const
const none: TimeBudget = { leave_by: null, transport_at: null, caregiver_until: null }

/** The time details form: for a new booking, or for a visit that exists. */
function usePlan({ id, doctorId, date, slot }: { id?: string; doctorId?: string; date?: string | null; slot?: string | null }) {
  const { t } = useTranslation()
  const { api } = useSession()
  const go = useNavigate()
  const visit = useLoad<Visit>(id ? `my/visits/${id}` : null)
  const { busy, error, run } = useAction()
  const [budget, setBudget] = useState<TimeBudget>(none)
  const [mine, setMine] = useState<{ label: string; time: string; minutes: number }[]>([])
  const [label, setLabel] = useState('')
  const [time, setTime] = useState('')
  const loaded = visit.data?.id
  useEffect(() => {
    // Fill the form once. A live update must not wipe what is being typed.
    if (!visit.data) return
    setBudget(visit.data.time_budget)
    setMine(visit.data.commitments.filter((c) => c.added_by_patient)
      .map((c) => ({ label: c.label, time: c.time, minutes: c.minutes })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  const save = (skip: boolean) => run(async () => {
    let target = id
    if (!target) {
      const made = await api<Visit>('POST', 'my/visits', { doctor: Number(doctorId), date, slot })
      target = String(made.id)
    }
    // An unfinished "another appointment" is kept, not silently dropped.
    const all = label.trim() && time ? [...mine, { label: label.trim(), time, minutes: 20 }] : mine
    if (!skip) await api('PUT', `my/visits/${target}/time-budget`, { ...budget, commitments: all })
    go(`/visit/${target}`, { replace: true })
  })

  const summary = (
    <ul className="flex flex-col gap-2 text-sm empty:hidden">
      {mine.map((c) => <li key={c.label + c.time} className="flex gap-2"><Icon name="calendar" size={20} />{c.label}, {clockTime(c.time)}</li>)}
      {kinds.map((kind) => budget[kind] && (
        <li key={kind} className="flex gap-2"><Icon name="clock" size={20} />{t(`day.${kind}`, { time: clockTime(budget[kind]!) })}</li>
      ))}
    </ul>
  )
  const fields = (
    <>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-3">
        {kinds.map((kind) => (
          <label key={kind} className={`flex flex-col justify-between gap-2 rounded-card bg-white p-4 font-semibold shadow-card ${budget[kind] ? 'ring-2 ring-brand' : ''}`}>{t(`plan.${kind}`)}
            <input type="time" className="field" value={budget[kind] ?? ''}
              onChange={(e) => setBudget({ ...budget, [kind]: e.target.value || null })} />
          </label>
        ))}
      </div>
      <Card>
        <div>
          <h2>{t('plan.other')}</h2>
          <p className="text-sm text-muted">{t('plan.otherHint')}</p>
        </div>
        {visit.data?.commitments.filter((c) => !c.added_by_patient).map((c) => (
          <p key={c.id} className="flex gap-3"><span className="text-brand"><Icon name="test" /></span>
            <span><strong>{labelled(c)}, {clockTime(c.time)}</strong><br /><span className="text-sm text-muted">{t('plan.fromClinic')}</span></span></p>
        ))}
        {mine.map((c, i) => (
          <div key={c.label + c.time} className="flex flex-wrap items-center justify-between gap-3">
            <strong>{c.label}, {clockTime(c.time)}</strong>
            <Button look="quiet" size="desk" className="!px-0" onClick={() => setMine(mine.filter((_, n) => n !== i))}>
              {t('plan.remove', { name: c.label })}
            </Button>
          </div>
        ))}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="flex flex-1 flex-col gap-2 font-semibold">{t('plan.otherName')}
            <input className="field" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <label className="flex flex-col gap-2 font-semibold">{t('plan.otherTime')}
            <input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <Button look="secondary" size="desk" className="lg:min-h-[52px]" disabled={!label.trim() || !time || mine.length >= 5} onClick={() => {
            setMine([...mine, { label: label.trim(), time, minutes: 20 }])
            setLabel('')
            setTime('')
          }}>{t('plan.add')}</Button>
        </div>
      </Card>
    </>
  )
  return { fields, summary, save, busy, error }
}

/** Time details on a page of their own: the second step on a phone, and any later change. */
export function Plan() {
  const { t } = useTranslation()
  const { doctorId, id } = useParams()
  const [query] = useSearchParams()
  const { fields, save, busy, error } = usePlan({ id, doctorId, date: query.get('date'), slot: query.get('slot') })
  return (
    <Screen title={t('plan.bar')} back={id ? `/visit/${id}` : `/book/${doctorId}`} footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={() => save(false)}>{id ? t('plan.save') : t('plan.saveBook')}</Button>
        {!id && <Button look="quiet" disabled={busy} onClick={() => save(true)}>{t('plan.skipBook')}</Button>}
      </>
    }>
      <Heading title={t('plan.title')}>{t('plan.intro')}</Heading>
      {fields}
      <p className="text-sm text-muted">{t('plan.privacy')}</p>
    </Screen>
  )
}
