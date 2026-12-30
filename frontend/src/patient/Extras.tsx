import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useConfig } from '../lib/config'
import { setLanguage } from '../lib/i18n'
import { setPrefs, speak, usePrefs, type Prefs } from '../lib/prefs'
import { useAction, useLoad, useSession } from '../lib/session'
import { today } from '../lib/time'
import type { VisitBrief } from '../lib/types'
import { Button, Card, ErrorNote, LinkButton, Note, Radios } from '../ui'
import { Kolam } from '../ui/Kolam'
import { diamond } from '../ui/kolamLines'
import { prefersFlat, setFlat } from '../ui/Kolam3D'
import { Screen } from './PatientApp'
import { doctorAndRoom, named, when } from './words'

/** Opened from the visit, or by the QR code at the door (/checkin?code=...). */
export function CheckIn() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [query] = useSearchParams()
  const { api } = useSession()
  const go = useNavigate()
  const config = useConfig()
  const visits = useLoad<VisitBrief[]>('my/visits').data
  const { busy, error, run } = useAction()
  const [code, setCode] = useState(query.get('code') ?? '')
  if (!visits || !config) return <Screen title={t('checkin.bar')} back="/">{null}</Screen>
  const ready = visits.filter((v) => v.status === 'booked' && v.date === today(config.now))
  const visit = ready.find((v) => (id ? String(v.id) === id : true))
  if (!visit) return <Screen title={t('checkin.bar')} back="/"><Note icon="clock" title={t('checkin.none')} /></Screen>
  const submit = (event: FormEvent) => {
    event.preventDefault()
    run(async () => {
      await api('POST', `my/visits/${visit.id}/check-in`, { code })
      go(`/visit/${visit.id}`, { replace: true })
    })
  }
  return (
    <Screen title={t('checkin.bar')} back={`/visit/${visit.id}`}>
      <div className="flex flex-col gap-1">
        <h1>{t('checkin.title')}</h1>
        <p className="text-muted">{t('checkin.intro', { doctor: named(visit.doctor) })}</p>
      </div>
      <Card>
        <strong>{when(visit.date, visit.slot)}</strong>
        <p className="text-sm text-muted">{doctorAndRoom(visit.doctor)}. {t('token', { token: visit.token })}</p>
      </Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p>{t('checkin.scan')}</p>
        <label className="flex flex-col gap-2 font-bold">{t('checkin.code')}
          <input className="field uppercase" value={code} onChange={(e) => setCode(e.target.value)} required
            autoCapitalize="characters" autoComplete="off" />
        </label>
        {config.checkin_code && <p className="text-sm text-muted">{t('checkin.demo', { code: config.checkin_code })}</p>}
        <ErrorNote code={error} />
        <Button type="submit" disabled={busy || !code.trim()}>{t('checkin.submit')}</Button>
      </form>
    </Screen>
  )
}

