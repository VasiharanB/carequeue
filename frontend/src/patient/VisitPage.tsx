import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { speak, usePrefs } from '../lib/prefs'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockRange, clockTime } from '../lib/time'
import type { Notice, Visit } from '../lib/types'
import { useWide } from '../lib/wide'
import { Banner, Button, Card, Chip, ErrorNote, FitChip, Icon, LinkButton, Note, NowCard, Steps } from '../ui'
import { QueueLine } from '../ui/QueueLine'
import { Timeline } from '../ui/Timeline'
import { OptionCards } from './Options'
import { Screen } from './PatientApp'
import { clashText, doctorAndRoom, labelled, lanesOf, limitsOf, named, when } from './words'

type Act = (path: string, body?: unknown) => Promise<boolean>
interface Props { visit: Visit; act: Act; busy: boolean; error: string | null }

export function YourDay({ visit }: { visit: Visit }) {
  const { t } = useTranslation()
  const limits = limitsOf(visit)
  const plain = !limits.length && !visit.commitments.length
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>{t('day.title')}</h2>
        {!plain && (visit.conflicts.length
          ? <Chip tone="warn">{t('day.overlap')}</Chip>
          : visit.estimate && <Chip tone="good">{t('day.fits')}</Chip>)}
      </div>
      <Timeline lanes={lanesOf(visit)} limits={limits} />
      {visit.conflicts.map((c) => <p key={c.kind + c.time}><strong>{clashText(c)}</strong></p>)}
      {visit.conflicts.length > 0 && !visit.move?.status.startsWith('waiting') && !visit.help &&
        <LinkButton look="quiet" size="desk" className="self-start !px-0" to={`/visit/${visit.id}/options#explain`}>{t('explain.ask')}</LinkButton>}
      <p className="text-sm text-muted">{t('estimates')}</p>
      <LinkButton look="quiet" size="desk" className="self-start !px-0" to={`/visit/${visit.id}/time`}>{plain ? t('day.add') : t('day.change')}</LinkButton>
    </Card>
  )
}

/** The queue in words first, then as a picture. */
function TurnHeading({ visit }: { visit: Visit }) {
  const { t } = useTranslation()
  const e = visit.estimate
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex flex-col gap-1.5 max-lg:order-2">
        <h1 aria-live="polite" className="display">{t('turn.ahead', { count: e?.ahead ?? 0 })}</h1>
        <p className="text-muted lg:text-lg">{doctorAndRoom(visit.doctor)}. {e && `${t('turn.likely', { range: clockRange(e.start_low, e.start_high) })}.`}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="contents lg:hidden"><Chip tone="brand">{t('token', { token: visit.token })}</Chip></span>
        <Chip>{t('turn.updated', { time: clockTime(visit.now) })}</Chip>
      </div>
    </div>
  )
}

function QueueCard({ visit }: { visit: Visit }) {
  const { t } = useTranslation()
  const inside = visit.track.find((x) => x.state === 'in_room' || x.state === 'called')
  return (
    <Card className="!gap-5">
      <h2>{t('turn.place')}</h2>
      <QueueLine ahead={visit.estimate?.ahead ?? 0} token={visit.token} room={t('room', { room: visit.doctor.room })} />
      <p className="text-muted">{inside && `${t('turn.inside', { token: inside.token })}. `}{t('turn.yourToken', { token: visit.token })}</p>
    </Card>
  )
}

/** The delay in one banner: how late, what the time was, and what it is likely to be now. */
function DelayBanner({ visit, notice }: { visit: Visit; notice: Notice }) {
  const { t, i18n } = useTranslation()
  const p = notice.params as { was_low?: string; was_high?: string; minutes: number }
  const second = i18n.language === 'ta' ? 'en' : 'ta'
  const title = (lng: string) =>
    i18n.getFixedT(lng)('delay.title', { doctor: lng === 'ta' ? visit.doctor.name_ta || visit.doctor.name : visit.doctor.name, minutes: p.minutes })
  return (
    <Banner tone="warn" icon="clock" live title={title(i18n.language)}>
      <p lang={second}>{title(second)}</p>
      <p>{p.was_low && p.was_high && `${t('delay.was', { range: clockRange(p.was_low, p.was_high) })}. `}
        {visit.estimate && `${t('delay.now', { range: clockRange(visit.estimate.start_low, visit.estimate.start_high) })}. `}
        {t('turn.updated', { time: clockTime(notice.created_at) })}.</p>
    </Banner>
  )
}

