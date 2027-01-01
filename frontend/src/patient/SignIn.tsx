import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import i18n from '../lib/i18n'
import { DEMO_PASSWORD, useConfig } from '../lib/config'
import { useAction, useSession } from '../lib/session'
import { Button, Card, ErrorNote, Icon } from '../ui'
import { Band, Screen } from './Site'

/** Also used inside the booking page, so what was chosen there is not lost. */
export function SignInForm() {
  const { t } = useTranslation()
  const { signIn } = useSession()
  const config = useConfig()
  const { busy, error, run, setError } = useAction()
  const [creating, setCreating] = useState(false)
  if (!config) return null
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const phone = String(form.get('phone')).replace(/\s/g, '')
    const password = form.get('password')
    run(() =>
      creating
        ? signIn('auth/register', { name: form.get('name'), phone, password, language: i18n.language })
        : signIn('auth/login', { username: phone, password }),
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {config.demo && (
        <>
          <Button disabled={busy} onClick={() => run(() => signIn('auth/login', { username: 'patient', password: DEMO_PASSWORD }))}>
            {t('signIn.demo', { name: 'Kavya S.' })}
          </Button>
          <p className="text-sm text-muted">{t(config.public ? 'signIn.publicNote' : 'signIn.demoNote')}</p>
        </>
      )}
      {config.public ? <ErrorNote code={error} /> : (
        <>
          <form onSubmit={submit} className={`flex flex-col gap-4 ${config.demo ? 'border-t border-line pt-5' : ''}`}>
            {creating && !config.demo && <p className="rounded-card bg-brand-soft p-4 text-sm">{t('signIn.projectNote')}</p>}
            {creating && (
              <label className="flex flex-col gap-2 font-semibold">{t('signIn.name')}
                <input name="name" autoComplete="name" required maxLength={80} className="field" />
              </label>
            )}
            <label className="flex flex-col gap-2 font-semibold">{t('signIn.phone')}
              <input name="phone" type="tel" autoComplete="username" required className="field" />
            </label>
            <label className="flex flex-col gap-2 font-semibold">{t('signIn.password')}
              {creating && <span className="text-sm font-normal text-muted">{t('signIn.passwordHint')}</span>}
              <input name="password" type="password" required minLength={creating ? 8 : 1} className="field"
                autoComplete={creating ? 'new-password' : 'current-password'} />
            </label>
            <ErrorNote code={error} />
            <Button type="submit" look={config.demo ? 'secondary' : 'primary'} disabled={busy}>
              {creating ? t('signIn.create') : t('signIn.submit')}
            </Button>
          </form>
          <Button look="quiet" onClick={() => { setCreating(!creating); setError(null) }}>
            {creating ? t('signIn.toSignIn') : t('signIn.toCreate')}
          </Button>
        </>
      )}
    </div>
  )
}

/** Shown in place of a page that belongs to one person. Signing in opens that page. */
export function SignIn() {
  const { t } = useTranslation()
  const config = useConfig()
  return (
    <Screen title={t('signIn.title')} narrow band={<Band narrow title={t('signIn.title')} crumbs={[[t('nav.home'), '/'], [t('signIn.title')]]}><p>{t('signIn.lead')}</p></Band>}>
      <>
        <Card><SignInForm /></Card>
        {config?.public && (
          <section className="flex flex-col gap-3 rounded-card bg-brand-soft p-5 lg:p-7">
            <h2>{t('signIn.staffTitle')}</h2>
            <p>{t('signIn.staffText')}</p>
            <div className="flex flex-col items-start gap-1">
              {([['/staff', t('signIn.staffOpen')], ['/demo', t('signIn.both')]] as const).map(([to, name]) => (
                <Link key={to} to={to} className={`min-h-11 items-center gap-2 font-semibold text-brand underline-offset-4 hover:underline ${to === '/demo' ? 'hidden lg:inline-flex' : 'inline-flex'}`}>{name}<Icon name="arrow" size={19} /></Link>
              ))}
            </div>
          </section>
        )}
      </>
    </Screen>
  )
}
