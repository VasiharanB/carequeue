import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { DEMO_PASSWORD, useConfig } from '../lib/config'
import { finishGoogle, startGoogle } from '../lib/google'
import i18n from '../lib/i18n'
import { useAction, useSession } from '../lib/session'
import type { User } from '../lib/types'
import { Button, Card, ErrorNote, Icon } from '../ui'
import { Band, Screen } from './Site'

/** Google's own mark, in its own colours, as its rules ask. */
const GoogleMark = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" className="flex-none">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 7.2-10.4 7.2-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-8-6.2C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.2z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
  </svg>
)

/** Also used inside the booking page, so what was chosen there is not lost. */
export function SignInForm({ staff = false }: { staff?: boolean }) {
  const { t } = useTranslation()
  const { signIn } = useSession()
  const config = useConfig()
  const go = useNavigate()
  const at = useLocation()
  const { busy, error, run, setError } = useAction()
  const [wantsNew, setWantsNew] = useState(false)
  const creating = wantsNew && !staff
  if (!config) return <p>{t('loading')}</p>
  // Whoever signs in lands on their own side, whichever choice was open.
  const enter = (work: () => Promise<User>) => run(async () => { if ((await work()).role !== 'patient') go('/staff') })
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const typed = String(form.get('username')).trim()
    const username = staff ? typed : typed.replace(/\s/g, '')
    const password = form.get('password')
    enter(() =>
      creating
        ? signIn('auth/register', { name: form.get('name'), phone: username, password, language: i18n.language })
        : signIn('auth/login', { username, password }),
    )
  }
  const to = at.pathname === '/signin' ? (at.state as { to?: string } | null)?.to ?? '/' : at.pathname + at.search
  return (
    <div className="flex flex-col gap-4">
      {config.demo && !staff && (
        <>
          <Button disabled={busy} onClick={() => enter(() => signIn('auth/login', { username: 'patient', password: DEMO_PASSWORD }))}>
            {t('signIn.demo', { name: 'Kavya S.' })}
          </Button>
          <p className="text-sm text-muted">{t(config.public ? 'signIn.publicNote' : 'signIn.demoNote')}</p>
        </>
      )}
      {config.public ? <ErrorNote code={error} /> : (
        <>
          <form key={String(staff)} onSubmit={submit} className={`flex flex-col gap-4 ${config.demo && !staff ? 'border-t border-line pt-5' : ''}`}>
            {creating && !config.demo && <p className="rounded-card bg-brand-soft p-4 text-sm">{t('signIn.projectNote')}</p>}
            {creating && (
              <label className="flex flex-col gap-2 font-semibold">{t('signIn.name')}
                <input name="name" autoComplete="name" required maxLength={80} className="field" />
              </label>
            )}
            <label className="flex flex-col gap-2 font-semibold">{t(staff ? 'signIn.username' : 'signIn.phone')}
              <input name="username" type={staff ? 'text' : 'tel'} autoCapitalize="none" autoComplete="username" required className="field" />
            </label>
            <label className="flex flex-col gap-2 font-semibold">{t('signIn.password')}
              {creating && <span className="text-sm font-normal text-muted">{t('signIn.passwordHint')}</span>}
              <input name="password" type="password" required minLength={creating ? 8 : 1} className="field"
                autoComplete={creating ? 'new-password' : 'current-password'} />
            </label>
            <ErrorNote code={error} />
            <Button type="submit" look={config.demo && !staff ? 'secondary' : 'primary'} disabled={busy}>
              {creating ? t('signIn.create') : t('signIn.submit')}
            </Button>
          </form>
          {config.google && (
            <>
              <p className="flex items-center gap-4 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{t('signIn.or')}</p>
              <Button look="secondary" className="gap-3" disabled={busy} onClick={() => run(() => startGoogle(staff, to, i18n.language))}>
                <GoogleMark />{t('signIn.google')}</Button>
              <p className="text-center text-sm text-muted">{t(staff ? 'signIn.googleStaff' : 'signIn.googleNote')}</p>
            </>
          )}
          {!staff && (
            <Button look="quiet" onClick={() => { setWantsNew(!wantsNew); setError(null) }}>
              {creating ? t('signIn.toSignIn') : t('signIn.toCreate')}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

/** The one sign-in page for everyone. It also stands in for a page that belongs to one person. */
export function SignIn() {
  const { t } = useTranslation()
  const { user, api, enter } = useSession()
  const config = useConfig()
  const at = useLocation()
  const go = useNavigate()
  const alone = at.pathname === '/signin'
  const [staff, setStaff] = useState(() => alone && new URLSearchParams(at.search).get('as') === 'staff')
  const { error, run, setError } = useAction()
  const used = useRef('')
  const [refused, setRefused] = useState('')
  const [target, setTarget] = useState((at.state as { to?: string } | null)?.to ?? '/')

  // Google sends people back here with a code, or with the reason it did not work.
  useEffect(() => {
    if (!alone || !at.hash || used.current === at.hash) return
    used.current = at.hash
    const back = new URLSearchParams(at.hash.slice(1))
    const code = back.get('code')
    if (!code) {
      if (back.get('error') === 'google_not_staff') setStaff(true)
      setRefused(back.get('address') ?? '')
      return setError(back.get('error'))
    }
    void run(async () => {
      const reply = await finishGoogle(api, code)
      setTarget(reply.to)
      if (enter(reply).role !== 'patient') go('/staff', { replace: true })
    })
  }, [alone, at.hash, api, enter, go, run, setError])

  if (alone && user) return <Navigate to={target} replace />
  const tab = (value: boolean, name: string, icon: 'person' | 'doctor') => (
    <button type="button" aria-pressed={staff === value} onClick={() => { setStaff(value); setError(null) }}
      className={`flex min-h-[52px] items-center justify-center gap-2 rounded-control px-1 leading-tight font-semibold ${staff === value ? 'bg-white text-brand shadow-card' : 'text-muted hover:text-ink'}`}>
      <span className="max-sm:hidden"><Icon name={icon} size={20} /></span>{name}</button>
  )
  return (
    <Screen title={t('signIn.title')} narrow band={<Band narrow title={t('signIn.title')} crumbs={[[t('nav.home'), '/'], [t('signIn.title')]]}><p>{t(staff ? 'signIn.leadStaff' : 'signIn.lead')}</p></Band>}>
      <Card className="!gap-5">
        {!config?.public && (
          <div role="group" aria-label={t('signIn.who')} className="grid grid-cols-2 gap-1 rounded-card bg-neutral-soft p-1">
            {tab(false, t('signIn.patient'), 'person')}{tab(true, t('signIn.staff'), 'doctor')}
          </div>
        )}
        <ErrorNote code={error} />
        {error === 'google_not_staff' && refused && <p className="text-sm break-words">{t('signIn.chosen', { address: refused })}</p>}
        <SignInForm staff={staff} />
      </Card>
      {alone && <Link to="/" className="flex min-h-11 items-center justify-center gap-2 font-semibold text-brand hover:text-brand-dark">{t('signIn.look')}<Icon name="arrow" size={19} /></Link>}
      {config?.public && (
        <section className="flex flex-col gap-3 rounded-card bg-brand-soft p-5 lg:p-7">
          <h2>{t('signIn.staffTitle')}</h2>
          <p>{t('signIn.staffText')}</p>
          <div className="flex flex-col items-start gap-1">
            {([['/staff', t('signIn.staffOpen')], ['/demo', t('signIn.both')]] as const).map(([to, name]) => (
              <Link key={to} to={to} className={`min-h-11 items-center gap-2 font-semibold text-brand hover:text-brand-dark ${to === '/demo' ? 'hidden lg:inline-flex' : 'inline-flex'}`}>{name}<Icon name="arrow" size={19} /></Link>
            ))}
          </div>
        </section>
      )}
    </Screen>
  )
}
