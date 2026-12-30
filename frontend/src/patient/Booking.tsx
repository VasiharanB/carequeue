import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAction, useLoad, useSession } from '../lib/session'
import { addDays, clockTime, dayName, today } from '../lib/time'
import type { Doctor, TimeBudget, Visit, VisitBrief } from '../lib/types'
import { Button, Card, Chip, ErrorNote, Icon, LinkButton, Note, type Tone } from '../ui'
import { useConfig } from '../lib/config'
import { Kolam } from '../ui/Kolam'
import { diamond } from '../ui/kolamLines'
import { HomeStage } from '../ui/Stage'
import { Screen, Welcome } from './PatientApp'
import { doctorAndRoom, labelled, named, when } from './words'

const row = 'flex min-h-[72px] items-center gap-3 rounded-2xl bg-white py-3.5 pr-4 pl-5 lg:transition-shadow lg:hover:shadow-[0_14px_34px_-14px_#14262b66]'

function VisitRow({ visit }: { visit: VisitBrief }) {
  const { t } = useTranslation()
  const live = visit.state && visit.status === 'checked_in' ? visit.state : visit.status
  const tone: Tone = live === 'called' ? 'brand' : live === 'missed' ? 'warn' : live === 'booked' || live === 'waiting' ? 'good' : 'info'
  return (
    <Link to={`/visit/${visit.id}`} className={row}>
      <div className="flex flex-1 flex-col gap-1">
        <strong className="text-lg">{when(visit.date, visit.slot)}</strong>
        <span className="text-sm text-muted">{doctorAndRoom(visit.doctor)}. {t('token', { token: visit.token })}</span>
        <Chip tone={tone}>{t(`status.${live}` as 'status.booked')}</Chip>
      </div>
      <Icon name="next" />
    </Link>
  )
}

const drawings: [RegExp, ReactNode][] = [
  [/bone|joint/i, <path key="b" d="M8 10l6 6a2.6 2.6 0 104 2 2.6 2.6 0 10-2-4l-6-6a2.6 2.6 0 10-4-2 2.6 2.6 0 102 4z" />],
  [/eye/i, <g key="e"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></g>],
  [/./, <g key="s"><path d="M6 4v5a4 4 0 008 0V4M10 13v2a4.5 4.5 0 009 0v-2" /><circle cx="19" cy="11" r="2" /></g>],
]
const deptTone = (index: number) => ['bg-brand-soft text-brand', 'bg-neutral-soft text-peacock', 'bg-warn-soft text-warn'][index % 3]

/** The picture on a department card, on wide screens. */
const DepartmentArt = ({ name, index }: { name: string; index: number }) => (
  <div aria-hidden="true" className={`relative hidden h-40 place-items-center overflow-hidden rounded-2xl lg:grid ${deptTone(index)}`}>
    <Kolam points={diamond(3)} gap={52} width={3} dotSize={4} line="currentColor" dot="currentColor" className="absolute -right-12 -bottom-28 opacity-35" />
    <svg width="76" height="76" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {drawings.find(([pattern]) => pattern.test(name))?.[1]}
    </svg>
  </div>
)

function DepartmentIcon({ name, index }: { name: string; index: number }) {
  const tone = deptTone(index)
  return (
    <span aria-hidden="true" className={`flex size-[52px] flex-none items-center justify-center rounded-full ${tone}`}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {drawings.find(([pattern]) => pattern.test(name))?.[1]}
      </svg>
    </span>
  )
}

