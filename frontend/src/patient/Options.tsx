import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockRange, clockTime, dayName } from '../lib/time'
import type { LaterSlot, Option, Visit } from '../lib/types'
import { Button, Card, Chip, ErrorNote, FitChip, LinkButton } from '../ui'
import { doctorLane, Timeline } from '../ui/Timeline'
import { Explain } from './Explain'
import { Band, Screen } from './Site'
import { clashText, doctorAndRoom, labelled, limitsOf, named, otherLanes, when } from './words'

/** Visit Recovery: real choices side by side. None is marked as recommended. */
export function Options() {
  const { t } = useTranslation()
  const { id } = useParams()
  const go = useNavigate()
  const { data: visit, error } = useLoad<Visit>(`my/visits/${id}`)
  const home = `/visit/${id}`
  if (!visit) return <Screen title={t('options.bar')}><ErrorNote code={error} /></Screen>
  return (
    <Screen title={t('options.bar')} band={<Band title={t('options.title')} crumbs={[[t('turn.bar'), home], [t('options.bar')]]}><p>{t('options.intro', { time: clockTime(visit.now) })}</p></Band>}>
      <OptionCards visit={visit} done={() => go(home)} />
    </Screen>
  )
}

/** The choices themselves. Every card uses the same outlined button, so none looks advised. */
export function OptionCards({ visit, done }: { visit: Visit; done: () => void }) {
  const { t } = useTranslation()
  const { api } = useSession()
  const options = useLoad<Option[]>(`my/visits/${visit.id}/recovery`)
  const { busy, error, run } = useAction()
  if (!options.data) return <ErrorNote code={options.error} />

  const choose = (path: string | null, body: unknown = {}) => run(async () => {
    if (path) await api('POST', `my/visits/${visit.id}/${path}`, body)
    await api('POST', `my/visits/${visit.id}/read`, {}) // The delay notice has been answered.
    done()
  })
  const checkedIn = visit.status === 'checked_in'
  const shown = options.data.filter((o) =>
    o.kind === 'later_slot' ? !visit.move?.status.startsWith('waiting') : o.kind !== 'ask_reception' || !visit.help)
  const test = visit.commitments.find((c) => c.order_rule !== 'after_consult')

  return (
    <>
      <ErrorNote code={error ?? options.error} />
      {!options.data.length && <p>{t('options.closed')}</p>}
      {/* Equal cards on wide screens, one below another on a phone */}
      <div className={`flex flex-col gap-5 lg:grid ${shown.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} ${shown.length === 4 ? 'xl:grid-cols-4' : ''}`}>
      {shown.map((o) => {
        if (o.kind === 'stay' || o.kind === 'wait_elsewhere') {
          const stay = o.kind === 'stay'
          return (
            <Card key={o.kind} className="lg:!p-6.5">
              <FitChip conflicts={o.conflicts ?? []} />
              <h2>{stay ? (checkedIn ? t('options.stay') : t('delay.keep')) : t('options.wait')}</h2>
              {o.estimate && <Finish low={o.estimate.finish_low} high={o.estimate.finish_high} />}
              {o.estimate && stay && <Timeline lanes={[doctorLane(named(visit.doctor), o.estimate), ...otherLanes(visit)]} limits={limitsOf(visit)} />}
              {stay && o.conflicts?.map((c) => <p key={c.kind + c.time} className="text-muted">{clashText(c)}</p>)}
              {o.return_by && <p className="text-muted">{t('options.waitText', { time: clockTime(o.return_by) })}</p>}
              <Button look="secondary" disabled={busy} className="mt-auto"
                onClick={() => choose(checkedIn ? 'waiting' : null, { stepped_out: !stay })}>{t('options.choose')}</Button>
            </Card>
          )
        }
        if (o.kind === 'later_slot') return <Later key={o.kind} visit={visit.id} slots={o.slots ?? []} />
        return (
          <Card key={o.kind} className="lg:!p-6.5">
            <Chip tone="brand">{t('options.staff')}</Chip>
            <h2>{t('options.help')}</h2>
            <p className="text-muted">{t('options.helpText')} {test && t('options.helpTest', { name: labelled(test) })}</p>
            <Button look="secondary" disabled={busy} className="mt-auto" onClick={() => choose('help', { topic: 'coordinate' })}>{t('options.ask')}</Button>
          </Card>
        )
      })}
      </div>
      {options.data.length > 0 && <Explain visit={visit} options={options.data} />}
      <p><strong>{t('options.worse')}</strong></p>
    </>
  )
}

function Finish({ low, high }: { low: string; high: string }) {
  const { t } = useTranslation()
  return (
    <p className="text-sm text-muted">{t('options.finish')}<br /><strong className="text-[1.75rem] leading-[1.2] font-bold text-ink">{clockRange(low, high)}</strong></p>
  )
}

/** Times that fit the patient's day come first. One button opens the rest, in time order. */
function Later({ visit, slots }: { visit: number; slots: LaterSlot[] }) {
  const { t } = useTranslation()
  const go = useNavigate()
  const [all, setAll] = useState(false)
  const fits = slots.filter((s) => s.same_day && !s.conflicts.length)
  const list = all ? slots : (fits.length ? fits : slots).slice(0, 3)
  const days = [...new Set(list.map((s) => s.date))]
  return (
    <Card className="lg:!p-6.5">
      <Chip tone="brand">{t('options.staff')}</Chip>
      <h2>{t('options.later')}</h2>
      <p className="text-muted">{t('options.laterText')}</p>
      {!slots.length && <p className="text-muted">{t('options.noneLater')}</p>}
      {days.map((date) => (
        <div key={date} className="flex flex-col gap-2">
          <strong>{list.find((s) => s.date === date)?.same_day ? t('options.today') : dayName(date)}</strong>
          {list.filter((s) => s.date === date).map((s) => (
            <button key={s.slot} type="button" onClick={() => go(`/visit/${visit}/options/confirm?date=${s.date}&slot=${s.slot}`)}
              className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control border-[1.5px] border-control bg-white px-4 py-2.5 text-left font-semibold hover:bg-neutral-soft">
              <span className="text-lg">{clockTime(s.slot)}</span>
              {s.same_day && <FitChip conflicts={s.conflicts} />}
              <span className="w-full text-sm font-normal text-muted">
                {t('options.finish')} {clockRange(s.estimate.finish_low, s.estimate.finish_high)}</span>
            </button>
          ))}
        </div>
      ))}
      {!all && list.length < slots.length && <Button look="secondary" size="desk" className="mt-auto" onClick={() => setAll(true)}>{t('options.more')}</Button>}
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
  if (!visit || !date || !slot) return <Screen title={t('confirm.bar')}>{null}</Screen>
  const send = () => run(async () => {
    await api('POST', `my/visits/${id}/move`, { date, slot })
    await api('POST', `my/visits/${id}/read`, {})
    go(`/visit/${id}`)
  })
  return (
    <Screen title={t('confirm.bar')} narrow band={<Band narrow title={t('confirm.title', { when: when(date, slot) })} crumbs={[[t('turn.bar'), `/visit/${id}`], [t('options.bar'), `/visit/${id}/options`], [t('confirm.bar')]]}><p>{t('confirm.intro')}</p></Band>} footer={
      <>
        <ErrorNote code={error} />
        <Button disabled={busy} onClick={send}>{t('confirm.send')}</Button>
        <LinkButton look="secondary" to={`/visit/${id}/options`}>{t('confirm.back')}</LinkButton>
      </>
    }>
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
