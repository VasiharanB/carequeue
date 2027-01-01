import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockRange, clockTime, dayName, dayNames, today } from '../lib/time'
import type { DoctorInfo, TimeBudget, Visit } from '../lib/types'
import { Button, Card, ErrorNote, Icon } from '../ui'
import { Portrait } from '../ui/Portrait'
import { choice, DoctorStatus, openDays, useClinicTime, useLanguages } from './Doctors'
import { SignInForm } from './SignIn'
import { Band, Crumbs, Screen, wrap } from './Site'
import { doctorAndRoom, labelled, named, when } from './words'

/** Days across the top, then the free times of the chosen day. */
function TimePicker({ doctorId, from, chosen, onChoose }: {
  doctorId: string; from: string; chosen: string; onChoose: (value: string) => void
}) {
  const { t } = useTranslation()
  const asked = chosen.split(' ')[0]
  const [all, setAll] = useState(!openDays(from, 4).includes(asked))
  const [date, setDate] = useState(asked)
  const { data } = useLoad<{ slot: string; free: boolean }[]>(`doctors/${doctorId}/slots?date=${date}`)
  const slots = data?.filter((s, i) => s.free || i < 6) ?? []
  const parts = [
    [t('time.morning'), slots.filter((s) => s.slot < '12:00')], [t('time.afternoon'), slots.filter((s) => s.slot >= '12:00')],
  ] as const
  return (
    <>
      <div role="group" aria-label={t('time.day')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {openDays(from, all ? 7 : 4).map((d) => (
          <button key={d} type="button" aria-pressed={d === date} onClick={() => setDate(d)}
            className={choice(d === date).replace('px-4', 'px-1.5')}>{d === from ? t('options.today') : dayName(d, false)}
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
                  className={`min-h-[48px] rounded-control border-[1.5px] px-1 ${free ? `${choice(on).replace('px-4', 'px-1')}` : 'border-transparent bg-neutral-soft text-sm text-muted max-[374px]:text-xs'}`}>
                  {free ? clockTime(slot) : t('time.full', { time: clockTime(slot).split('\u00a0')[0] })}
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

/** Who the doctor is: the top of the booking page */
function Profile({ doctor: d }: { doctor: DoctorInfo }) {
  const { t } = useTranslation()
  const languages = useLanguages()
  const facts = [[t('doctors.speaksLabel'), languages(d)], [t('doctors.sees'), `${dayNames(d.weekdays)}, ${d.sessions.map(([a, b]) => clockRange(a, b)).join(t('doctors.and'))}`], [t('doctors.length'), t('doctors.minutes', { count: d.consult_minutes })]]
  return (
    <div className="on-dark overflow-hidden bg-brand-dark text-white">
      <div className={`grid items-end lg:grid-cols-[330px_minmax(0,1fr)] lg:gap-12 lg:pt-7 ${wrap}`}>
        <div className="relative h-[230px] max-lg:order-2 max-lg:mt-4 lg:h-[330px]">
          <span aria-hidden="true" className="absolute top-12 size-[250px] rounded-full bg-disc lg:size-[330px]" /><Portrait who={d.portrait} className="absolute top-0 w-[250px] lg:w-[330px]" />
        </div>
        <div className="self-center pt-4 lg:pt-0 lg:pb-11">
          <Crumbs dark path={[[t('nav.home'), '/'], [t('nav.doctors'), '/doctors'], [named(d)]]} />
          <h1 className="pt-2 lg:!text-[3.125rem]">{named(d)}</h1>
          <p className="pt-2 text-[#d4e7e9] lg:text-xl">{named(d.department)}, {t('room', { room: d.room })}</p>
          <dl className="flex flex-wrap gap-x-10 gap-y-3 pt-6">
            {facts.map(([name, value]) => <div key={name}><dt className="text-sm text-[#a9c8cd]">{name}</dt><dd className="font-semibold">{value}</dd></div>)}
          </dl>
        </div>
      </div>
    </div>
  )
}

/** One doctor, their times and the question about your day, beside a summary. Booking needs an account; looking does not. */
export function Book() {
  const { t } = useTranslation()
  const { doctorId = '' } = useParams()
  const [query] = useSearchParams()
  const { user } = useSession()
  const now = useClinicTime()
  const doctors = useLoad<DoctorInfo[]>('doctors')
  const doctor = doctors.data?.find((d) => String(d.id) === doctorId)
  // A link can carry a day and a time. Anything else in the address is ignored.
  const [picked, setPicked] = useState(() => {
    const [date, slot] = [query.get('date') ?? '', query.get('slot') ?? '']
    return /^\d{4}-\d\d-\d\d$/.test(date) ? `${date} ${/^\d\d:\d\d$/.test(slot) ? slot : ''}` : ' '
  })
  const date = picked.split(' ')[0]
  const plan = usePlan({ doctorId, date, slot: picked.split(' ')[1] })
  if (!doctor || !now)
    return <Screen title={t('time.title')}><ErrorNote code={doctors.error ?? (doctors.data && !doctor ? 'not_found' : null)} /></Screen>
  const from = today(now)
  const days = openDays(from, 7)
  const day = days.includes(date) ? date : days[0]
  const slot = days.includes(date) ? picked.split(' ')[1] : ''
  return (
    <Screen title={named(doctor)} band={<Profile doctor={doctor} />} aside={
      <>
        <Card className="!shadow-lift">
          <h2>{t('time.yours')}</h2>
          <div role="status">
            {slot ? <><p className="text-[1.75rem] leading-[1.2] font-bold">{date === from ? `${t('options.today')}, ${clockTime(slot)}` : when(date, slot)}</p><p className="pt-1 text-muted">{doctorAndRoom(doctor)}</p></>
              : <p className="text-muted">{t('time.pick')}</p>}
          </div>
          {plan.summary}
          <ErrorNote code={plan.error} />
          {user ? <Button disabled={!slot || plan.busy} onClick={plan.save}>{t('plan.saveBook')}</Button>
            : slot && <div className="flex flex-col gap-3 border-t border-line pt-4"><p>{t('signIn.toBook')}</p><SignInForm /></div>}
        </Card>
        <p className="text-sm text-muted">{t('time.note')} {t('plan.privacy')}</p>
      </>
    }>
      <Card className="!gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="lg:!text-[1.5625rem]">{t('time.title')}</h2><DoctorStatus doctor={doctor} /></div>
        <TimePicker doctorId={doctorId} from={from} chosen={`${day} ${slot}`} onChoose={setPicked} />
      </Card>
      <Card className="!gap-5">
        <div><h2 className="pb-1.5 lg:!text-[1.5625rem]">{t('plan.title')}</h2><p className="text-muted">{t('plan.intro')}</p></div>
        {plan.fields}
      </Card>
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

  const save = () => run(async () => {
    let target = id
    if (!target) {
      const made = await api<Visit>('POST', 'my/visits', { doctor: Number(doctorId), date, slot })
      target = String(made.id)
    }
    // An unfinished "another appointment" is kept, not silently dropped.
    const all = label.trim() && time ? [...mine, { label: label.trim(), time, minutes: 20 }] : mine
    await api('PUT', `my/visits/${target}/time-budget`, { ...budget, commitments: all })
    go(`/visit/${target}`, { replace: true })
  })

  const summary = (
    <ul className="flex flex-col gap-3 border-y border-line py-4 empty:hidden [&_svg]:text-brand [&>li]:font-semibold">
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
          <label key={kind} className={`flex flex-col justify-between gap-2 rounded-control border-[1.5px] p-4 font-semibold ${budget[kind] ? 'border-brand bg-brand-soft' : 'border-control'}`}>{t(`plan.${kind}`)}
            <input type="time" className="field" value={budget[kind] ?? ''}
              onChange={(e) => setBudget({ ...budget, [kind]: e.target.value || null })} />
          </label>
        ))}
      </div>
      <div className="flex flex-col gap-4 border-t border-line pt-5">
        <div>
          <h3 className="font-semibold">{t('plan.other')}</h3>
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
          <Button look="secondary" size="desk" className="lg:min-h-[54px]" disabled={!label.trim() || !time || mine.length >= 5} onClick={() => {
            setMine([...mine, { label: label.trim(), time, minutes: 20 }])
            setLabel('')
            setTime('')
          }}>{t('plan.add')}</Button>
        </div>
      </div>
    </>
  )
  return { fields, summary, save, busy, error }
}

/** Time details for a visit that is already booked */
export function Plan() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { fields, save, busy, error } = usePlan({ id })
  return (
    <Screen title={t('plan.bar')} narrow band={<Band narrow title={t('plan.title')} crumbs={[[t('turn.bar'), `/visit/${id}`], [t('plan.bar')]]}><p>{t('plan.intro')}</p></Band>} footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={save}>{t('plan.save')}</Button>
      </>
    }>
      <Card className="!gap-5">{fields}</Card>
      <p className="text-sm text-muted">{t('plan.privacy')}</p>
    </Screen>
  )
}
