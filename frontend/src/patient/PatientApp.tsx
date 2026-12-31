import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Route, Routes, useLocation } from 'react-router'
import i18n, { setLanguage } from '../lib/i18n'
import { SessionProvider, useLoad, useSession } from '../lib/session'
import type { VisitBrief } from '../lib/types'
import { useWide } from '../lib/wide'
import { Icon, Logo, Note } from '../ui'
import { Ask } from './Ask'
import { ChooseTime, Home, Plan } from './Booking'
import { CheckIn, Feedback, Settings } from './Extras'
import { Confirm, Options } from './Options'
import { SignIn } from './SignIn'
import { VisitPage } from './VisitPage'

// Remembered between pages, so the visit link does not blink while visits load again.
let known: { user: number; visits: VisitBrief[] } | null = null

/** Website header links. The visit link appears once there is a visit to follow. */
function MainNav({ ask }: { ask: string }) {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const user = useSession().user!.id
  const { data } = useLoad<VisitBrief[]>('my/visits')
  useEffect(() => { if (data) known = { user, visits: data } }, [data, user])
  const visits = data ?? (known?.user === user ? known.visits : null)
  const live = visits?.find((v) => v.status === 'checked_in') ?? visits?.find((v) => v.status === 'booked')
  const asking = pathname.endsWith('/ask')
  const links: [string, string, boolean][] = [
    ['/', t('nav.home'), pathname === '/' || pathname.startsWith('/book/')],
    ...(live ? [[`/visit/${live.id}`, t('turn.bar'), !asking && pathname.startsWith(`/visit/${live.id}`)] as [string, string, boolean]] : []),
    [ask, t('nav.ask'), asking], ['/settings', t('nav.settings'), pathname === '/settings'],
  ]
  return (
    <nav aria-label={t('nav.label')} className="flex gap-1">
      {links.map(([to, name, here]) => (
        <Link key={to} to={to} state={to === ask && !asking ? { from: pathname + search } : undefined} aria-current={here ? 'page' : undefined}
          className={`flex min-h-12 items-center rounded-control px-4 ${here ? 'font-semibold text-brand' : 'hover:bg-neutral-soft'}`}>{name}</Link>
      ))}
    </nav>
  )
}

const wrap = 'lg:mx-auto lg:w-[min(1240px,100%-80px)]'
const wrapNarrow = 'lg:mx-auto lg:w-[min(760px,100%-80px)]'

/**
 * One page. On a phone: a header, a scrolling body, and a footer that holds the actions.
 * From 1024 px it is a website: `hero` runs across the page, `aside` is a second column,
 * and the actions follow the words instead of sticking to the window.
 */
export function Screen({ title, back, children, footer, hero, aside, narrow, noAsk }: {
  title: string; back?: string; children?: ReactNode; footer?: ReactNode
  hero?: ReactNode; aside?: ReactNode; narrow?: boolean; noAsk?: boolean
}) {
  const { t } = useTranslation()
  const wide = useWide()
  const { online, user } = useSession()
  const { pathname, search } = useLocation()
  const ask = `${pathname.match(/^\/visit\/\d+/)?.[0] ?? ''}/ask`
  useEffect(() => {
    document.title = `${title} | CareQueue`
    scrollTo(0, 0)
  }, [title, pathname])
  const inner = narrow ? wrapNarrow : wrap
  const actions = footer && (
    <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:[&>[role=alert]]:w-full">{footer}</div>
  )
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-page sm:shadow-[0_0_0_1px_var(--color-line)] lg:max-w-none lg:shadow-none">
      {wide ? (
        <header className="bg-white">
          <div className={`flex min-h-20 items-center gap-3 ${wrap}`}>
            <Link to="/" className="mr-auto flex min-h-12 items-center gap-3 text-2xl font-semibold"><Logo />CareQueue</Link>
            {user && <MainNav ask={ask} />}
            <LanguageSwitch />
          </div>
        </header>
      ) : (
        <header className="flex min-h-16 items-center gap-1 bg-white py-2 pr-3 pl-2">
          {back ? (
            <Link to={back} aria-label={t('back')} className="flex size-12 flex-none items-center justify-center"><Icon name="back" /></Link>
          ) : <Link to="/" aria-label="CareQueue" className="flex size-12 flex-none items-center justify-center"><Logo /></Link>}
          <span className="min-w-0 flex-1 text-lg font-semibold">{title}</span>
          {!user && <LanguageSwitch />}
          {user && !noAsk && <Link to={ask} state={{ from: pathname + search }} aria-label={t('ask.title')}
            className="flex min-h-11 min-w-11 flex-none items-center justify-center px-2 font-semibold text-brand">{t('ask.open')}</Link>}
        </header>
      )}
      <main className={`flex flex-1 flex-col gap-5 px-5 pt-5 pb-8 lg:flex-none lg:gap-6 lg:px-0 lg:pb-16 ${wide && back ? 'lg:pt-6' : 'lg:pt-12'} ${inner}`}>
        {wide && back && (
          <Link to={back} className="-mb-2 -ml-1 inline-flex min-h-11 items-center gap-1 self-start pr-3 font-semibold text-brand"><Icon name="back" />{t('back')}</Link>
        )}
        {user && !online && <Note tone="warn" icon="alert" title={t('reconnecting')} live />}
        {hero}
        {aside ? (
          <div className="contents lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
            <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">{children}{wide && actions}</div>
            <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">{aside}</div>
          </div>
        ) : <>{children}{wide && actions}</>}
      </main>
      {!wide && actions && <footer className="sticky bottom-0 z-10 border-t border-line bg-white px-5 pt-4 pb-6">{actions}</footer>}
    </div>
  )
}

/** A page's heading and the line under it */
export const Heading = ({ title, children, live }: { title: ReactNode; children?: ReactNode; live?: boolean }) => (
  <div className="flex flex-col gap-1.5"><h1 aria-live={live ? 'polite' : undefined}>{title}</h1>{children && <p className="text-muted">{children}</p>}</div>
)

/** The top of the home and sign-in pages. The picture is decoration. */
export function Welcome({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <section className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-center lg:gap-0 lg:overflow-hidden lg:rounded-card lg:bg-[#eaf5f6]">
      <div className="flex justify-center overflow-hidden rounded-card bg-[#eaf5f6] lg:order-2">
        <img src="/clinic.webp" alt="" width={1280} height={960} className="-my-6 h-auto w-[86%] max-w-[600px] lg:my-0 lg:w-full" />
      </div>
      <div className="flex flex-col items-start gap-3 lg:gap-5 lg:py-14 lg:pl-14">
        <h1 className="display-lg">{t('home.headline')}</h1>
        <p className="text-muted lg:max-w-[32em] lg:text-lg">{t('signIn.intro')}</p>
        {children}
      </div>
    </section>
  )
}

function LanguageSwitch() {
  const { user, api, setUser } = useSession()
  const next = i18n.language === 'ta' ? 'en' : 'ta'
  const change = () => {
    setLanguage(next)
    if (user) api<never>('PATCH', 'me', { language: next }).then(setUser).catch(() => {})
  }
  return (
    <button type="button" lang={next} onClick={change}
      className="min-h-11 rounded-control border-[1.5px] border-control bg-white px-4 font-semibold text-ink hover:bg-neutral-soft">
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