/** On a phone the choices are the next page. A website has room for them here. */
function DelayWarning({ visit, notice, act, busy, reload }: Props & { notice: Notice; reload: () => void }) {
  const { t, i18n } = useTranslation()
  const wide = useWide()
  const p = notice.params as { message_en: string; message_ta: string }
  const first = i18n.language === 'ta' ? 'ta' : 'en'
  const second = first === 'ta' ? 'en' : 'ta'
  const text = { en: p.message_en, ta: p.message_ta }
  const unknown = !limitsOf(visit).length && !visit.commitments.length
  const changes = (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>{t('delay.changes')}</h2>
        {!unknown && <FitChip conflicts={visit.conflicts} />}
      </div>
      <Timeline lanes={lanesOf(visit)} limits={limitsOf(visit)} />
      {visit.conflicts.map((c) => <p key={c.kind + c.time}><strong>{clashText(c)}</strong></p>)}
      {!visit.conflicts.length && !unknown && <p><strong>{t('delay.fits')}</strong></p>}
      {!wide && visit.conflicts.length > 0 && <LinkButton look="quiet" size="desk" className="self-start !px-0" to={`/visit/${visit.id}/options#explain`}>{t('explain.ask')}</LinkButton>}
      {unknown && <>
        <p>{t('delay.noLimits')}</p>
        <LinkButton look="quiet" size="desk" className="self-start !px-0" to={`/visit/${visit.id}/time`}>{t('day.add')}</LinkButton>
      </>}
    </Card>
  )
  const safe = <Note tone="good" icon="check" title={t('delay.safe')}>{t('delay.safeText', { token: visit.token })}</Note>
  const message = (
    <Card>
      <h2>{t('delay.message')}</h2>
      <p lang={first}>{text[first]}</p><p lang={second} className="text-muted">{text[second]}</p>
    </Card>
  )
  if (wide)
    return (
      <Screen title={t('turn.bar')}>
        <DelayBanner visit={visit} notice={notice} />
        <div className="grid grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] items-start gap-6">{changes}<div className="flex flex-col gap-6">{safe}{message}</div></div>
        <h2 className="section pt-2">{t('options.title')}</h2>
        <OptionCards visit={visit} done={reload} />
      </Screen>
    )
  return (
    <Screen title={t('turn.bar')} footer={
      <>
        <LinkButton to={`/visit/${visit.id}/options`}>{t('turn.options')}</LinkButton>
        <Button look="secondary" disabled={busy} onClick={() => act('read')}>{t('delay.keep')}</Button>
      </>
    }>
      <DelayBanner visit={visit} notice={notice} />
      {changes}{safe}{message}
    </Screen>
  )
}

function YourTurn({ visit }: { visit: Visit }) {
  const { t, i18n } = useTranslation()
  const other = i18n.language === 'ta' ? 'en' : 'ta'
  const say = i18n.getFixedT(other)
  return (
    <Screen title={t('turn.bar')} narrow>
      <div role="alert" className="flex flex-col items-center gap-3 rounded-card bg-brand px-5 py-10 text-center text-white lg:py-16">
        <Icon name="door" size={64} />
        <p className="text-lg font-semibold">{t('now.title')}</p>
        {/* Tamil words are longer, so they start smaller to fit a small phone. */}
        <h1 className={`display ${other === 'en' ? '!text-[clamp(1.5rem,9.5vw,3.75rem)]' : '!text-[clamp(2.75rem,13vw,4.5rem)]'}`}>{t('now.go', { room: visit.doctor.room })}</h1>
        <p>{t('now.ready', { doctor: named(visit.doctor) })} <strong>{t('turn.yourToken', { token: visit.token })}</strong></p>
        <p lang={other}>{say('now.title')}. {say('now.go', { room: visit.doctor.room })}.</p>
      </div>
      <Note icon="bell" title={t('now.lost')}>{t('now.lostText')}</Note>
    </Screen>
  )
}