export function Home() {
  const { t } = useTranslation()
  const { user } = useSession()
  const doctors = useLoad<Doctor[]>('doctors')
  const visits = useLoad<VisitBrief[]>('my/visits')
  const active = visits.data?.filter((v) => v.status === 'booked' || v.status === 'checked_in') ?? []
  const past = visits.data?.filter((v) => !active.includes(v)) ?? []
  const departments = [...new Map(doctors.data?.map((d) => [d.department.id, d.department])).values()]
  return (
    <Screen title="CareQueue" field="peacock" hero={<Welcome text={user && named(user.hospital)} />}
      art={user && <HomeStage sign={named(user.hospital)} />}>
      {active.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2>{t('home.yourVisits')}</h2>
          <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-6">{active.map((v) => <VisitRow key={v.id} visit={v} />)}</div>
        </section>
      )}
      <h2>{t('home.title')}</h2>
      <ErrorNote code={doctors.error ?? visits.error} />
      <div className="contents lg:grid lg:grid-cols-3 lg:items-start lg:gap-6">
      {departments.map((dept, i) => (
        <section key={dept.id} className="flex flex-col gap-3 lg:rounded-3xl lg:bg-white lg:p-4 lg:shadow-[0_1px_2px_#14262b14,0_14px_34px_-14px_#14262b40]">
          <DepartmentArt name={dept.name} index={i} />
          <h3 className="font-bold text-muted lg:px-2 lg:text-xl lg:text-ink">{named(dept)}</h3>
          {doctors.data?.filter((d) => d.department.id === dept.id).map((d) => (
            <Link key={d.id} to={`/book/${d.id}`} className={`${row} lg:bg-page lg:hover:bg-neutral-soft lg:hover:shadow-none`}>
              <span className="contents lg:hidden"><DepartmentIcon name={dept.name} index={i} /></span>
              <div className="flex-1">
                <strong className="text-lg">{named(d)}</strong>
                <p className="text-sm text-muted">{t('room', { room: d.room })}{!d.is_available && `. ${t('home.away')}`}</p>
              </div>
              <Icon name="next" />
            </Link>
          ))}
        </section>
      ))}
      </div>
      <Note icon="person" title={t('home.helpTitle')}>{t('home.help')}</Note>
      {past.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2>{t('home.past')}</h2>
          {past.slice(0, 5).map((v) => <VisitRow key={v.id} visit={v} />)}
        </section>
      )}
      <div className="border-t border-line pt-2 text-center lg:hidden">
        <LinkButton to="/settings" look="quiet">{t('home.settings')}</LinkButton>
      </div>
    </Screen>
  )
}

