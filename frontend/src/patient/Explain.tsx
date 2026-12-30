import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { useAi, type Point } from '../lib/ai'
import { clockTime } from '../lib/time'
import type { Option, Visit } from '../lib/types'
import { Button, Card, ErrorNote } from '../ui'
import { pointText, ReadAloud, Source } from './AiBits'

type Focus = 'any' | 'leave_by' | 'transport_at' | 'caregiver_until' | 'commitment'
interface Data { focus: Focus; options: { kind: Option['kind']; points: Point[] }[] }

/** Puts the choices below into plain words. Reading it changes nothing. */
export function Explain({ visit, options }: { visit: Visit; options: Option[] }) {
  const { t, i18n } = useTranslation()
  const { hash } = useLocation()
  const [focus, setFocus] = useState<Focus>('any')
  const facts = JSON.stringify([options, visit.time_budget, visit.commitments, visit.move, visit.help, visit.status, i18n.language])
  const { reply, busy, error, outdated, ask, clear } = useAi<Data>(facts)
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    // Came from "Explain my options" on the visit page: go to the question, but let the person ask it.
    if (hash === '#explain') box.current?.querySelector('button')?.focus()
  }, [hash])

  const plans: [Focus, string][] = [
    ...(['leave_by', 'transport_at', 'caregiver_until'] as const).flatMap((kind): [Focus, string][] => {
      const time = visit.time_budget[kind]
      return time ? [[kind, t(`day.${kind}`, { time: clockTime(time) })]] : []
    }),
    ...(visit.commitments.length ? [['commitment', t('explain.others')] as [Focus, string]] : []),
  ]
  const names = {
    stay: visit.status === 'checked_in' ? t('options.stay') : t('delay.keep'),
    wait_elsewhere: t('options.wait'), later_slot: t('options.later'), ask_reception: t('options.help'),
  }
  const choose = (key: Focus) => { setFocus(focus === key ? 'any' : key); clear() }
  return (
    <section ref={box} id="explain" aria-labelledby="explain-title">
      <Card className="border-[1.5px] border-peacock">
        <h2 id="explain-title">{t('explain.title')}</h2>
        {plans.length > 1 && (
          <div role="group" aria-labelledby="explain-focus" className="flex flex-col gap-2">
            <p id="explain-focus">{t('explain.focus')}</p>
            <div className="flex flex-wrap gap-2">
              {plans.map(([key, name]) => (
                <button key={key} type="button" aria-pressed={focus === key} disabled={busy} onClick={() => choose(key)}
                  className={`min-h-11 rounded-full border-[1.5px] px-4 py-1.5 font-bold ${focus === key ? 'border-peacock bg-peacock text-white' : 'border-control bg-white'}`}>{name}</button>
              ))}
            </div>
          </div>
        )}
        <Button look="secondary" disabled={busy} onClick={() => ask(`my/visits/${visit.id}/recovery/explain`, { locale: i18n.language, focus })}>
          {busy ? t('ai.working') : reply || outdated ? t('explain.again') : t('explain.ask')}
        </Button>
        <ErrorNote code={error} />
        <div role="status" className="flex flex-col gap-4">
          {outdated && !busy && <p className="font-bold text-warn">{t('ai.outdated')}</p>}
          {reply?.data.options.map((o) => (
            <div key={o.kind} className="flex flex-col gap-1.5 border-l-4 border-turmeric pl-4">
              <h3 className="font-bold">{names[o.kind]}</h3>
              <ul className="flex flex-col gap-1">{o.points.map((p) => <li key={p.key}>{pointText('explain', p)}</li>)}</ul>
            </div>
          ))}
          {reply && <p className="text-sm">{t('explain.yours')}</p>}
        </div>
        {reply && <ReadAloud text={reply.data.options.map((o) => `${names[o.kind]}. ${o.points.map((p) => pointText('explain', p)).join(' ')}`).join(' ')} />}
        {reply && <Source reply={reply} />}
      </Card>
    </section>
  )
}