/** Staff are working on it: a calm teal heading inside a card. */
const Working = ({ title }: { title: string }) => (
  <div className="-mx-5 -mt-5 flex items-center gap-3 rounded-t-card bg-brand-tint p-5 lg:-mx-7 lg:-mt-7 lg:px-7">
    <span className="text-brand"><Icon name="clock" /></span><h2>{title}</h2>
  </div>
)

function MoveStatus({ visit, act, busy }: Props) {
  const { t } = useTranslation()
  const m = visit.move!
  const to = when(m.to_date, m.to_slot)
  const answer = (decision: string) => act('move/answer', { decision })
  if (m.status === 'waiting_patient')
    return (
      <Card className="ring-2 ring-brand">
        <h2>{t('move.offer', { when: to })}</h2>
        <p>{t('move.offerText', { time: when(visit.date, visit.slot) })}</p>
        <Button disabled={busy} onClick={() => answer('confirmed')}>{t('move.accept')}</Button>
        <Button look="secondary" disabled={busy} onClick={() => answer('declined')}>{t('move.decline')}</Button>
      </Card>
    )
  return (
    <Card className="!gap-5">
      <Working title={t('move.checking', { when: to })} />
      <Steps items={[
        { state: 'done', title: t('move.s1'), text: clockTime(m.created_at) },
        { state: 'now', title: t('move.s2'), text: t('move.s2d') },
        { state: 'next', title: t('move.s3'), text: t('move.s3d') },
      ]} />
      <Button look="secondary" size="desk" className="lg:self-start" disabled={busy} onClick={() => answer('withdrawn')}>{t('move.cancel')}</Button>
    </Card>
  )
}

function HelpStatus({ visit, act, busy }: Props) {
  const { t } = useTranslation()
  const h = visit.help!
  const answer = (agreed: boolean) => act('help/answer', { agreed })
  if (h.lab_agreed && h.doctor_agreed && h.new_time)
    return (
      <Card className="ring-2 ring-brand">
        <h2>{t('help.offer', { name: labelled(h) })}</h2>
        <p>{t('help.offerText')} <strong>{labelled(h)}, {clockTime(h.new_time)}</strong></p>
        <Button disabled={busy} onClick={() => answer(true)}>{t('help.yes')}</Button>
        <Button look="secondary" disabled={busy} onClick={() => answer(false)}>{t('help.no')}</Button>
      </Card>
    )
  return (
    <Card className="!gap-5">
      <Working title={t('help.title')} />
      <Steps items={[
        { state: 'done', title: t('help.asked'), text: t('help.askedText') },
        ...(visit.commitments.length
          ? [{ state: 'now' as const, title: t('help.check'), text: t('help.checkText') },
             { state: 'next' as const, title: t('help.choose'), text: t('help.chooseText') }]
          : []),
      ]} />
      <p className="text-sm text-muted">{t('help.still')}</p>
      <Button look="secondary" size="desk" className="lg:self-start" disabled={busy} onClick={() => answer(false)}>{t('help.cancel')}</Button>
    </Card>
  )
}

/** The newest unread answer or change, shown until the patient has seen it. */
function News({ visit, act, busy }: Props) {
  const { t } = useTranslation()
  const shown = ['test_first_no', 'help_done', 'urgent_first', 'delay_cleared']
  const n = visit.notifications.find((x) => !x.read && shown.includes(x.kind))
  if (!n) return null
  const words: Record<string, [string, string, boolean]> = {
    test_first_no: [t('help.refused'), t('help.refusedText'), false],
    help_done: [t('help.done'), '', true],
    urgent_first: [t('turn.urgent'), t('turn.urgentText'), false],
    delay_cleared: [t('delay.cleared'), t('delay.clearedText'), true],
  }
  const [title, text, good] = words[n.kind]
  return (
    <div className="flex flex-col gap-2">
      <Note live tone={good ? 'good' : 'warn'} icon={good ? 'check' : 'clock'} title={title}>{text}</Note>
      <Button look="quiet" size="desk" disabled={busy} onClick={() => act('read')}>{t('move.ok')}</Button>
    </div>
  )
}

