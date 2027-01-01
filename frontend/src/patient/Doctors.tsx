import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import type { Config } from '../lib/config'
import { useLoad } from '../lib/session'
import { addDays, clockTime, dayName, today } from '../lib/time'
import type { Doctor, DoctorInfo } from '../lib/types'
import { Chip, ErrorNote, MoreLink } from '../ui'
import { Portrait } from '../ui/Portrait'
import { Band, Screen } from './Site'
import { named } from './words'

/** The next days to offer. The clinic is closed on Sunday, the same rule as the server's `all_slots`. */
export const openDays = (from: string, count: number) =>
  Array.from({ length: count + Math.ceil(count / 6) }, (_, i) => addDays(from, i))
    .filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0).slice(0, count)

/** A day or a department that can be picked */
export const choice = (on: boolean) => `min-h-[46px] rounded-control border-[1.5px] px-4 font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-control bg-white hover:bg-neutral-soft'}`

/** The departments that have doctors, each once */
export const departmentsOf = (doctors: Doctor[]) => [...new Map(doctors.map((d) => [d.department.id, d.department])).values()]

/** The clinic's own clock, which a demo can move */
export const useClinicTime = () => useLoad<Config>('config').data?.now

/** On time, late or away. Amber is only for the delay. */
export function DoctorStatus({ doctor: d }: { doctor: DoctorInfo }) {
  const { t } = useTranslation()
  if (!d.is_available || d.today === 'off') return <Chip>{t('home.away')}</Chip>
  if (d.today === 'done') return <Chip>{t('doctors.done')}</Chip>
  if (d.today === 'later' && !d.delay_minutes) return <Chip>{t('doctors.begins', { time: clockTime(d.sessions[0][0]) })}</Chip>
  return d.delay_minutes ? <Chip tone="warn">{t('doctors.late', { minutes: d.delay_minutes })}</Chip> : <Chip tone="good">{t('doctors.onTime')}</Chip>
}

/** Whether a number of people waiting means anything today */
export const seesToday = (d: DoctorInfo) => d.is_available && (d.today === 'in' || d.today === 'later' || d.waiting > 0)

export const useNextFree = () => {
  const { t } = useTranslation()
  return (d: DoctorInfo, day?: string) => !d.next_free ? t('doctors.noneFree')
    : `${d.next_free.date === day ? t('options.today') : dayName(d.next_free.date, false)}, ${clockTime(d.next_free.slot)}`
}

export const useLanguages = () => {
  const { t } = useTranslation()
  return (d: DoctorInfo) => d.speaks.map((code) => t(`language.${code}` as 'language.ta')).join(', ')
}

function DoctorRow({ doctor: d, date, day }: { doctor: DoctorInfo; date: string; day: string }) {
  const { t } = useTranslation()
  const nextFree = useNextFree()
  const languages = useLanguages()
  const book = `/book/${d.id}`
  return (
    <article aria-label={named(d)} className="grid grid-cols-[110px_minmax(0,1fr)] overflow-hidden rounded-card bg-white shadow-card lg:grid-cols-[190px_minmax(0,1.15fr)_minmax(0,1.4fr)]">
      <div className="relative min-h-[170px] overflow-hidden bg-brand-tint lg:min-h-[226px]"><Portrait who={d.portrait} className="absolute bottom-[min(0px,calc(100%-196px))] -left-5 w-[150px] max-w-none lg:bottom-[min(0px,calc(100%-283px))] lg:-left-[15px] lg:w-[220px]" /></div>
      <div className="flex flex-col items-start gap-1 p-4.5 lg:p-7">
        <h2 className="lg:!text-2xl">{named(d)}</h2>
        <p className="text-muted">{named(d.department)}, {t('room', { room: d.room })}</p>
        <p className="text-muted">{t('doctors.speaks', { languages: languages(d) })}</p>
        <div className="pt-2.5"><DoctorStatus doctor={d} /></div>
        {seesToday(d) && <p className="pt-1 text-sm text-muted">{t('home.waiting', { count: d.waiting })}</p>}
      </div>
      <div className="col-span-2 flex flex-col gap-3 border-t border-line p-4.5 lg:col-span-1 lg:border-t-0 lg:border-l lg:p-7">
        <strong>{date === day ? t('doctors.freeToday') : t('doctors.freeOn', { day: dayName(date, false) })}</strong>
        {d.free.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5.6rem,1fr))] gap-2">
            {d.free.map((slot) => (
              <Link key={slot} to={`${book}?date=${date}&slot=${slot}`} aria-label={t('time.with', { time: clockTime(slot), doctor: named(d) })}
                className="flex min-h-12 items-center justify-center rounded-control border-[1.5px] border-control font-semibold whitespace-nowrap hover:bg-neutral-soft max-sm:nth-[4]:hidden">{clockTime(slot)}</Link>
            ))}
          </div>
        ) : <p className="text-muted">{t('time.none')} {d.next_free && t('doctors.next', { when: nextFree(d, day) })}</p>}
        <MoreLink to={`${book}?date=${date}`}>{t('doctors.allTimes')}</MoreLink>
      </div>
    </article>
  )
}

export function Doctors() {
  const { t } = useTranslation()
  const [query, setQuery] = useSearchParams()
  const now = useClinicTime()
  const day = now && today(now)
  const days = day ? openDays(day, 6) : []
  const date = query.get('date') ?? days[0]
  const { data, error } = useLoad<DoctorInfo[]>(date ? `doctors?date=${date}` : null)
  const department = query.get('department')
  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(query)
    if (value) next.set(key, value)
    else next.delete(key)
    setQuery(next, { replace: true, preventScrollReset: true })
  }
  return (
    <Screen title={t('doctors.title')} band={<Band title={t('doctors.title')} crumbs={[[t('nav.home'), '/'], [t('nav.doctors')]]}><p>{t('doctors.intro')}</p></Band>}>
      <div className="flex flex-wrap justify-between gap-x-8 gap-y-4">
        <div role="group" aria-label={t('doctors.department')} className="flex flex-wrap gap-2.5">
          <button type="button" aria-pressed={!department} onClick={() => set('department', null)} className={choice(!department)}>{t('doctors.all')}</button>
          {departmentsOf(data ?? []).map((d) => (
            <button key={d.id} type="button" aria-pressed={department === String(d.id)} onClick={() => set('department', String(d.id))} className={choice(department === String(d.id))}>{named(d)}</button>
          ))}
        </div>
        <div role="group" aria-label={t('time.day')} className="flex flex-wrap gap-2.5">
          {days.filter((d, i) => i < 3 || d === date).map((d) => (
            <button key={d} type="button" aria-pressed={d === date} onClick={() => set('date', d)} className={choice(d === date)}>{d === day ? t('options.today') : dayName(d, false)}</button>
          ))}
        </div>
      </div>
      <ErrorNote code={error} />
      {day && date && data?.filter((d) => !department || String(d.department.id) === department).map((d) => <DoctorRow key={d.id} doctor={d} date={date} day={day} />)}
    </Screen>
  )
}