export function Feedback() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { api } = useSession()
  const { busy, error, run } = useAction()
  const [knew, setKnew] = useState<'yes' | 'partly' | 'no' | ''>('')
  const [inTime, setInTime] = useState<'yes' | 'no' | 'no_limit' | ''>('')
  const [comment, setComment] = useState('')
  const [sent, setSent] = useState(false)
  if (sent)
    return (
      <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col gap-7 bg-peacock px-6 py-8 text-white lg:max-w-none lg:items-center lg:pb-20">
        <div role="status" className="flex flex-1 flex-col justify-center gap-7">
          <Kolam points={diamond(3)} gap={66} dot="var(--color-turmeric)" dotSize={7} />
          <div><h1 className="max-lg:!text-[2.625rem] max-lg:!leading-[1.03]">{t('feedback.thanks')}</h1><p className="pt-2">{t('feedback.thanksText')}</p></div>
        </div>
        <LinkButton look="secondary" to="/">{t('done.home')}</LinkButton>
      </main>
    )
  const send = () => run(async () => {
    await api('POST', `my/visits/${id}/feedback`, { knew_wait: knew, in_time: inTime, comment })
    setSent(true)
  })
  return (
    <Screen title={t('feedback.bar')} back={`/visit/${id}`} footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy || !knew || !inTime} onClick={send}>{t('feedback.send')}</Button>
        <LinkButton look="quiet" to="/">{t('feedback.skip')}</LinkButton>
      </>
    }>
      <div className="flex flex-col gap-1">
        <h1>{t('feedback.title')}</h1><p className="text-muted">{t('feedback.intro')}</p>
      </div>
      <Card className="!gap-5">
        <Radios name="knew" label={t('feedback.knew')} value={knew} onChange={setKnew}
          choices={[['yes', t('feedback.yes')], ['partly', t('feedback.partly')], ['no', t('feedback.no')]]} />
        <Radios name="time" label={t('feedback.inTime')} value={inTime} onChange={setInTime}
          choices={[['yes', t('feedback.inYes')], ['no', t('feedback.inNo')], ['no_limit', t('feedback.noLimit')]]} />
        <label className="flex flex-col gap-2 font-bold">{t('feedback.comment')}
          <span className="text-sm font-medium text-muted">{t('feedback.commentHint')}</span>
          <textarea rows={3} maxLength={500} className="field" value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
      </Card>
    </Screen>
  )
}

export function Settings() {
  const { t, i18n } = useTranslation()
  const { api, setUser, signOut } = useSession()
  const prefs = usePrefs()
  const [voiceNote, setVoiceNote] = useState('')
  const [solid, setSolid] = useState(!prefersFlat())
  const change = (language: 'en' | 'ta') => {
    setLanguage(language)
    api<never>('PATCH', 'me', { language }).then(setUser).catch(() => {})
  }
  const toggle = (key: keyof Prefs, title: string, text: string) => (
    <label className="flex min-h-16 items-center gap-4">
      <span className="flex-1"><strong>{title}</strong><br /><span className="text-sm text-muted">{text}</span></span>
      <input type="checkbox" checked={prefs[key]} onChange={(e) => {
        setPrefs({ [key]: e.target.checked })
        if (key === 'voice')
          setVoiceNote(!e.target.checked ? '' : speak(t('settings.test'), i18n.language) ? t('settings.test') : t('settings.noVoice'))
      }} />
    </label>
  )
  return (
    <Screen title={t('home.settings')} back="/">
      <Card>
        <h2>{t('settings.language')}</h2>
        <div className="grid grid-cols-2 gap-3">
          {([['en', 'English'], ['ta', 'தமிழ்']] as const).map(([key, name]) => (
            <button key={key} type="button" lang={key} aria-pressed={i18n.language === key} onClick={() => change(key)}
              className={`min-h-[52px] rounded-xl border-[1.5px] font-bold ${i18n.language === key ? 'border-brand bg-brand text-white' : 'border-control bg-white'}`}>
              {name}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">{t('settings.both')}</p>
      </Card>
      <Card>
        <h2>{t('settings.easier')}</h2>
        {toggle('large', t('settings.large'), t('settings.largeText'))}
        {toggle('voice', t('settings.voice'), t('settings.voiceText'))}
        {voiceNote && <p role="status" className="text-sm font-bold">{voiceNote}</p>}
        {toggle('vibrate', t('settings.vibrate'), t('settings.vibrateText'))}
        <label className="flex min-h-16 items-center gap-4">
          <span className="flex-1"><strong>{t('settings.solid')}</strong><br /><span className="text-sm text-muted">{t('settings.solidText')}</span></span>
          <input type="checkbox" checked={solid} onChange={(e) => { setSolid(e.target.checked); setFlat(!e.target.checked) }} />
        </label>
      </Card>
      <Button look="secondary" onClick={signOut}>{t('signOut')}</Button>
    </Screen>
  )
}
