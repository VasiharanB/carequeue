import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import i18n, { setLanguage } from '../lib/i18n'
import { SessionProvider, useLoad, useSession } from '../lib/session'
import type { VisitBrief } from '../lib/types'
import { useWide } from '../lib/wide'
import { fields, Icon, Note, type Field } from '../ui'
import { Kolam } from '../ui/Kolam'
import { diamond, row } from '../ui/kolamLines'
import { Ask } from './Ask'
import { ChooseTime, Home, Plan } from './Booking'
import { CheckIn, Feedback, Settings } from './Extras'
import { Confirm, Options } from './Options'
import { SignIn } from './SignIn'
import { VisitPage } from './VisitPage'

// Remembered between pages, so the queue link does not blink while visits load again.
let known: { user: number; visits: VisitBrief[] } | null = null

/** Website header links. The queue link appears once there is a visit to follow. */
function MainNav() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const user = useSession().user!.id
  const { data } = useLoad<VisitBrief[]>('my/visits')
  useEffect(() => { if (data) known = { user, visits: data } }, [data, user])
  const visits = data ?? (known?.user === user ? known.visits : null)
  const live = visits?.find((v) => v.status === 'checked_in') ?? visits?.find((v) => v.status === 'booked')
  const links = [['/', t('nav.home')], ...(live ? [[`/visit/${live.id}`, t('turn.bar')]] : []), ['/settings', t('nav.settings')]]
  return (
    <nav aria-label={t('nav.label')} className="flex gap-1">
      {links.map(([to, name]) => (
        <NavLink key={to} to={to} end aria-current={pathname === to ? 'page' : undefined}
          className={({ isActive }) => `flex min-h-12 items-center border-b-[3px] px-3.5 font-bold ${isActive ? 'border-current' : 'border-transparent hover:border-current/40'}`}>{name}</NavLink>
      ))}
    </nav>
  )
}

const wrap = 'lg:mx-auto lg:w-[min(1240px,100%-80px)]'
const wrapNarrow = 'lg:mx-auto lg:w-[min(760px,100%-80px)]'

/**
 * One page. On a phone: header, scrolling body, and a footer that holds the actions.
 * From 1024 px it is a website: in a colour field the words and actions sit left and the
 * 3D picture right, and `aside` becomes a second column.
 */
