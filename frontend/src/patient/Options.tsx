import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockRange, clockTime, dayName } from '../lib/time'
import type { LaterSlot, Option, Visit } from '../lib/types'
import { Button, Card, Chip, DayStrip, doctorLane, ErrorNote, FitChip, LinkButton } from '../ui'
import { HomeStage, QueueStage } from '../ui/Stage'
import { Explain } from './Explain'
import { Screen } from './PatientApp'
import { clashText, doctorAndRoom, labelled, limitsOf, named, otherLanes, when } from './words'

/** Visit Recovery: real choices side by side. None is marked as recommended. */
export function Options() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { api } = useSession()
  const go = useNavigate()
  const visit = useLoad<Visit>(`my/visits/${id}`).data
  const options = useLoad<Option[]>(`my/visits/${id}/recovery`)
  const { busy, error, run } = useAction()
  const home = `/visit/${id}`
  if (!visit || !options.data) return <Screen title={t('options.bar')} back={home}><ErrorNote code={options.error} /></Screen>

  const choose = (path: string | null, body: unknown = {}) => run(async () => {
    if (path) await api('POST', `my/visits/${id}/${path}`, body)
    await api('POST', `my/visits/${id}/read`, {}) // The delay notice has been answered.
    go(home)
  })
  const checkedIn = visit.status === 'checked_in'
  const shown = options.data.filter((o) =>
    o.kind === 'later_slot' ? !visit.move?.status.startsWith('waiting') : o.kind !== 'ask_reception' || !visit.help)
  const test = visit.commitments.find((c) => c.order_rule !== 'after_consult')

  return (
    <Screen title={t('options.bar')} back={home} field="turmeric" art={checkedIn
      ? <QueueStage mode={visit.delay ? 'delay' : 'queue'} ahead={visit.estimate?.ahead ?? 0} token={visit.token}
          sign={t('room', { room: visit.doctor.room })} minutes={visit.delay?.minutes} />
      : <HomeStage sign={named(visit.doctor)} />} hero={
      <><h1>{t('options.title')}</h1><p>{t('options.intro', { time: clockTime(visit.now) })}</p></>
    }>
      <ErrorNote code={error ?? options.error} />
      {!options.data.length && <p>{t('options.closed')}</p>}
      {options.data.length > 0 && <Explain visit={visit} options={options.data} />}
      {/* Equal cards on wide screens, one below another on a phone */}
      <div className={`contents lg:grid lg:gap-6 ${shown.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
      {shown.map((o) => {
        if (o.kind === 'stay' || o.kind === 'wait_elsewhere') {
          const stay = o.kind === 'stay'
          return (
            <Card key={o.kind} className="border-[1.5px] border-line">
              <h2 className="!text-2xl">{stay ? (checkedIn ? t('options.stay') : t('delay.keep')) : t('options.wait')}</h2>
              {o.estimate && <Finish low={o.estimate.finish_low} high={o.estimate.finish_high} />}
              <FitChip conflicts={o.conflicts ?? []} />
              {o.estimate && stay && <DayStrip lanes={[doctorLane(named(visit.doctor), o.estimate), ...otherLanes(visit)]} limits={limitsOf(visit)} />}
              {stay && o.conflicts?.map((c) => <p key={c.kind + c.time}>{clashText(c)}</p>)}
              {o.return_by && <p>{t('options.waitText', { time: clockTime(o.return_by) })}</p>}
              <Button look="secondary" disabled={busy} className="lg:mt-auto"
                onClick={() => choose(checkedIn ? 'waiting' : null, { stepped_out: !stay })}>{t('options.choose')}</Button>
            </Card>
          )
        }
        if (o.kind === 'later_slot') return <Later key={o.kind} slots={o.slots ?? []} />
        return (
          <Card key={o.kind} className="border-[1.5px] border-line">
            <h2 className="!text-2xl">{t('options.help')}</h2>
            <Chip>{t('options.staff')}</Chip>
            <p>{t('options.helpText')} {test && t('options.helpTest', { name: labelled(test) })}</p>
            <Button look="secondary" disabled={busy} className="lg:mt-auto" onClick={() => choose('help', { topic: 'coordinate' })}>{t('options.ask')}</Button>
          </Card>
        )
      })}
      </div>
      <p className="text-sm text-muted">{t('options.worse')}</p>
    </Screen>
  )
}

function Finish({ low, high }: { low: string; high: string }) {
  const { t } = useTranslation()
  return (
    <p>{t('options.finish')}<br /><strong className="text-[1.75rem] leading-[1.15] font-extrabold">{clockRange(low, high)}</strong></p>
  )
}

/** Times that fit the patient's day come first. One button opens the rest, in time order. */
function Later({ slots }: { slots: LaterSlot[] }) {
  const { t } = useTranslation()
  const go = useNavigate()
  const [all, setAll] = useState(false)
  const fits = slots.filter((s) => s.same_day && !s.conflicts.length)
  const list = all ? slots : (fits.length ? fits : slots).slice(0, 3)
  const days = [...new Set(list.map((s) => s.date))]
  return (
    <Card className="border-[1.5px] border-line">
      <h2 className="!text-2xl">{t('options.later')}</h2>
      <p>{t('options.laterText')}</p>
      {!slots.length && <p className="text-muted">{t('options.noneLater')}</p>}
      {days.map((date) => (
        <div key={date} className="flex flex-col gap-2">
          <strong>{list.find((s) => s.date === date)?.same_day ? t('options.today') : dayName(date)}</strong>
          {list.filter((s) => s.date === date).map((s) => (
            <button key={s.slot} type="button" onClick={() => go(`confirm?date=${s.date}&slot=${s.slot}`)}
              className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border-[1.5px] border-control bg-white px-4 py-2.5 text-left font-bold hover:bg-neutral-soft">
              <span className="text-xl">{clockTime(s.slot)}</span>
              {s.same_day && <FitChip conflicts={s.conflicts} />}
              <span className="w-full text-sm font-medium text-muted">
                {t('options.finish')} {clockRange(s.estimate.finish_low, s.estimate.finish_high)}</span>
            </button>
          ))}
        </div>
      ))}
      {!all && list.length < slots.length && <Button look="secondary" className="lg:mt-auto" onClick={() => setAll(true)}>{t('options.more')}</Button>}
    </Card>
  )
}

export function Confirm() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [query] = useSearchParams()
  const { api } = useSession()
  const go = useNavigate()
  const visit = useLoad<Visit>(`my/visits/${id}`).data
  const { busy, error, run } = useAction()
  const [date, slot] = [query.get('date') ?? '', query.get('slot') ?? '']
  if (!visit || !date || !slot) return <Screen title={t('confirm.bar')} back={`/visit/${id}/options`}>{null}</Screen>
  const send = () => run(async () => {
    await api('POST', `my/visits/${id}/move`, { date, slot })
    await api('POST', `my/visits/${id}/read`, {})
    go(`/visit/${id}`)
  })
  return (
    <Screen title={t('confirm.bar')} back={`/visit/${id}/options`} footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={send}>{t('confirm.send')}</Button>
        <LinkButton look="quiet" to={`/visit/${id}/options`}>{t('confirm.back')}</LinkButton>
      </>
    }>
      <div className="flex flex-col gap-1">
        <h1>{t('confirm.title', { when: when(date, slot) })}</h1>
        <p className="text-muted">{t('confirm.intro')}</p>
      </div>
      <Card className="!gap-4 divide-y divide-line [&>*:not(:last-child)]:pb-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">{t('confirm.have')}</span>
          <strong>{when(visit.date, visit.slot)}, {t('token', { token: visit.token })}</strong>
          <Chip tone="good">{t('confirm.kept')}</Chip>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">{t('confirm.want')}</span>
          <strong>{when(date, slot)}</strong><span>{doctorAndRoom(visit.doctor)}</span>
        </div>
        {visit.commitments.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('confirm.same')}</span>
            {visit.commitments.map((c) => <strong key={c.id}>{labelled(c)}, {clockTime(c.time)}</strong>)}
          </div>
        )}
      </Card>
    </Screen>
  )
}
