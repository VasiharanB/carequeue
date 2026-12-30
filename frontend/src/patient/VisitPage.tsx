import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { speak, usePrefs } from '../lib/prefs'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockRange, clockTime } from '../lib/time'
import type { Notice, Visit } from '../lib/types'
import { useWide } from '../lib/wide'
import { Button, Card, Chip, DayStrip, ErrorNote, Icon, LinkButton, Note, Steps } from '../ui'
import { Kolam } from '../ui/Kolam'
import { row } from '../ui/kolamLines'
import { HomeStage, QueueStage } from '../ui/Stage'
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
      <div className="flex items-center justify-between gap-3">
        <h2>{t('day.title')}</h2>
        {!plain && (visit.conflicts.length
          ? <Chip tone="warn">{t('day.overlap')}</Chip>
          : visit.estimate && <Chip tone="good">{t('day.fits')}</Chip>)}
      </div>
      <DayStrip lanes={lanesOf(visit)} limits={limits} />
      {visit.conflicts.map((c) => <p key={c.kind + c.time}><strong className="text-warn">{clashText(c)}</strong></p>)}
      {visit.conflicts.length > 0 && !visit.move?.status.startsWith('waiting') && !visit.help &&
        <LinkButton look="quiet" to={`/visit/${visit.id}/options#explain`}>{t('explain.ask')}</LinkButton>}
      <p className="text-sm text-muted">{t('estimates')}</p>
      <LinkButton look="quiet" to={`/visit/${visit.id}/time`}>{plain ? t('day.add') : t('day.change')}</LinkButton>
    </Card>
  )
}

function TurnHero({ visit }: { visit: Visit }) {
  const { t } = useTranslation()
  const e = visit.estimate
  const ahead = e?.ahead ?? 0
  const wide = useWide()
  const inside = visit.track.find((x) => x.state === 'in_room' || x.state === 'called')
  return (
    <>
      <div className="flex items-end justify-between gap-4 lg:gap-8">
        <div>
          <span className="font-semibold">{t('turn.yourToken')}</span>
          <div className="pt-3.5 text-[8.25rem] leading-[0.79] font-extrabold tracking-[-4px] tabular-nums lg:text-[clamp(8rem,12vw,11.5rem)]">{visit.token}</div>
        </div>
        <p className="mb-2 text-right lg:text-left lg:text-xl">{named(visit.doctor)}<br />{t('room', { room: visit.doctor.room })}</p>
      </div>
      {!wide && <QueueStage mode="queue" ahead={ahead} token={visit.token} sign={t('room', { room: visit.doctor.room })} className="h-[min(62vw,300px)] w-full" />}
      <h1 aria-live="polite">{t('turn.ahead', { count: ahead })}</h1>
      <p>
        {e && <span className="text-xl">{t('turn.likely', { range: clockRange(e.start_low, e.start_high) })}<br /></span>}
        <span className="text-sm">{inside && `${t('turn.inside', { token: inside.token })}. `}{t('turn.updated', { time: clockTime(visit.now) })}</span>
      </p>
    </>
  )
}

