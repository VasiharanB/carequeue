import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { useLoad, useSession } from '../lib/session'
import { clockTime, dayName, today } from '../lib/time'
import type { DoctorInfo, VisitBrief } from '../lib/types'
import { Button, Chip, ErrorNote, Icon, LinkButton, MoreLink, type IconName } from '../ui'
import { DepartmentIcon, type Department } from '../ui/icons'
import { Portrait } from '../ui/Portrait'
import { Timeline } from '../ui/Timeline'
import { departmentsOf, DoctorStatus, openDays, seesToday, useClinicTime, useNextFree } from './Doctors'
import { Questions } from './Guide'
import { Screen, wrap } from './Site'
import { isActive, VisitRow } from './Visits'
import { named } from './words'

const space = 'py-14 lg:py-24'

const Heading = ({ title, children, more }: { title: string; children?: ReactNode; more?: ReactNode }) => (
  <div className="flex flex-col gap-3 pb-7 lg:flex-row lg:items-end lg:justify-between lg:gap-14 lg:pb-10">
    <div><h2 className="section">{title}</h2>{children && <p className="max-w-[620px] pt-3 opacity-80 lg:text-lg">{children}</p>}</div>
    {more && <div className="flex-none">{more}</div>}
  </div>
)

/** Three of the drawn doctors. Sizes are shares of the group, so they scale together. */
const Team = () => (
  <div aria-hidden="true" className="relative mx-auto aspect-[760/580] w-[112%] max-w-[600px] max-lg:-ml-[6%] max-lg:sm:mx-auto max-lg:sm:w-full lg:absolute lg:-right-[3%] lg:bottom-0 lg:w-[min(760px,58vw)] lg:max-w-none">
    <div className="absolute -bottom-[33%] left-[8%] aspect-square w-[84%] rounded-full bg-disc" />
    <Portrait who="rahim" className="absolute -bottom-1 left-[1%] w-[46%]" />
    <Portrait who="siva" className="absolute right-[1.5%] -bottom-1 w-[46%]" />
    <Portrait who="arun" hold className="absolute -bottom-1 left-[21.7%] w-[56.6%]" />
  </div>
)

function Hero() {
  const { t } = useTranslation()
  return (
    <section className="on-dark overflow-hidden bg-brand-dark text-white">
      <div className={`relative lg:min-h-[610px] ${wrap}`}>
        <div className="relative z-[2] flex flex-col gap-6 pt-10 pb-4 lg:w-[min(600px,54%)] lg:pt-20 lg:pb-36">
          <h1 className="hero">{t('home.headline')}</h1>
          <p className="max-w-[520px] text-[#d4e7e9] lg:text-[1.3125rem] lg:leading-normal">{t('home.lead')}</p>
          <div className="flex flex-col gap-3.5 pt-2 sm:flex-row">
            <LinkButton to="/doctors">{t('home.book')}</LinkButton>
            <Link to="/visit" className="inline-flex min-h-[54px] items-center justify-center rounded-control border-[1.5px] border-[#8fb6bc] bg-brand-dark px-6 py-3 text-center font-semibold hover:bg-disc">{t('home.follow')}</Link>
          </div>
        </div>
        <Team />
      </div>
    </section>
  )
}