/** Reception answered a request for a new time. */
function MoveAnswer({ visit, notice, act, busy, error }: Props & { notice: Notice }) {
  const { t } = useTranslation()
  const at = when(String(notice.params.date), String(notice.params.slot))
  const yes = notice.kind === 'move_confirmed'
  return (
    <Screen title={t('turn.bar')} hero={
      <Banner live tone={yes ? 'good' : 'warn'} icon={yes ? 'check' : 'calendar'} title={t(yes ? 'move.confirmed' : 'move.declined', { when: at })}>
        <p>{t(yes ? 'move.confirmedText' : 'move.declinedText')}</p>
      </Banner>
    } footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={() => act('read')}>{t('move.ok')}</Button>
        {!yes && <LinkButton look="secondary" to={`/visit/${visit.id}/options`}>{t('move.all')}</LinkButton>}
      </>
    }>
      {!yes && <Note tone="good" icon="check" title={t('move.still', { token: visit.token })}>
        {visit.estimate && t('turn.likely', { range: clockRange(visit.estimate.start_low, visit.estimate.start_high) })}</Note>}
      <YourDay visit={visit} />
    </Screen>
  )
}

/** What the patient can do at this moment. One card or note, and at most one filled button. */
function useNow({ visit, act, busy }: Props) {
  const { t } = useTranslation()
  const out = visit.entry?.stepped_out
  const near = t('turn.comeBackText', { room: visit.doctor.room })
  const back = <Button disabled={busy} onClick={() => act('waiting', { stepped_out: false })}>{t('turn.imBack')}</Button>
  if ((visit.estimate?.ahead ?? 0) <= visit.return_when_ahead)
    return { soon: true, icon: 'bell' as const, title: t(out ? 'turn.comeBack' : 'turn.soon'), text: near, button: out && back }
  if (!visit.allow_wait_elsewhere)
    return { soon: false, icon: 'person' as const, title: t('error.must_wait_inside'), text: near, button: null }
  return {
    soon: false, icon: 'door' as const, title: t(out ? 'turn.steppedTitle' : 'turn.stepTitle'),
    text: t('turn.step', { count: visit.return_when_ahead }),
    button: out ? back : <Button disabled={busy} onClick={() => act('waiting', { stepped_out: true })}>{t('turn.stepOut')}</Button>,
  }
}

function Waiting(props: Props) {
  const { visit, error } = props
  const { t } = useTranslation()
  const wide = useWide()
  const now = useNow(props)
  const openMove = visit.move?.status.startsWith('waiting')
  const options = `/visit/${visit.id}/options`
  const away = !visit.doctor.is_available && (
    <Note tone="warn" icon="clock" title={t('turn.away', { doctor: named(visit.doctor) })}>{t('turn.awayText')}</Note>
  )
  const body = (
    <>
      <News {...props} />
      {away}
      {openMove && <MoveStatus {...props} />}
      {visit.help && <HelpStatus {...props} />}
    </>
  )
  if (wide)
    return (
      <Screen title={t('turn.bar')} hero={<TurnHeading visit={visit} />} aside={
        <>
          <ErrorNote code={error} />
          <NowCard live={now.soon} icon={now.icon} title={now.title}><p>{now.text}</p>{now.button}</NowCard>
          <Card>
            <h2>{t('turn.moreTime')}</h2><p className="text-muted">{t('turn.moreTimeText')}</p>
            {!openMove && <LinkButton look="secondary" size="desk" to={options}>{t('turn.options')}</LinkButton>}
          </Card>
          <Card>
            <h2>{t('turn.question')}</h2><p className="text-muted">{t('turn.questionText')}</p>
            <LinkButton look="secondary" size="desk" to={`/visit/${visit.id}/ask`}>{t('ask.title')}</LinkButton>
          </Card>
        </>
      }>
        {body}
        <QueueCard visit={visit} />
        <YourDay visit={visit} />
      </Screen>
    )
  return (
    <Screen title={t('turn.bar')} footer={
      <>
        <ErrorNote code={error} />
        {now.button}
        {!openMove && <LinkButton look={now.button ? 'secondary' : 'primary'} to={options}>{t('turn.options')}</LinkButton>}
      </>
    }>
      <TurnHeading visit={visit} />
      {now.soon && <Note live tone="warn" icon="bell" title={now.title}>{now.text}</Note>}
      {body}
      <QueueCard visit={visit} />
      <YourDay visit={visit} />
      {now.soon ? <Note icon="person" title={t('turn.moreTime')}>{t('turn.moreTimeText')}</Note>
        : <Note icon={now.icon} title={now.title}>{now.text}</Note>}
    </Screen>
  )
}