function DaySlots({ doctorId, date, chosen, onChoose }: {
  doctorId: string; date: string; chosen: string; onChoose: (value: string) => void
}) {
  const { t } = useTranslation()
  const { data } = useLoad<{ slot: string; free: boolean }[]>(`doctors/${doctorId}/slots?date=${date}`)
  if (!data) return null
  return (
    <section className="flex flex-col gap-3">
      <h2>{dayName(date)}</h2>
      {!data.some((s) => s.free) && <p className="text-muted">{t('time.none')}</p>}
      <div className="grid grid-cols-3 gap-3 lg:grid-cols-5">
        {data.filter((s, i) => s.free || i < 6).map(({ slot, free }) => {
          const on = chosen === `${date} ${slot}`
          return (
            <button key={slot} type="button" disabled={!free} aria-pressed={free ? on : undefined}
              onClick={() => onChoose(`${date} ${slot}`)}
              className={`min-h-[52px] rounded-xl border-[1.5px] px-1 font-bold ${
                on ? 'border-brand bg-brand text-white' : free ? 'border-control bg-white' : 'border-dashed border-control text-sm font-medium text-muted'}`}>
              {free ? clockTime(slot) : t('time.full', { time: clockTime(slot) })}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function ChooseTime() {
  const { t } = useTranslation()
  const { doctorId = '' } = useParams()
  const go = useNavigate()
  const config = useConfig()
  const doctor = useLoad<Doctor[]>('doctors').data?.find((d) => String(d.id) === doctorId)
  const [days, setDays] = useState(2)
  const [chosen, setChosen] = useState('')
  if (!doctor || !config) return <Screen title={t('time.title')} back="/">{null}</Screen>
  const [date, slot] = chosen.split(' ')
  return (
    <Screen title={named(doctor)} back="/" footer={chosen && (
      <>
        <p><strong>{when(date, slot)}</strong></p>
        <Button onClick={() => go(`plan?date=${date}&slot=${slot}`)}>{t('time.continue')}</Button>
      </>
    )}>
      <div className="flex flex-col gap-1">
        <h1>{t('time.title')}</h1>
        <p className="text-muted">{named(doctor.department)}, {t('room', { room: doctor.room })}</p>
      </div>
      {Array.from({ length: days }, (_, i) => (
        <DaySlots key={i} doctorId={doctorId} date={addDays(today(config.now), i)} chosen={chosen} onChoose={setChosen} />
      ))}
      {days < 7 && <Button look="secondary" onClick={() => setDays(7)}>{t('time.later')}</Button>}
      <p className="text-muted">{t('time.note')}</p>
    </Screen>
  )
}

const kinds = ['leave_by', 'transport_at', 'caregiver_until'] as const
const none: TimeBudget = { leave_by: null, transport_at: null, caregiver_until: null }

/** Time details. Comes before booking a new visit, and can be changed later. */
export function Plan() {
  const { t } = useTranslation()
  const { api } = useSession()
  const { doctorId, id } = useParams()
  const [query] = useSearchParams()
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
      const made = await api<Visit>('POST', 'my/visits', {
        doctor: Number(doctorId), date: query.get('date'), slot: query.get('slot'),
      })
      target = String(made.id)
    }
    // An unfinished "another appointment" is kept, not silently dropped.
    const all = label.trim() && time ? [...mine, { label: label.trim(), time, minutes: 20 }] : mine
    if (!skip) await api('PUT', `my/visits/${target}/time-budget`, { ...budget, commitments: all })
    go(`/visit/${target}`, { replace: true })
  })

  return (
    <Screen title={t('plan.bar')} back={id ? `/visit/${id}` : `/book/${doctorId}`} footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={() => save(false)}>{id ? t('plan.save') : t('plan.saveBook')}</Button>
        {!id && <Button look="quiet" disabled={busy} onClick={() => save(true)}>{t('plan.skipBook')}</Button>}
      </>
    }>
      <div className="flex flex-col gap-1">
        <h1>{t('plan.title')}</h1>
        <p className="text-muted">{t('plan.intro')}</p>
      </div>
      <Card className="!gap-5">
        {kinds.map((kind) => (
          <label key={kind} className="flex flex-col gap-2 font-bold">{t(`plan.${kind}`)}
            <input type="time" className="field" value={budget[kind] ?? ''}
              onChange={(e) => setBudget({ ...budget, [kind]: e.target.value || null })} />
          </label>
        ))}
      </Card>
      <Card>
        <div>
          <h2>{t('plan.other')}</h2>
          <p className="text-sm text-muted">{t('plan.otherHint')}</p>
        </div>
        {visit.data?.commitments.filter((c) => !c.added_by_patient).map((c) => (
          <p key={c.id}><strong>{labelled(c)}, {clockTime(c.time)}</strong><br />
            <span className="text-sm text-muted">{t('plan.fromClinic')}</span></p>
        ))}
        {mine.map((c, i) => (
          <div key={c.label + c.time} className="flex items-center justify-between gap-3">
            <strong>{c.label}, {clockTime(c.time)}</strong>
            <Button look="quiet" size="desk" className="!px-0" onClick={() => setMine(mine.filter((_, n) => n !== i))}>
              {t('plan.remove', { name: c.label })}
            </Button>
          </div>
        ))}
        <label className="flex flex-col gap-2 font-bold">{t('plan.otherName')}
          <input className="field" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label className="flex flex-col gap-2 font-bold">{t('plan.otherTime')}
          <input type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <Button look="secondary" disabled={!label.trim() || !time || mine.length >= 5} onClick={() => {
          setMine([...mine, { label: label.trim(), time, minutes: 20 }])
          setLabel('')
          setTime('')
        }}>{t('plan.add')}</Button>
      </Card>
      <p className="text-sm text-muted">{t('plan.privacy')}</p>
    </Screen>
  )
}
