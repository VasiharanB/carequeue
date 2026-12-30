import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Route, Routes, useLocation } from 'react-router'
import i18n, { setLanguage } from '../lib/i18n'
import { SessionProvider, useSession } from '../lib/session'
import { fields, Icon, Note, type Field } from '../ui'
import { diamond, Kolam } from '../ui/Kolam'
import { ChooseTime, Home, Plan } from './Booking'
import { CheckIn, Feedback, Settings } from './Extras'
import { Confirm, Options } from './Options'
import { SignIn } from './SignIn'
import { VisitPage } from './VisitPage'

/** The phone frame: header, scrolling body, and a footer that holds the actions. */
export function Screen({ title, back, children, footer, field, hero }: {
  title: string; back?: string; children: ReactNode; footer?: ReactNode
  /** The colour field at the top: red for the queue, peacock when settled, turmeric when it needs your eye. */
  field?: Field; hero?: ReactNode
}) {
  const { t } = useTranslation()
  const { online, user } = useSession()
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = `${title} | CareQueue`
    scrollTo(0, 0)
  }, [title, pathname])
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-page sm:shadow-[0_0_0_1px_var(--color-line)]">
      <div className={`relative overflow-hidden ${field ? fields[field] : ''}`}>
        <header className="flex min-h-16 items-center gap-1 py-2 pr-5 pl-2">
          {back ? (
            <Link to={back} aria-label={t('back')} className="flex size-12 flex-none items-center justify-center">
              <Icon name="back" />
            </Link>
          ) : <span className="w-3" />}
          <span className="relative flex-1 text-xl font-bold">{title}</span>
          {!user && <LanguageSwitch />}
        </header>
        {hero && <div className="relative flex flex-col gap-3.5 px-5 pt-1 pb-6">{hero}</div>}
        {field && <div aria-hidden="true" className="hem" />}
      </div>
      {user && !online && (
        <div className="px-5 pt-4"><Note tone="warn" icon="alert" title={t('reconnecting')} live /></div>
      )}
      <main className={`flex flex-1 flex-col gap-5 px-5 pb-6 ${field ? 'pt-5' : 'pt-2'}`}>{children}</main>
      {footer && (
        <footer className="sticky bottom-0 flex flex-col gap-3 border-t border-line bg-white px-5 pt-4 pb-7">{footer}</footer>
      )}
    </div>
  )
}

export function Welcome({ text }: { text: ReactNode }) {
  const { t } = useTranslation()
  return (
    <>
      <Kolam points={diamond(3)} gap={46} width={3} dot="var(--color-turmeric)" dotSize={4.5} className="absolute -top-[130px] -right-[74px]" />
      <h1 className="relative max-w-[240px] !text-[2.5rem] !leading-[1.03] lang-title">{t('home.headline')}</h1>
      <p className="relative max-w-[270px]">{text}</p>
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