function Booked(props: Props) {
  const { visit, act, busy, error } = props
  const { t } = useTranslation()
  const wide = useWide()
  const [asking, setAsking] = useState(false)
  const openMove = visit.move?.status.startsWith('waiting')
  const doctor = named(visit.doctor)
  const arrived = visit.is_today && <LinkButton to={`/visit/${visit.id}/check-in`}>{t('booked.arrived')}</LinkButton>
  const other = !openMove && <LinkButton look="secondary" to={`/visit/${visit.id}/options`}>
    {visit.conflicts.length ? t('turn.options') : t('booked.move')}</LinkButton>
  return (
    <Screen title={t('turn.bar')} hero={
      <Banner tone="good" icon="check" title={t('booked.title', { time: clockTime(visit.slot) })}>
        <p>{when(visit.date, visit.slot)}. {doctorAndRoom(visit.doctor)}. {t('token', { token: visit.token })}.</p>
      </Banner>
    } aside={
      <>
        {wide && <ErrorNote code={error} />}
        <Card className="!gap-5">
          <h2>{t('booked.onDay')}</h2>
          <Steps items={[
            { state: 'now', title: t('booked.s1'), text: t('booked.s1d') },
            { state: 'next', title: t('booked.s2'), text: t('booked.s2d') },
            { state: 'next', title: t('booked.s3', { doctor }), text: t('booked.s3d', { room: visit.doctor.room }) },
          ]} />
          {wide && arrived}{wide && other}
        </Card>
        {asking ? (
          <Card className="ring-2 ring-brand">
            <h2>{t('booked.cancelTitle')}</h2>
            <p>{t('booked.cancelText', { time: when(visit.date, visit.slot) })}</p>
            <Button disabled={busy} onClick={() => act('cancel')}>{t('booked.cancelYes')}</Button>
            <Button look="secondary" onClick={() => setAsking(false)}>{t('booked.cancelNo')}</Button>
          </Card>
        ) : <Button look="quiet" onClick={() => setAsking(true)}>{t('booked.cancel')}</Button>}
      </>
    } footer={!wide && <><ErrorNote code={error} />{arrived}{other}</>}>
      <News {...props} />
      {openMove && <MoveStatus {...props} />}
      {visit.help && <HelpStatus {...props} />}
      <YourDay visit={visit} />
    </Screen>
  )
}

function Missed({ visit, act, busy, error }: Props) {
  const { t } = useTranslation()
  return (
    <Screen title={t('turn.bar')} narrow footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={() => act('rejoin')}>{t('missed.rejoin')}</Button>
        {!visit.help && <Button look="secondary" disabled={busy} onClick={() => act('help', { topic: 'general' })}>{t('options.help')}</Button>}
      </>
    }>
      <Banner tone="warn" icon="bell" title={t('missed.title')}>
        {visit.entry?.called_at && <p>{t('missed.text', { token: visit.token, time: clockTime(visit.entry.called_at) })}</p>}
      </Banner>
      <Card><h2>{t('missed.rejoinTitle')}</h2><p>{t('missed.rejoinText')}</p></Card>
      {visit.help && <HelpStatus visit={visit} act={act} busy={busy} error={error} />}
    </Screen>
  )
}