export function Screen({ title, back, children, footer, field, hero, art, aside, narrow, noAsk }: {
  title: string; back?: string; children: ReactNode; footer?: ReactNode
  /** The colour field at the top: red for the queue, peacock when settled, turmeric when it needs your eye. */
  field?: Field; hero?: ReactNode
  /** Shown beside the words on wide screens only. */
  art?: ReactNode
  aside?: ReactNode
  narrow?: boolean; noAsk?: boolean
}) {
  const { t } = useTranslation()
  const wide = useWide()
  const { online, user } = useSession()
  const { pathname, search } = useLocation()
  const visit = pathname.match(/^\/visit\/\d+/)?.[0] ?? ''
  useEffect(() => {
    document.title = `${title} | CareQueue`
    scrollTo(0, 0)
  }, [title, pathname])
  const ask = user && !noAsk && (
    <Link to={`${visit}/ask`} state={{ from: pathname + search }} aria-label={t('ask.title')}
      className="relative z-10 flex min-h-11 flex-none items-center rounded-full border-[1.5px] border-control bg-white px-4 font-bold text-ink hover:bg-neutral-soft">{t('ask.open')}</Link>
  )
  const inner = narrow || !field ? wrapNarrow : wrap
  const actionsInField = wide && !!field
  return (
    <div className="patient mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-page sm:shadow-[0_0_0_1px_var(--color-line)] lg:max-w-none lg:shadow-none">
      <div className={`relative overflow-hidden ${field ? `on-field ${fields[field]} ${field === 'turmeric' ? '' : 'on-dark'}` : ''}`}>
        {wide ? (
          <>
            <header className={`relative z-10 flex min-h-[76px] items-center gap-4 ${wrap}`}>
              <Link to="/" className="mr-auto flex min-h-12 items-center gap-2.5 text-2xl font-extrabold">
                <Kolam points={row(2)} gap={26} width={2.6} dotSize={3.5} you={1} line="currentColor" dot="currentColor"
                  youDot={field === 'turmeric' ? 'var(--color-brand)' : undefined} />CareQueue
              </Link>
              {user ? <MainNav /> : <LanguageSwitch />}
              {ask}
            </header>
            {back && (
              <div className={wrap}>
                <Link to={back} className="-ml-1 inline-flex min-h-11 items-center gap-1 pr-3 font-bold">
                  <Icon name="back" />{t('back')}
                </Link>
              </div>
            )}
          </>
        ) : (
          <header className="flex min-h-16 items-center gap-1 py-2 pr-5 pl-2">
            {back ? (
              <Link to={back} aria-label={t('back')} className="flex size-12 flex-none items-center justify-center">
                <Icon name="back" />
              </Link>
            ) : <span className="w-3" />}
            <span className="relative min-w-0 flex-1 text-xl font-bold">{title}</span>
            {!user && <LanguageSwitch />}
            {ask}
          </header>
        )}
        {wide ? hero && (
          <div className={`grid items-center gap-6 pb-10 ${wrap} ${art ? 'min-h-[min(600px,72vh)] grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]' : 'min-h-[260px] max-w-[1240px]'}`}>
            <div className="relative z-10 flex flex-col items-start gap-4">
              {hero}
              {footer && <div className="flex w-full flex-wrap items-center gap-3 pt-2 [&>[role=alert]]:w-full">{footer}</div>}
            </div>
            {art && <div className="relative min-h-[430px] self-stretch">{art}</div>}
          </div>
        ) : hero && <div className="relative flex flex-col gap-3.5 px-5 pt-1 pb-6">{hero}</div>}
        {field && <div aria-hidden="true" className="hem" />}
      </div>
      {user && !online && (
        <div className={`px-5 pt-4 lg:px-0 ${inner}`}><Note tone="warn" icon="alert" title={t('reconnecting')} live /></div>
      )}
      <main className={`flex flex-1 flex-col gap-5 px-5 pb-6 lg:flex-none lg:gap-6 lg:px-0 lg:pb-16 ${inner} ${field ? 'pt-5 lg:pt-12' : 'pt-2 lg:pt-6'} ${aside ? 'lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start' : ''}`}>
        {aside ? (
          <>
            <div className="contents lg:flex lg:flex-col lg:gap-6">{children}</div>
            <div className="contents lg:flex lg:flex-col lg:gap-6">{aside}</div>
          </>
        ) : children}
      </main>
      {footer && !actionsInField && (
        <footer className="sticky bottom-0 border-t border-line bg-white px-5 pt-4 pb-7 lg:mt-auto lg:px-0 lg:py-4">
          <div className={`flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center [&>[role=alert]]:lg:w-full ${wrapNarrow}`}>{footer}</div>
        </footer>
      )}
    </div>
  )
}

export function Welcome({ text }: { text: ReactNode }) {
  const { t } = useTranslation()
  return (
    <>
      <Kolam points={diamond(3)} gap={46} width={3} dot="var(--color-turmeric)" dotSize={4.5} className="absolute -top-[130px] -right-[74px] lg:hidden" />
      <h1 className="big-title relative max-w-[240px] max-lg:!text-[2.5rem] max-lg:!leading-[1.03] lang-title lg:max-w-none">{t('home.headline')}</h1>
      <p className="relative max-w-[270px] lg:max-w-[34ch] lg:text-xl">{text}</p>
    </>
  )
}

function LanguageSwitch() {
  const next = i18n.language === 'ta' ? 'en' : 'ta'
  return (
    <button type="button" lang={next} onClick={() => setLanguage(next)}
      className="min-h-11 rounded-full border-[1.5px] relative z-10 border-control bg-white px-4 font-bold text-ink">
      {next === 'ta' ? 'தமிழ்' : 'English'}
    </button>
  )
}

function Pages() {
  const { user } = useSession()
  const { i18n: current } = useTranslation()
  useEffect(() => {
    document.documentElement.lang = current.language
  }, [current.language])
  if (!user) return <SignIn />
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="book/:doctorId" element={<ChooseTime />} />
      <Route path="book/:doctorId/plan" element={<Plan />} />
      <Route path="checkin" element={<CheckIn />} />
      <Route path="ask" element={<Ask />} />
      <Route path="visit/:id/ask" element={<Ask />} />
      <Route path="settings" element={<Settings />} />
      <Route path="visit/:id" element={<VisitPage />} />
      <Route path="visit/:id/check-in" element={<CheckIn />} />
      <Route path="visit/:id/time" element={<Plan />} />
      <Route path="visit/:id/options" element={<Options />} />
      <Route path="visit/:id/options/confirm" element={<Confirm />} />
      <Route path="visit/:id/feedback" element={<Feedback />} />
      <Route path="*" element={<Home />} />
    </Routes>
  )
}

export default function PatientApp() {
  return <SessionProvider area="patient"><Pages /></SessionProvider>
}
