import { useEffect, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router'
import { DEMO_PASSWORD, useConfig } from '../lib/config'
import { AlertsProvider, useAlerts } from '../lib/alerts'
import { SessionProvider, useAction, useLoad, useSession } from '../lib/session'
import type { Overview } from '../lib/types'
import { Button, Icon, Logo, type IconName } from '../ui'
import { Admin } from './Admin'
import { alertLink, Alerts, alertText } from './Alerts'
import { Desk } from './Desk'
import { DelayNotice, Queues } from './Queues'
import { Report } from './Report'
import { Requests } from './Requests'
import { errorText } from './words'

export const Panel = ({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`flex min-w-0 flex-col gap-4 rounded-card bg-white p-5 shadow-card sm:p-6 ${className}`}>
    {title && <h2>{title}</h2>}{children}
  </section>
)

/** A number staff can press to call. Only signed-in staff ever receive one. */
export const Phone = ({ number }: { number: string }) =>
  <a href={`tel:${number}`} className="text-sm font-semibold whitespace-nowrap text-brand hover:text-brand-dark">{number}</a>

export const Problem = ({ code }: { code: string | null }) =>
  code && (
    <p role="alert" className="flex gap-3 rounded-card bg-warn-soft p-4 font-semibold text-warn"><Icon name="alert" />{errorText(code)}</p>
  )

export function Page({ title, sub, actions, children }: { title: string; sub?: string; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | CareQueue staff`
  }, [title])
  return (
    <main className="staff-page mx-auto flex w-full max-w-[1280px] min-w-0 flex-1 flex-col gap-6 px-4 pt-7 pb-10 sm:px-9 lg:pt-9">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1"><h1 className="!text-[1.875rem] lg:!text-[2.25rem]">{title}</h1>{sub && <p className="text-muted">{sub}</p>}</div>
        {actions && <div className="flex flex-wrap items-center gap-3 max-sm:w-full">{actions}</div>}
      </div>
      {children}
    </main>
  )
}

/** One number with its name above it and what it is made of below */
export const Tiles = ({ items }: { items: [name: string, value: string, note: string][] }) => (
  <dl className="grid grid-cols-2 overflow-hidden rounded-card bg-white shadow-card xl:grid-cols-4">
    {items.map(([name, value, note]) => (
      <div key={name} className="-mb-px -ml-px flex flex-col border-b border-l border-line px-4 py-4 sm:px-6 sm:py-5">
        <dt className="text-sm text-muted">{name}</dt>
        <dd className="text-[2rem] leading-[1.3] font-bold">{value}</dd>
        <dd className="text-sm text-muted">{note}</dd>
      </div>
    ))}
  </dl>
)

export const Columns = ({ wide, side }: { wide: ReactNode; side: ReactNode }) => (
  <div className="flex flex-wrap items-start gap-6">
    <div className="flex min-w-0 flex-[999_1_min(500px,100%)] flex-col gap-5">{wide}</div>
    <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">{side}</aside>
  </div>
)

function SignIn() {
  const { signIn } = useSession()
  const config = useConfig()
  const { busy, error, run } = useAction()
  const enter = (username: string, password: string) => run(() => signIn('auth/login', { username, password }))
  // Everyone signs in on the same page. Practice mode also has its one-tap buttons here.
  if (!config) return null
  if (!config.demo) return <Navigate to="/signin?as=staff" replace />
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center gap-5 px-5 py-10">
      <Logo size={56} />
      <div><h1 className="!text-[2.25rem]">CareQueue staff</h1><p className="text-muted">Sign in to run your clinic’s queues.</p></div>
      <Panel title="Try the demo">
          <Button disabled={busy} onClick={() => enter('reception', DEMO_PASSWORD)}>Continue as Reception</Button>
          <div className="grid grid-cols-2 gap-3 [&>*]:!px-3">
            <Button look="secondary" disabled={busy} onClick={() => enter('doctor.a', DEMO_PASSWORD)}>Dr. Arun Kumar</Button>
            <Button look="secondary" disabled={busy} onClick={() => enter('admin', DEMO_PASSWORD)}>Admin</Button>
          </div>
          <p className="text-sm text-muted">Every person and visit here is made up.</p>
      </Panel>
      <Problem code={error} />
    </main>
  )
}

function Shell() {
  const { user, signOut, online } = useSession()
  const { unread } = useAlerts()
  const overview = useLoad<Overview>(user ? 'staff/overview' : null).data
  useEffect(() => {
    if (user && user.role === 'patient') signOut()
  }, [user, signOut])
  if (!user) return <SignIn />
  if (!overview) return null
  const role = user.role
  const requests = overview.moves + overview.helps
  const links: [string, IconName, string, boolean, number?][] = [
    ['/staff', 'list', role === 'doctor' ? 'My patients' : 'Queues', true],
    ['/staff/desk', 'scan', 'Check-in', role === 'reception'],
    ['/staff/requests', 'inbox', 'Requests', role === 'reception', requests],
    ['/staff/alerts', 'bell', 'Alerts', true, unread],
    ['/staff/report', 'chart', 'Overview', role !== 'doctor'],
    ['/staff/admin', 'settings', 'Admin', role === 'admin'],
  ]
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <header className="on-dark flex-none bg-deep text-[#dcecee] lg:w-62">
       <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-8 lg:overflow-y-auto lg:py-7">
        <span className="flex items-center gap-3 lg:px-2"><Logo size={42} /><span><strong className="block text-[1.3125rem] leading-[1.1] font-bold text-white">CareQueue</strong><span className="block text-sm leading-tight text-[#a9c8cd]">at {user.hospital.name}</span></span></span>
        <nav aria-label="Staff" className="flex gap-1 max-lg:order-last max-lg:w-full lg:flex-col lg:gap-1.5">
          {links.filter((l) => l[3]).map(([to, icon, text, , count = 0]) => (
            <NavLink key={to} to={to} end={to === '/staff'} className={({ isActive }) =>
              `relative flex min-h-12 min-w-0 items-center rounded-control max-lg:flex-1 max-lg:flex-col max-lg:justify-center max-lg:gap-1 max-lg:px-0.5 max-lg:py-2 max-lg:text-[0.8125rem] max-lg:leading-tight lg:gap-3 lg:px-4 ${isActive ? 'bg-brand font-semibold text-white' : 'hover:bg-white/10'}`}>
              <Icon name={icon} size={20} />{text}
              {count > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-ink max-lg:absolute max-lg:top-0.5 max-lg:left-1/2 max-lg:ml-1.5 lg:ml-auto">{count > 9 ? '9+' : count}<span className="sr-only"> new</span></span>}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-x-4 text-sm lg:mt-auto lg:ml-0 lg:flex-col lg:items-start lg:border-t lg:border-[#24525b] lg:px-2 lg:pt-4">
          <span className="flex items-center gap-3 max-sm:hidden"><Icon name="account" /><span>Signed in as<br /><strong className="text-white">{user.name}</strong></span></span>
          <button type="button" onClick={signOut} className="min-h-11 font-semibold hover:text-white">Sign out</button>
        </div>
       </div>
      </header>
      <div className="flex min-w-0 flex-1 flex-col">
      {!online && <p role="status" className="bg-warn-soft px-8 py-3 font-semibold text-warn">Connection lost. Trying again. This page may be out of date.</p>}
      <Routes>
        <Route index element={<Queues overview={overview} />} />
        <Route path="delay/:doctorId" element={<DelayNotice />} />
        <Route path="desk" element={<Desk overview={overview} />} />
        <Route path="requests" element={<Requests now={overview.now} />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="report" element={<Report />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/staff" replace />} />
      </Routes>
      </div>
    </div>
  )
}

export default function StaffApp() {
  useEffect(() => {
    document.documentElement.lang = 'en'
  }, [])
  return <div className="min-h-dvh bg-page"><SessionProvider area="staff">
    <AlertsProvider text={alertText} to={alertLink} labels={{ open: 'Open', close: 'Close' }}><Shell /></AlertsProvider>
  </SessionProvider></div>
}