function DelayWarning({ visit, notice, act, busy }: Props & { notice: Notice }) {
  const { t, i18n } = useTranslation()
  const p = notice.params as { message_en: string; message_ta: string; was_low?: string; was_high?: string; minutes: number }
  const first = i18n.language === 'ta' ? 'ta' : 'en'
  const second = first === 'ta' ? 'en' : 'ta'
  const text = { en: p.message_en, ta: p.message_ta }
  const unknown = !limitsOf(visit).length && !visit.commitments.length
  const title = (lng: string) =>
    i18n.getFixedT(lng)('delay.title', { doctor: lng === 'ta' ? visit.doctor.name_ta || visit.doctor.name : visit.doctor.name, minutes: p.minutes })
  const sign = t('room', { room: visit.doctor.room })
  const art = visit.status === 'checked_in'
    ? <QueueStage mode="delay" ahead={visit.estimate?.ahead ?? 0} token={visit.token} sign={sign} minutes={p.minutes} />
    : <HomeStage sign={sign} />
  return (
    <Screen title={t('turn.bar')} back="/" field="turmeric" art={art} aside={
      <>
        <Note tone="good" icon="check" title={t('delay.safe')}>{t('delay.safeText', { token: visit.token })}</Note>
        <Note icon="person" title={t('delay.message')}>
          <span lang={first}>{text[first]}</span><br /><span lang={second} className="text-muted">{text[second]}</span>
        </Note>
      </>
    } hero={
      <div role="alert" className="flex flex-col gap-3.5">
        <p className="flex items-center gap-2 font-bold"><Icon name="clock" />{t('delay.chip', { time: clockTime(notice.created_at) })}</p>
        <div aria-hidden="true" className="flex flex-wrap items-end gap-3">
          <span className="pt-3 text-[8.25rem] leading-[0.76] font-extrabold tracking-[-4px] lg:text-[clamp(8rem,12vw,11rem)]">{p.minutes}</span>
          <span className="max-w-[7rem] min-w-0 pb-1 text-2xl leading-[1.1] font-bold">{t('delay.late')}</span>
        </div>
        <h1 className="max-lg:!text-[1.75rem] max-lg:!leading-[1.15]">{title(first)}</h1>
        <p lang={second}>{title(second)}</p>
      </div>
    } footer={
      <>
        <LinkButton to={`/visit/${visit.id}/options`}>{t('turn.options')}</LinkButton>
        <Button look="secondary" disabled={busy} onClick={() => act('read')}>{t('delay.keep')}</Button>
      </>
    }>
      <Card>
        {visit.conflicts.length
          ? visit.conflicts.map((c) => <h2 key={c.kind + c.time}>{clashText(c)}</h2>)
          : <h2>{unknown ? t('delay.changes') : t('delay.fits')}</h2>}
        {visit.estimate && <p>{t('delay.now', { range: clockRange(visit.estimate.start_low, visit.estimate.start_high) })}
          {p.was_low && p.was_high && <><br /><span className="text-sm text-muted">{t('delay.was', { range: clockRange(p.was_low, p.was_high) })}</span></>}
        </p>}
        <DayStrip lanes={lanesOf(visit)} limits={limitsOf(visit)} />
        {visit.conflicts.length > 0 && <LinkButton look="quiet" to={`/visit/${visit.id}/options#explain`}>{t('explain.ask')}</LinkButton>}
        {unknown && <>
          <p>{t('delay.noLimits')}</p>
          <LinkButton look="quiet" to={`/visit/${visit.id}/time`}>{t('day.add')}</LinkButton>
        </>}
      </Card>
    </Screen>
  )
}

function YourTurn({ visit }: { visit: Visit }) {
  const { t, i18n } = useTranslation()
  const other = i18n.language === 'ta' ? 'en' : 'ta'
  const say = i18n.getFixedT(other)
  const wide = useWide()
  return (
    <main role="alert" className="patient mx-auto min-h-dvh max-w-[480px] bg-brand text-white lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-6 lg:px-[max(40px,calc(50vw-620px))]">
     <div className="flex min-h-dvh flex-col justify-center gap-3.5 px-6 py-8 lg:gap-5 lg:px-0">
      <span className="text-[1.625rem] leading-tight font-bold">{t('now.title')}</span>
      <div className="relative mx-auto w-full max-w-[342px] lg:mx-0 lg:max-w-[240px]">
        <Kolam points={row(1)} gap={342} width={9} dot="transparent" className="w-full" />
        <div className="absolute inset-[12.5%] flex items-center justify-center rounded-full bg-turmeric text-ink">
          <span className={`pt-[0.14em] leading-none font-extrabold tracking-[-0.04em] tabular-nums ${visit.token > 99 ? 'text-[8rem] lg:text-[5.4rem]' : 'text-[11rem] lg:text-[7.6rem]'}`}>{visit.token}</span>
        </div>
      </div>
      <h1 className="big-title max-lg:!text-[3.125rem] max-lg:!leading-none">{t('now.go', { room: visit.doctor.room })}</h1>
      <p lang={other} className="text-[1.375rem]">{say('now.title')}. {say('now.go', { room: visit.doctor.room })}.</p>
     </div>
     {wide && <div className="relative my-auto h-[min(640px,80vh)]"><QueueStage mode="turn" ahead={0} token={visit.token} sign={t('room', { room: visit.doctor.room })} /></div>}
    </main>
  )
}

