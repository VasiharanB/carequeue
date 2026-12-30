import { useEffect, type FormEvent, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router'
import { DEMO_PASSWORD, useConfig } from '../lib/config'
import { SessionProvider, useAction, useLoad, useSession } from '../lib/session'
import { clockTime } from '../lib/time'
import type { Overview } from '../lib/types'
import { Button, Chip, Icon } from '../ui'
import { Kolam } from '../ui/Kolam'
import { row } from '../ui/kolamLines'
import { Admin } from './Admin'
import { Desk } from './Desk'
import { DelayNotice, Queues } from './Queues'
import { Report } from './Report'
import { Requests } from './Requests'
import { errorText } from './words'

export const Panel = ({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`flex flex-col gap-4 rounded-[20px] bg-white p-6 ${className}`}>
    {title && <h2>{title}</h2>}{children}
  </section>
)

export const Problem = ({ code }: { code: string | null }) =>
  code && (
    <p role="alert" className="flex gap-3 rounded-2xl bg-warn-soft p-4 font-bold text-warn"><Icon name="alert" />{errorText(code)}</p>
  )

export function Page({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const { user } = useSession()
  useEffect(() => {
    document.title = `${title} | CareQueue staff`
  }, [title])
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 pt-7 pb-10 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1"><h1>{title}</h1>{sub && <p className="text-muted">{sub}</p>}</div>
        <Chip>Signed in as {user?.name}</Chip>
      </div>
      {children}
    </main>
  )
}

export const Columns = ({ wide, side }: { wide: ReactNode; side: ReactNode }) => (
  <div className="flex flex-wrap items-start gap-6">
    <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-5">{wide}</div>
    <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">{side}</aside>
  </div>
)

function SignIn() {
  const { signIn } = useSession()
  const config = useConfig()
  const { busy, error, run } = useAction()
  const enter = (username: string, password: string) => run(() => signIn('auth/login', { username, password }))
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    enter(String(form.get('username')), String(form.get('password')))
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center gap-5 px-5 py-10">
      <Kolam points={row(3)} gap={56} dot="var(--color-brand)" you={2} width={3.5} dotSize={6} className="[&_.kolam-line]:stroke-peacock" />
      <div><h1>CareQueue staff</h1><p className="text-muted">Sign in to run your clinic’s queues.</p></div>
      {config?.demo && (
        <Panel title="Try the demo">
          <Button disabled={busy} onClick={() => enter('reception', DEMO_PASSWORD)}>Continue as Reception</Button>
          <div className="grid grid-cols-2 gap-3">
            <Button look="secondary" disabled={busy} onClick={() => enter('doctor.a', DEMO_PASSWORD)}>Doctor A</Button>
            <Button look="secondary" disabled={busy} onClick={() => enter('admin', DEMO_PASSWORD)}>Admin</Button>
          </div>
          <p className="text-sm text-muted">Every person and visit here is made up.</p>
        </Panel>
      )}
      <Panel>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 font-bold">Username
            <input name="username" className="field" autoComplete="username" required /></label>
          <label className="flex flex-col gap-2 font-bold">Password
            <input name="password" type="password" className="field" autoComplete="current-password" required /></label>
          <Problem code={error} />
          <Button type="submit" look={config?.demo ? 'secondary' : 'primary'} disabled={busy}>Sign in</Button>
        </form>
      </Panel>
    </main>
  )
}

function Shell() {
  const { user, signOut, online } = useSession()
  const overview = useLoad<Overview>(user ? 'staff/overview' : null).data
  useEffect(() => {
    if (user && user.role === 'patient') signOut()
  }, [user, signOut])
  if (!user) return <SignIn />
  if (!overview) return null
  const role = user.role
  const requests = overview.moves + overview.helps
  const links: [string, string, boolean][] = [
    ['/staff', role === 'doctor' ? 'My patients' : 'Queues', true],
    ['/staff/desk', 'Check-in', role === 'reception'],
    ['/staff/requests', requests ? `Requests (${requests})` : 'Requests', role === 'reception'],
    ['/staff/report', 'Overview', role !== 'doctor'],
    ['/staff/admin', 'Admin', role === 'admin'],
  ]
  return (
    <div className="flex min-h-dvh flex-col text-[1.0625rem]">
      <header className="flex flex-wrap items-center gap-x-7 gap-y-2 bg-peacock px-4 py-3 text-white sm:px-8">
        <span className="flex items-center gap-3"><Kolam points={row(2)} gap={24} width={2.5} dotSize={3.5} you={1} /><strong className="text-[1.4375rem]">CareQueue</strong></span>
        <nav aria-label="Staff" className="flex flex-1 flex-wrap gap-x-6">
          {links.filter((l) => l[2]).map(([to, text]) => (
            <NavLink key={to} to={to} end={to === '/staff'} className={({ isActive }) =>
              `flex min-h-11 items-center border-b-[3px] focus-visible:outline-white focus-visible:shadow-none ${isActive ? 'border-turmeric font-bold' : 'border-transparent'}`}>
              {text}
            </NavLink>
          ))}
        </nav>
        <span>{user.hospital.name}, {clockTime(overview.now)}</span>
        <button type="button" onClick={signOut} className="min-h-11 font-bold underline underline-offset-4 focus-visible:outline-white focus-visible:shadow-none">Sign out</button>
      </header>
      {!online && <p role="status" className="bg-warn-soft px-8 py-3 font-bold text-warn">Connection lost. Trying again. This page may be out of date.</p>}
      <Routes>
        <Route index element={<Queues overview={overview} />} />
        <Route path="delay/:doctorId" element={<DelayNotice />} />
        <Route path="desk" element={<Desk overview={overview} />} />
        <Route path="requests" element={<Requests />} />
        <Route path="report" element={<Report />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/staff" replace />} />
      </Routes>
    </div>
  )
}

export default function StaffApp() {
  useEffect(() => {
    document.documentElement.lang = 'en'
  }, [])
  return <SessionProvider area="staff"><Shell /></SessionProvider>
}