/** Sound and vibration for each alert that arrives while the page is open. */
function useAlerts(visit: Visit | null) {
  const { t, i18n } = useTranslation()
  const prefs = usePrefs()
  const last = useRef<number | null>(null)
  useEffect(() => {
    const newest = visit?.notifications[0]
    if (!visit) return
    const seen = last.current
    last.current = newest?.id ?? 0
    if (seen === null || !newest || newest.id <= seen) return
    if (prefs.vibrate) navigator.vibrate?.(newest.kind === 'called' ? [400, 150, 400, 150, 400] : [250, 100, 250])
    if (!prefs.voice) return
    const p = newest.params as Record<string, string>
    const at = p.date ? when(p.date, p.slot) : ''
    const words: Record<string, string> = {
      delay: i18n.language === 'ta' ? p.message_ta : p.message_en,
      called: `${t('now.title')}. ${t('now.go', { room: visit.doctor.room })}`,
      come_back: t('turn.comeBackText', { room: visit.doctor.room }),
      move_confirmed: t('move.confirmed', { when: at }), move_declined: t('move.declined', { when: at }),
      move_offered: t('move.offer', { when: at }), urgent_first: t('turn.urgent'), missed: t('missed.title'),
      test_first_offer: t('help.offerText'), test_first_no: t('help.refusedText'), delay_cleared: t('delay.cleared'),
    }
    if (words[newest.kind]) speak(words[newest.kind], i18n.language)
  }, [visit, prefs, t, i18n.language])
}

export function VisitPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { api } = useSession()
  const go = useNavigate()
  const { data: visit, error: loadError, reload, replace } = useLoad<Visit>(`my/visits/${id}`)
  const { busy, error, run } = useAction()
  useAlerts(visit)
  if (!visit) return <Screen title={t('turn.bar')}>{loadError ? <ErrorNote code={loadError} /> : <p>{t('loading')}</p>}</Screen>

  const act: Act = async (path, body = {}) => {
    const ok = await run(async () => replace(await api<Visit>('POST', `my/visits/${id}/${path}`, body)))
    if (!ok) reload() // Show the latest state beside the reason it failed.
    return ok
  }
  const props = { visit, act, busy, error: error ?? loadError }
  if (visit.state === 'called') return <YourTurn visit={visit} />
  if (visit.state === 'missed' && visit.status === 'checked_in') return <Missed {...props} />
  if (visit.state === 'in_room')
    return (
      <Screen title={t('turn.bar')} narrow>
        <Banner tone="brand" icon="door" title={t('now.inRoom', { doctor: named(visit.doctor) })}><p>{t('now.inRoomText')}</p></Banner>
      </Screen>
    )
  if (visit.status === 'completed' || visit.status === 'cancelled') {
    const done = visit.status === 'completed'
    return (
      <Screen title={t(`status.${visit.status}`)} back="/" narrow footer={
        <>
          {done && !visit.has_feedback && <LinkButton to={`/visit/${id}/feedback`}>{t('done.feedback')}</LinkButton>}
          <Button look={done && !visit.has_feedback ? 'secondary' : 'primary'} onClick={() => go('/')}>{t('done.home')}</Button>
        </>
      }>
        <Banner tone={done ? 'good' : 'info'} icon={done ? 'check' : 'calendar'} title={done ? t('done.title') : t('done.cancelled')}>
          {done ? <p>{t('done.text')}</p> : <p>{when(visit.date, visit.slot)}. {doctorAndRoom(visit.doctor)}.</p>}
        </Banner>
      </Screen>
    )
  }
  const delayNotice = visit.delay && visit.notifications.find((n) => !n.read && n.kind === 'delay')
  // A later answer from staff matters more than the original delay notice.
  const answered = visit.move?.status.startsWith('waiting') || visit.help
  const moveNotice = visit.notifications.find((n) => !n.read && (n.kind === 'move_confirmed' || n.kind === 'move_declined'))
  if (moveNotice && !answered) return <MoveAnswer {...props} notice={moveNotice} />
  if (delayNotice && !answered) return <DelayWarning {...props} notice={delayNotice} reload={reload} />
  return visit.status === 'checked_in' ? <Waiting {...props} /> : <Booked {...props} />
}