/** Two dots joined by one line: you and the front desk, working on it. */
const TogetherHero = ({ title, text }: { title: string; text?: string }) => (
  <>
    <Kolam points={row(2)} gap={64} you={1} dot="#fff" dotSize={7} />
    <h1>{title}</h1>{text && <p>{text}</p>}
  </>
)

function MoveStatus({ visit, act, busy }: Props) {
  const { t } = useTranslation()
  const m = visit.move!
  const to = when(m.to_date, m.to_slot)
  const answer = (decision: string) => act('move/answer', { decision })
  if (m.status === 'waiting_patient')
    return (
      <Card className="border-[1.5px] border-brand">
        <h2>{t('move.offer', { when: to })}</h2>
        <p>{t('move.offerText', { time: when(visit.date, visit.slot) })}</p>
        <Button disabled={busy} onClick={() => answer('confirmed')}>{t('move.accept')}</Button>
        <Button look="secondary" disabled={busy} onClick={() => answer('declined')}>{t('move.decline')}</Button>
      </Card>
    )
  return (
    <Card className="overflow-hidden">
      <div className="-mx-5 -mt-5 flex flex-col gap-3 bg-peacock p-5 text-white lg:-mx-7 lg:-mt-7 lg:px-7">
        <Kolam points={row(2)} gap={52} you={1} dot="#fff" dotSize={6} width={3.5} />
        <h2>{t('move.checking', { when: to })}</h2>
      </div>
      <Steps items={[
        { state: 'done', title: t('move.s1'), text: clockTime(m.created_at) },
        { state: 'now', title: t('move.s2'), text: t('move.s2d') },
        { state: 'next', title: t('move.s3'), text: t('move.s3d') },
      ]} />
      <Button look="quiet" disabled={busy} onClick={() => answer('withdrawn')}>{t('move.cancel')}</Button>
    </Card>
  )
}

