import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '../lib/i18n'
import { DEMO_PASSWORD, useConfig } from '../lib/config'
import { useAction, useSession } from '../lib/session'
import { Button, Card, ErrorNote, LinkButton } from '../ui'
import { useWide } from '../lib/wide'
import { Screen, Welcome } from './PatientApp'

export function SignIn() {
  const { t } = useTranslation()
  const { signIn } = useSession()
  const config = useConfig()
  const { busy, error, run, setError } = useAction()
  const [creating, setCreating] = useState(false)
  const wide = useWide()
  const demo = config?.demo && (
    <>
      <Button disabled={busy} onClick={() => run(() => signIn('auth/login', { username: 'patient', password: DEMO_PASSWORD }))}>
        {t('signIn.demo', { name: 'Kavya S.' })}
      </Button>
      <p className="text-sm text-muted">{t(config.public ? 'signIn.publicNote' : 'signIn.demoNote')}</p>
    </>
  )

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
    <Screen title="CareQueue" hero={<Welcome>{wide && demo && <div className="flex flex-col items-start gap-3 pt-2">{demo}</div>}</Welcome>}>
      {demo && !wide && <Card>{demo}</Card>}
      {config?.public && error && <ErrorNote code={error} />}
      {config?.public ? (
        <Card className="lg:max-w-[720px]">
          <h2>{t('signIn.staffTitle')}</h2>
          <p>{t('signIn.staffText')}</p>
          <div className="flex flex-col gap-3 lg:flex-row">
            <LinkButton look="secondary" to="/staff">{t('signIn.staffOpen')}</LinkButton>
            {wide && <LinkButton look="secondary" to="/demo">{t('signIn.both')}</LinkButton>}
          </div>
        </Card>
      ) : config && <Card className="lg:w-[560px]">
        <form onSubmit={submit} className="flex flex-col gap-4">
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
          <Button type="submit" look={config?.demo ? 'secondary' : 'primary'} disabled={busy}>
            {creating ? t('signIn.create') : t('signIn.submit')}
          </Button>
        </form>
        <Button look="quiet" onClick={() => { setCreating(!creating); setError(null) }}>
          {creating ? t('signIn.toSignIn') : t('signIn.toCreate')}
        </Button>
      </Card>}
    </Screen>
  )
}