/** Goes straight to one doctor's times, or to the list with the same choices on. */
function Find({ doctors, day }: { doctors: DoctorInfo[]; day?: string }) {
  const { t } = useTranslation()
  const go = useNavigate()
  const [department, setDepartment] = useState('')
  const [doctor, setDoctor] = useState('')
  const [date, setDate] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const query = new URLSearchParams({ ...(department && !doctor && { department }), ...(date && { date }) })
    go(`${doctor ? `/book/${doctor}` : '/doctors'}?${query}`)
  }
  const label = 'flex min-w-0 flex-col gap-1.5 text-sm font-semibold [&>select]:text-base'
  return (
    <div className={`relative z-[5] -mt-4 lg:-mt-16 ${wrap}`}>
      <form onSubmit={submit} className="grid items-end gap-4 rounded-card bg-white p-5 shadow-lift md:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr_auto] lg:gap-5 lg:p-7">
        <label className={label}>{t('doctors.department')}
          <select className="field" value={department} onChange={(e) => { setDepartment(e.target.value); setDoctor('') }}>
            <option value="">{t('doctors.anyDepartment')}</option>
            {departmentsOf(doctors).map((d) => <option key={d.id} value={d.id}>{named(d)}</option>)}
          </select></label>
        <label className={label}>{t('doctors.doctor')}
          <select className="field" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
            <option value="">{t('doctors.anyDoctor')}</option>
            {doctors.filter((d) => !department || String(d.department.id) === department).map((d) => <option key={d.id} value={d.id}>{named(d)}</option>)}
          </select></label>
        <label className={label}>{t('time.day')}
          <select className="field" value={date} onChange={(e) => setDate(e.target.value)}>
            {(day ? openDays(day, 6) : []).map((d, i) => <option key={d} value={i ? d : ''}>{d === day ? `${t('options.today')}, ` : ''}{dayName(d, false)}</option>)}
          </select></label>
        <Button type="submit" className="gap-2.5"><Icon name="search" size={20} />{t('doctors.find')}</Button>
      </form>
    </div>
  )
}

const pictureOf = (name: string): Department => (/bone|joint/i.test(name) ? 'bones' : /eye/i.test(name) ? 'eyes' : 'general')