function HelpStatus({ visit, act, busy }: Props) {
  const { t } = useTranslation()
  const h = visit.help!
  const answer = (agreed: boolean) => act('help/answer', { agreed })
  if (h.lab_agreed && h.doctor_agreed && h.new_time)
    return (
      <Card className="border-[1.5px] border-brand">
        <h2>{t('help.offer', { name: labelled(h) })}</h2>
        <p>{t('help.offerText')} <strong>{labelled(h)}, {clockTime(h.new_time)}</strong></p>
        <Button disabled={busy} onClick={() => answer(true)}>{t('help.yes')}</Button>
        <Button look="secondary" disabled={busy} onClick={() => answer(false)}>{t('help.no')}</Button>
      </Card>
    )
  return (
    <Card className="overflow-hidden">
      <div className="-mx-5 -mt-5 flex flex-col gap-3 bg-peacock p-5 text-white lg:-mx-7 lg:-mt-7 lg:px-7">
        <Kolam points={row(2)} gap={52} you={1} dot="#fff" dotSize={6} width={3.5} />
        <h2>{t('help.title')}</h2>
      </div>
      <Steps items={[
        { state: 'done', title: t('help.asked'), text: t('help.askedText') },
        ...(visit.commitments.length
          ? [{ state: 'now' as const, title: t('help.check'), text: t('help.checkText') },
             { state: 'next' as const, title: t('help.choose'), text: t('help.chooseText') }]
          : []),
      ]} />
      <p className="text-sm text-muted">{t('help.still')}</p>
      <Button look="quiet" disabled={busy} onClick={() => answer(false)}>{t('help.cancel')}</Button>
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
    <Screen title={t('confirm.bar')} back="/" field={yes ? 'peacock' : 'turmeric'} art={yes && <HomeStage sign={named(visit.doctor)} />} hero={
      <div role="alert" className="flex flex-col gap-3.5">
        {yes && <Kolam points={row(1)} gap={84} you={0} dotSize={9} />}
        <h1>{t(yes ? 'move.confirmed' : 'move.declined', { when: at })}</h1>
        <p>{t(yes ? 'move.confirmedText' : 'move.declinedText')}</p>
      </div>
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

function Waiting(props: Props) {
  const { visit, act, busy, error } = props
  const { t } = useTranslation()
  const ahead = visit.estimate?.ahead ?? 0
  const soon = ahead <= visit.return_when_ahead
  const out = visit.entry?.stepped_out
  const openMove = visit.move?.status.startsWith('waiting')
  const notes = soon
    ? <Note icon="person" title={t('turn.moreTime')}>{t('turn.moreTimeText')}</Note>
    : visit.allow_wait_elsewhere && (
      <Note icon="bell" title={t(out ? 'turn.steppedTitle' : 'turn.stepTitle')}>
        {t('turn.step', { count: visit.return_when_ahead })}
      </Note>
    )
  return (
    <Screen title={t('turn.bar')} back="/" field="kaavi" hero={<TurnHero visit={visit} />} art={
      <QueueStage mode="queue" ahead={ahead} token={visit.token} sign={t('room', { room: visit.doctor.room })} />
    } aside={notes} footer={
      <>
        <ErrorNote code={error} />
        {out && <Button disabled={busy} onClick={() => act('waiting', { stepped_out: false })}>{t('turn.imBack')}</Button>}
        {!openMove && <LinkButton look={out ? 'secondary' : 'primary'} to={`/visit/${visit.id}/options`}>{t('turn.options')}</LinkButton>}
      </>
    }>
      <News {...props} />
      {soon && (
        <div role="status" className="flex gap-3.5 rounded-[20px] bg-turmeric p-5 text-ink">
          <Icon name="bell" />
          <div className="flex flex-col gap-1">
            <h2 className="!text-[1.625rem] !leading-[1.12]">{out ? t('turn.comeBack') : t('turn.ahead', { count: ahead })}</h2>
            <span>{t('turn.comeBackText', { room: visit.doctor.room })}</span>
          </div>
        </div>
      )}
      {!visit.doctor.is_available && (
        <Note tone="warn" icon="clock" title={t('turn.away', { doctor: named(visit.doctor) })}>{t('turn.awayText')}</Note>
      )}
      {openMove && <MoveStatus {...props} />}
      {visit.help && <HelpStatus {...props} />}
      <YourDay visit={visit} />
    </Screen>
  )
}

function Booked(props: Props) {
  const { visit, act, busy, error } = props
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const openMove = visit.move?.status.startsWith('waiting')
  const doctor = named(visit.doctor)
  return (
    <Screen title={t('status.booked')} back="/" field="peacock" art={<HomeStage sign={doctor} />} hero={
      <>
        <Kolam points={row(1)} gap={92} you={0} dotSize={9} className="absolute -top-2 right-4 lg:hidden" />
        <h1 className="max-w-[250px] lg:max-w-none">{t('booked.title', { time: clockTime(visit.slot) })}</h1>
        <p>{when(visit.date, visit.slot)}<br />{doctorAndRoom(visit.doctor)}. {t('token', { token: visit.token })}</p>
      </>
    } aside={
      <>
        <Card>
          <h2>{t('booked.onDay')}</h2>
          <Steps items={[
            { state: 'now', title: t('booked.s1'), text: t('booked.s1d') },
            { state: 'next', title: t('booked.s2'), text: t('booked.s2d') },
            { state: 'next', title: t('booked.s3', { doctor }), text: t('booked.s3d', { room: visit.doctor.room }) },
          ]} />
        </Card>
        {asking ? (
          <Card className="border-[1.5px] border-brand">
            <h2>{t('booked.cancelTitle')}</h2>
            <p>{t('booked.cancelText', { time: when(visit.date, visit.slot) })}</p>
            <Button disabled={busy} onClick={() => act('cancel')}>{t('booked.cancelYes')}</Button>
            <Button look="secondary" onClick={() => setAsking(false)}>{t('booked.cancelNo')}</Button>
          </Card>
        ) : <Button look="quiet" onClick={() => setAsking(true)}>{t('booked.cancel')}</Button>}
      </>
    } footer={
      <>
        <ErrorNote code={error} />
        {visit.is_today && <LinkButton to={`/visit/${visit.id}/check-in`}>{t('booked.arrived')}</LinkButton>}
        {!openMove && <LinkButton look="secondary" to={`/visit/${visit.id}/options`}>
          {visit.conflicts.length ? t('turn.options') : t('booked.move')}</LinkButton>}
      </>
    }>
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
    <Screen title={t('turn.bar')} back="/" field="turmeric" hero={
      <>
        <h1>{t('missed.title')}</h1>
        {visit.entry?.called_at && <p>{t('missed.text', { token: visit.token, time: clockTime(visit.entry.called_at) })}</p>}
      </>
    } footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={() => act('rejoin')}>{t('missed.rejoin')}</Button>
        {!visit.help && <Button look="secondary" disabled={busy} onClick={() => act('help', { topic: 'general' })}>{t('options.help')}</Button>}
      </>
    }>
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
  if (!visit) return <Screen title={t('turn.bar')} back="/">{loadError ? <ErrorNote code={loadError} /> : <p>{t('loading')}</p>}</Screen>

  const act: Act = async (path, body = {}) => {
    const ok = await run(async () => replace(await api<Visit>('POST', `my/visits/${id}/${path}`, body)))
    if (!ok) reload() // Show the latest state beside the reason it failed.
    return ok
  }
  const props = { visit, act, busy, error: error ?? loadError }
  if (visit.state === 'called') return <YourTurn visit={visit} />
  if (visit.state === 'missed' && visit.status === 'checked_in') return <Missed {...props} />
  if (visit.state === 'in_room')
    return <Screen title={t('turn.bar')} back="/" field="peacock"
      hero={<TogetherHero title={t('now.inRoom', { doctor: named(visit.doctor) })} text={t('now.inRoomText')} />}>{null}</Screen>
  if (visit.status === 'completed' || visit.status === 'cancelled') {
    const done = visit.status === 'completed'
    return (
      <Screen title={t(`status.${visit.status}`)} back="/" footer={
        <>
          {done && !visit.has_feedback && <LinkButton to={`/visit/${id}/feedback`}>{t('done.feedback')}</LinkButton>}
          <Button look={done && !visit.has_feedback ? 'quiet' : 'primary'} onClick={() => go('/')}>{t('done.home')}</Button>
        </>
      }>
        <h1>{done ? t('done.title') : t('done.cancelled')}</h1>
        {done && <p className="text-muted">{t('done.text')}</p>}
      </Screen>
    )
  }
  const delayNotice = visit.delay && visit.notifications.find((n) => !n.read && n.kind === 'delay')
  // A later answer from staff matters more than the original delay notice.
  const answered = visit.move?.status.startsWith('waiting') || visit.help
  const moveNotice = visit.notifications.find((n) => !n.read && (n.kind === 'move_confirmed' || n.kind === 'move_declined'))
  if (moveNotice && !answered) return <MoveAnswer {...props} notice={moveNotice} />
  if (delayNotice && !answered) return <DelayWarning {...props} notice={delayNotice} />
  return visit.status === 'checked_in' ? <Waiting {...props} /> : <Booked {...props} />
}
