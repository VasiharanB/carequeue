import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useConfig } from '../lib/config'
import { setLanguage } from '../lib/i18n'
import { setPrefs, speak, usePrefs, type Prefs } from '../lib/prefs'
import { useAction, useLoad, useSession } from '../lib/session'
import { today } from '../lib/time'
import type { VisitBrief } from '../lib/types'
import { Button, Card, ErrorNote, Icon, LinkButton, Note, Radios } from '../ui'
import { Band, Screen } from './Site'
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
  if (!visits || !config) return <Screen title={t('checkin.bar')}>{null}</Screen>
  const ready = visits.filter((v) => v.status === 'booked' && v.date === today(config.now))
  const visit = ready.find((v) => (id ? String(v.id) === id : true))
  if (!visit) return (
    <Screen title={t('checkin.bar')} narrow band={<Band narrow title={t('checkin.bar')} crumbs={[[t('nav.home'), '/'], [t('checkin.bar')]]} />}>
      <Note icon="clock" title={t('checkin.none')} />
      <LinkButton look="secondary" to="/visit" className="sm:self-start">{t('home.yourVisits')}</LinkButton>
    </Screen>
  )
  const submit = (event: FormEvent) => {
    event.preventDefault()
    run(async () => {
      await api('POST', `my/visits/${visit.id}/check-in`, { code })
      go(`/visit/${visit.id}`, { replace: true })
    })
  }
  return (
    <Screen title={t('checkin.bar')} narrow band={<Band narrow title={t('checkin.title')} crumbs={[[t('turn.bar'), `/visit/${visit.id}`], [t('checkin.bar')]]}><p>{t('checkin.intro', { doctor: named(visit.doctor) })}</p></Band>}>
      <Card>
        <strong>{when(visit.date, visit.slot)}</strong>
        <p className="text-sm text-muted">{doctorAndRoom(visit.doctor)}. {t('token', { token: visit.token })}</p>
      </Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-4 rounded-card bg-brand-dark px-5 py-8 text-center text-white">
          <Icon name="scan" size={72} /><p className="max-w-[26em]">{t('checkin.scan')}</p>
        </div>
        <label className="flex flex-col gap-2 font-semibold">{t('checkin.code')}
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
      <Screen title={t('feedback.bar')} narrow footer={<LinkButton to="/">{t('done.home')}</LinkButton>}
        band={<Band narrow live="alert" tone="good" icon="tick" title={t('feedback.thanks')}><p>{t('feedback.thanksText')}</p></Band>} />
    )
  const send = () => run(async () => {
    await api('POST', `my/visits/${id}/feedback`, { knew_wait: knew, in_time: inTime, comment })
    setSent(true)
  })
  return (
    <Screen title={t('feedback.bar')} narrow band={<Band narrow title={t('feedback.title')} crumbs={[[t('turn.bar'), `/visit/${id}`], [t('feedback.bar')]]}><p>{t('feedback.intro')}</p></Band>} footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy || !knew || !inTime} onClick={send}>{t('feedback.send')}</Button>
        <LinkButton look="quiet" to="/">{t('feedback.skip')}</LinkButton>
      </>
    }>
      <div className="flex flex-col gap-6">
        <Radios name="knew" label={t('feedback.knew')} value={knew} onChange={setKnew}
          choices={[['yes', t('feedback.yes')], ['partly', t('feedback.partly')], ['no', t('feedback.no')]]} />
        <Radios name="time" label={t('feedback.inTime')} value={inTime} onChange={setInTime}
          choices={[['yes', t('feedback.inYes')], ['no', t('feedback.inNo')], ['no_limit', t('feedback.noLimit')]]} />
        <label className="flex flex-col gap-2 font-semibold">{t('feedback.comment')}
          <span className="text-sm font-normal text-muted">{t('feedback.commentHint')}</span>
          <textarea rows={3} maxLength={500} className="field" value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
      </div>
    </Screen>
  )
}

export function Settings() {
  const { t, i18n } = useTranslation()
  const { api, setUser, signOut } = useSession()
  const prefs = usePrefs()
  const [voiceNote, setVoiceNote] = useState('')
  const change = (language: 'en' | 'ta') => {
    setLanguage(language)
    api<never>('PATCH', 'me', { language }).then(setUser).catch(() => {})
  }
  const toggle = (key: keyof Prefs, title: string, text: string) => (
    <label className="flex min-h-16 items-center gap-4">
      <span className="min-w-0 flex-1"><strong>{title}</strong><br /><span className="text-sm text-muted">{text}</span></span>
      <input type="checkbox" role="switch" className="switch" checked={prefs[key]} onChange={(e) => {
        setPrefs({ [key]: e.target.checked })
        if (key === 'voice')
          setVoiceNote(!e.target.checked ? '' : speak(t('settings.test'), i18n.language) ? t('settings.test') : t('settings.noVoice'))
      }} />
    </label>
  )
  return (
    <Screen title={t('home.settings')} narrow band={<Band narrow title={t('home.settings')} crumbs={[[t('nav.home'), '/'], [t('nav.settings')]]} />}>
      <Card>
        <Radios name="language" row value={i18n.language as 'en' | 'ta'} onChange={change}
          label={<span className="text-lg">{t('settings.language')}</span>} choices={[['en', 'English', 'en'], ['ta', 'தமிழ்', 'ta']]} />
        <p className="text-sm text-muted">{t('settings.both')}</p>
      </Card>
      <Card>
        <h2>{t('settings.easier')}</h2>
        {toggle('large', t('settings.large'), t('settings.largeText'))}
        {toggle('voice', t('settings.voice'), t('settings.voiceText'))}
        {voiceNote && <p role="status" className="text-sm font-semibold">{voiceNote}</p>}
        {toggle('vibrate', t('settings.vibrate'), t('settings.vibrateText'))}
      </Card>
      <Button look="secondary" className="lg:self-start" onClick={signOut}>{t('signOut')}</Button>
    </Screen>
  )
}