function Departments({ doctors }: { doctors: DoctorInfo[] }) {
  const { t } = useTranslation()
  const cards: [Department, string, string, string][] = departmentsOf(doctors).map((d) => {
    const team = doctors.filter((x) => x.department.id === d.id)
    const picture = pictureOf(d.name)
    return [picture, named(d), t('departments.team', { count: team.length, rooms: team.map((x) => x.room).join(', ') }), `/doctors?department=${d.id}`]
  })
  cards.push(['lab', t('departments.lab'), t('departments.labRoom'), '/guide#before'])
  return (
    <section id="departments" className={`scroll-mt-4 ${wrap} ${space}`}>
      <Heading title={t('nav.departments')} more={<MoreLink to="/doctors">{t('departments.all')}</MoreLink>}>{t('departments.intro')}</Heading>
      <ul className="grid overflow-hidden rounded-card border border-line md:grid-cols-2 lg:grid-cols-4">
        {cards.map(([picture, name, team, to]) => (
          <li key={name} className="-mr-px -mb-px flex border-r border-b border-line">
            <Link to={to} className="grid w-full grid-cols-[48px_minmax(0,1fr)] gap-x-4 gap-y-1 p-5 hover:bg-brand-soft lg:flex lg:flex-col lg:gap-3 lg:px-7 lg:py-8">
              <span className="row-span-3 -ml-1 size-12 text-brand lg:mb-2 lg:size-15"><DepartmentIcon name={picture} /></span>
              <h3 className="name">{name}</h3>
              <span className="text-muted lg:flex-1">{t(`departments.${picture}D`)}</span>
              <strong className="text-sm">{team}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const ink = '#17343C'
/** A stethoscope that runs through the four steps and ends at "seen" */
const Tube = () => (
  <svg aria-hidden="true" viewBox="0 0 1240 120" fill="none" className="absolute inset-x-0 top-0 hidden w-full overflow-visible lg:block">
    <path d="M6 12 C6 60 40 64 62 64 C92 64 118 52 118 12" stroke="#7E949B" strokeWidth="7" strokeLinecap="round" />
    <circle cx="6" cy="9" r="8" fill={ink} /><circle cx="118" cy="9" r="8" fill={ink} />
    <path d="M62 64 C62 108 120 92 190 84 C300 70 300 84 340 84 C440 84 520 62 659 84 C760 100 840 60 978 84" stroke={ink} strokeWidth="9" strokeLinecap="round" />
    {[[62, 72], [340, 84], [659, 84]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="15" fill="#0A6470" stroke="#EEF7F7" strokeWidth="6" />)}
    <circle cx="1010" cy="84" r="36" fill="#AEBFC5" stroke="#7E949B" strokeWidth="4" /><circle cx="1010" cy="84" r="27" fill="#F4F8F9" />
    <path d="M1000 84l7 7 14-15" stroke="#0A6470" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

function HowItWorks() {
  const { t } = useTranslation()
  const keys = ['s1', 's2', 's3', 's4'] as const
  return (
    <section className={`bg-brand-soft ${space}`}>
      <div className={wrap}>
        <h2 className="section pb-7">{t('how.title')}</h2>
        <ol className="relative flex flex-col gap-8 lg:grid lg:grid-cols-4 lg:gap-9 lg:pt-32">
          <Tube />
          {keys.map((key, i) => (
            <li key={key} className="relative pl-16 lg:pl-0">
              {i < keys.length - 1 && <span aria-hidden="true" className="absolute top-9 -bottom-8 left-[18px] w-1.5 bg-[#17343c] lg:hidden" />}
              <span aria-hidden="true" className="absolute -top-1 left-0 flex size-[42px] items-center justify-center rounded-full bg-brand font-bold text-white lg:hidden">{i + 1}</span>
              <h3 className="name">{t(`how.${key}`)}</h3><p className="pt-2 text-muted lg:max-w-[250px]">{t(`how.${key}d`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** A made-up example of a delay, and marked as one. The real choices are on a person's own visit. */
function LateExample() {
  const { t } = useTranslation()
  const rows = [['o1', 'warn', t('day.overlap')], ['o2', 'brand', t('options.staff')], ['o3', 'good', t('options.fits')]] as const
  return (
    <section id="late" className={`grid scroll-mt-4 grid-cols-[minmax(0,1fr)] items-center gap-9 lg:grid-cols-[minmax(0,470px)_minmax(0,1fr)] lg:gap-10 xl:gap-[76px] ${wrap} ${space}`}>
      <div className="flex flex-col gap-4">
        <h2 className="section">{t('late.title')}</h2>
        <p className="text-muted lg:text-lg">{t('late.intro')}</p>
        <ul className="flex flex-col gap-4 py-3">
          {(['p1', 'p2', 'p3'] as const).map((key) => <li key={key} className="flex gap-3"><span className="text-good"><Icon name="tick" /></span>{t(`late.${key}`)}</li>)}
        </ul>
        <LinkButton to="/guide#late" className="sm:self-start">{t('late.how')}</LinkButton>
      </div>
      <figure className="m-0 overflow-hidden rounded-[18px] bg-white shadow-lift">
        <div className="flex items-start gap-3.5 max-xl:flex-wrap bg-warn-soft px-5 py-5 lg:px-7">
          <span className="text-warn"><Icon name="clock" size={28} /></span>
          <div className="min-w-0 flex-1"><h3 className="name">{t('delay.title', { doctor: t('late.doctor'), minutes: 40 })}</h3><p className="pt-1 text-sm">{t('clash.commitment', { name: t('late.test'), time: clockTime('11:00') })}</p></div>
          <div className="max-xl:-order-1 max-xl:w-full"><Chip>{t('late.example')}</Chip></div>
        </div>
        <div className="flex flex-col gap-3 p-5 lg:p-7">
          <Timeline lanes={[{ name: t('doctors.doctor'), start: 640, end: 670, kind: 'doctor' }, { name: t('late.test'), start: 660, end: 680, kind: 'other' }]}
            limits={[{ label: t('day.leave_by', { time: clockTime(720) }), at: 720 }]} />
          <ul className="flex flex-col gap-2.5 pt-2">
            {rows.map(([key, tone, chip]) => (
              <li key={key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border-[1.5px] border-line px-4.5 py-4"><strong>{t(`late.${key}`)}</strong><Chip tone={tone}>{chip}</Chip></li>
            ))}
          </ul>
        </div>
      </figure>
    </section>
  )
}

function DoctorCard({ doctor: d, day }: { doctor: DoctorInfo; day?: string }) {
  const { t } = useTranslation()
  const nextFree = useNextFree()
  const facts = [[t('doctors.rightNow'), seesToday(d) ? t('home.waiting', { count: d.waiting }) : t(d.today === 'done' ? 'doctors.done' : 'home.away')], [t('doctors.nextFree'), nextFree(d, day)]]
  return (
    <article className="grid grid-cols-[118px_minmax(0,1fr)] overflow-hidden rounded-card bg-white shadow-card max-[374px]:flex max-[374px]:flex-col md:flex md:flex-col">
      <div className="relative overflow-hidden bg-brand-tint max-[374px]:h-[190px] md:h-[262px]"><Portrait who={d.portrait} className="absolute bottom-[min(0px,calc(100%-228px))] left-1/2 w-[170px] max-w-none -translate-x-1/2 md:top-4 md:bottom-auto md:w-[270px]" /></div>
      <div className="flex flex-1 flex-col gap-1.5 p-4 md:p-5.5">
        <h3 className="name">{named(d)}</h3>
        <p className="text-muted">{named(d.department)}, {t('room', { room: d.room })}</p>
        <dl className="mt-2 mb-3 flex flex-col gap-2 border-t border-line pt-3.5 text-sm">
          {facts.map(([name, value]) => <div key={name} className="flex flex-wrap justify-between gap-x-2.5"><dt className="text-muted">{name}</dt><dd className="font-semibold">{value}</dd></div>)}
        </dl>
        <Link to={`/book/${d.id}`} aria-label={`${t('time.title')}, ${named(d)}`}
          className="mt-auto flex min-h-[46px] items-center justify-center rounded-control border-[1.5px] border-control px-3 text-center font-semibold hover:bg-neutral-soft">{t('time.title')}</Link>
      </div>
    </article>
  )
}

/** The waiting-room board: tokens only. Roles are written out because the phone layout changes `display`. */
function Board({ doctors, now }: { doctors: DoctorInfo[]; now?: string }) {
  const { t } = useTranslation()
  const line = 'max-md:grid max-md:grid-cols-[72px_minmax(0,1fr)] max-md:gap-x-3.5 max-md:py-4.5 border-t border-[#2a5c65]'
  const cell = 'max-md:p-0 max-md:col-start-2 py-5 pr-5'
  return (
    <section id="board" className={`on-dark scroll-mt-0 bg-brand-dark text-white ${space}`}>
      <div className={wrap}>
        <Heading title={t('board.title')} more={now && <Chip>{t('turn.updated', { time: clockTime(now) })}</Chip>}>{t('board.intro')}</Heading>
        <table role="table" className="w-full border-collapse text-left max-md:block lg:text-lg">
          <thead role="rowgroup" className="max-md:sr-only"><tr role="row">
            {(['doctor', 'room', 'seeing', 'waiting', 'status'] as const).map((key) => <th key={key} role="columnheader" scope="col" className="pr-5 pb-3.5 text-sm font-medium text-[#a9c8cd]">{t(`board.${key}`)}</th>)}
          </tr></thead>
          <tbody role="rowgroup" className="max-md:block">
            {doctors.map((d) => (
              <tr key={d.id} role="row" className={line}>
                <td role="cell" className={`${cell} font-semibold`}>{named(d)}</td>
                <td role="cell" className={cell}>{t('room', { room: d.room })}</td>
                <td role="cell" className="py-5 pr-5 text-[2.125rem] leading-none font-bold tabular-nums max-md:col-start-1 max-md:row-span-4 max-md:row-start-1 max-md:p-0">
                  {d.seeing ?? <><span aria-hidden="true">–</span><span className="sr-only">{t('board.nobody')}</span></>}</td>
                <td role="cell" className={cell}>{seesToday(d) ? t('home.waiting', { count: d.waiting }) : '–'}</td>
                <td role="cell" className={`${cell} max-md:pt-2`}><DoctorStatus doctor={d} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

const bring: [IconName, 'b1' | 'b2' | 'b3' | 'b4' | 'b5'][] = [['card', 'b1'], ['file', 'b2'], ['pill', 'b3'], ['glasses', 'b4'], ['people', 'b5']]

export function Home() {
  const { t } = useTranslation()
  const { user } = useSession()
  const now = useClinicTime()
  const day = now && today(now)
  const { data, error } = useLoad<DoctorInfo[]>('doctors')
  const visits = useLoad<VisitBrief[]>(user ? 'my/visits' : null)
  const doctors = data ?? []
  const active = user ? visits.data?.filter(isActive) ?? [] : []
  const loaded = Boolean((data || error) && (!user || visits.data || visits.error))
  return (
    <Screen title="CareQueue" full ready={loaded}>
      <Hero />
      <Find doctors={doctors} day={day} />
      {(error ?? visits.error) && <div className={`pt-8 ${wrap}`}><ErrorNote code={error ?? visits.error} /></div>}
      {active.length > 0 && (
        <section className={`flex flex-col gap-5 pt-14 ${wrap}`}>
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="section">{t('home.yourVisits')}</h2>
            {active.some((v) => v.status === 'booked' && v.date === day) && <LinkButton look="secondary" size="desk" to="/checkin">{t('checkin.submit')}</LinkButton>}</div>
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">{active.map((v) => <VisitRow key={v.id} visit={v} />)}</div>
        </section>
      )}
      <Departments doctors={doctors} />
      <HowItWorks />
      <LateExample />
      <section id="doctors" className={`scroll-mt-10 pb-14 lg:pb-24 ${wrap}`}>
        <Heading title={t('doctors.ours')} more={<MoreLink to="/doctors">{t('doctors.title')}</MoreLink>}>{t('doctors.oursD')}</Heading>
        <div className="grid gap-4 md:grid-cols-2 lg:gap-5.5 xl:grid-cols-[repeat(auto-fit,minmax(270px,1fr))]">{doctors.map((d) => <DoctorCard key={d.id} doctor={d} day={day} />)}</div>
      </section>
      <Board doctors={doctors} now={now} />
      <section className={`grid grid-cols-[minmax(0,1fr)] items-start gap-9 lg:grid-cols-2 lg:gap-[72px] ${wrap} ${space}`}>
        <div className="flex flex-col gap-6"><h2 className="section">{t('guide.before')}</h2><Questions count={4} /><MoreLink to="/guide">{t('guide.read')}</MoreLink></div>
        <div className="rounded-[18px] bg-brand-soft p-6 lg:px-10 lg:py-9">
          <h2 className="lg:!text-[1.625rem]">{t('bring.title')}</h2>
          <ul className="flex flex-col gap-4 pt-5">{bring.map(([icon, key]) => <li key={key} className="flex gap-3.5"><span className="text-brand"><Icon name={icon} size={25} /></span>{t(`bring.${key}`)}</li>)}</ul>
        </div>
      </section>
      <section id="contact" className={`scroll-mt-6 ${wrap}`}>
        <div className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-[20px] bg-[#eaf6f6] shadow-card lg:grid-cols-[1.15fr_1fr]">
          <img src="/clinic.webp" alt={t('contact.picture')} width={1280} height={960} loading="lazy" className="h-full min-h-60 w-full object-cover" />
          <div className="bg-white p-6 lg:p-13">
            <h2 className="section">{t('contact.title')}</h2>
            <dl className="flex flex-col gap-4.5 py-7">
              {(['hours', 'entry', 'languages', 'emergency'] as const).map((key) => <div key={key}><dt className="font-semibold">{t(`contact.${key}`)}</dt><dd className="text-muted">{t(`contact.${key}D`)}</dd></div>)}
            </dl>
            <LinkButton to="/doctors">{t('home.book')}</LinkButton>
          </div>
        </div>
      </section>
    </Screen>
  )
}
