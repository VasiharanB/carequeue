import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'
import { type AiReply, type Point } from '../lib/ai'
import { useAction, useLoad, useSession } from '../lib/session'
import { clockTime } from '../lib/time'
import type { Visit, VisitBrief } from '../lib/types'
import { Button, Card, ErrorNote, Icon, LinkButton, Note } from '../ui'
import { pointText, ReadAloud, Source } from './AiBits'
import { Dictate } from './Dictate'
import { Band, Screen } from './Site'
import { doctorAndRoom, when } from './words'

interface Data { topic: string; points: Point[]; navigation: string | null; needs_visit: boolean; as_of: string | null }
interface Turn { id: number; question: string; visit: number | null; facts: string; reply: AiReply<Data> }

/** Changing the visit or the language starts a clean page. Nothing is stored. */
export function Ask() {
  const { id } = useParams()
  const { i18n } = useTranslation()
  const [visit, setVisit] = useState<{ id: number | null; first?: string }>({ id: id ? Number(id) : null })
  return <Talk key={`${visit.id} ${i18n.language}`} visitId={visit.id} first={visit.first} choose={(v, first) => setVisit({ id: v, first })} />
}

function Talk({ visitId, first, choose }: { visitId: number | null; first?: string; choose: (id: number, first: string) => void }) {
  const { t, i18n } = useTranslation()
  const { api } = useSession()
  const from = (useLocation().state as { from?: string } | null)?.from
  const visits = useLoad<VisitBrief[]>(visitId ? null : 'my/visits').data?.filter((v) => v.status === 'booked' || v.status === 'checked_in')
  const visit = useLoad<Visit>(visitId ? `my/visits/${visitId}` : null)
  const { busy, error, run } = useAction()
  const [text, setText] = useState(first ?? '')
  const [turns, setTurns] = useState<Turn[]>([])
  const box = useRef<HTMLTextAreaElement>(null)
  // What a waiting-time answer depends on. When it changes, older answers say so.
  const v = visit.data
  const facts = v ? JSON.stringify([v.status, v.state, v.estimate, v.delay, v.conflicts, v.move]) : ''

  const ask = (question: string) => {
    if (!question.trim()) return
    run(async () => {
      const reply = await api<AiReply<Data>>('POST', 'my/assistant', { locale: i18n.language, question, visit_id: visitId })
      setTurns((all) => [...all, { id: all.length, question, visit: visitId, facts, reply }])
      setText('')
      box.current?.focus()
    })
  }
  const submit = (event: FormEvent) => { event.preventDefault(); ask(text) }
  const pages: Record<string, [string, string]> = {
    check_in: [visitId ? `/visit/${visitId}/check-in` : '/checkin', t('checkin.bar')],
    visit: [`/visit/${visitId}`, t('ask.toVisit')], options: [`/visit/${visitId}/options`, t('turn.options')],
    time: [`/visit/${visitId}/time`, t('day.add')], settings: ['/settings', t('home.settings')],
  }
  return (
    <Screen title={t('ask.title')} band={<Band title={t('ask.heading')} crumbs={[[t('back'), from ?? (visitId ? `/visit/${visitId}` : '/')], [t('ask.title')]]}><p>{t('ask.intro')}</p></Band>} aside={
      <>
        <Card>
          <h2 id="ask-topics">{t('ask.topics')}</h2>
          {(['checkIn', 'ahead', 'miss', 'plans'] as const).map((key) => (
            <Button key={key} look="secondary" size="desk" className="!justify-between gap-3 !px-4 !text-left" disabled={busy} onClick={() => ask(t(`ask.topic.${key}`))}>
              <span className="min-w-0">{t(`ask.topic.${key}`)}</span><Icon name="next" size={20} /></Button>
          ))}
        </Card>
        <Note icon="bell" title={t('ask.human')}>{t('ask.humanText')}</Note>
      </>
    }>
      {visitId && !v && <ErrorNote code={visit.error} />}
      <ol role="log" aria-label={t('ask.log')} className="flex flex-col gap-5 empty:hidden">
        {turns.map(({ id, question, facts: then, reply }) => {
          const { data } = reply
          const page = data.navigation ? pages[data.navigation] : null
          return (
            <li key={id} className="flex flex-col gap-3">
              <p className="self-end rounded-card rounded-br-sm bg-brand px-4 py-3 text-white">{question}</p>
              <div className="flex flex-col gap-3 rounded-card rounded-tl-sm bg-white p-5 shadow-card lg:mr-16">
                {data.points.map((p, i) => <p key={p.key + i} className={i ? '' : 'font-semibold'}>{pointText('answers', p)}</p>)}
                {data.as_of && <p className="text-sm text-muted">{t('turn.updated', { time: clockTime(data.as_of) })}</p>}
                {data.as_of && then !== facts && <p className="font-semibold text-warn">{t('ask.old')}</p>}
                {data.needs_visit && visits?.map((v) => (
                  <Button key={v.id} look="secondary" onClick={() => choose(v.id, question)}>{when(v.date, v.slot)}, {doctorAndRoom(v.doctor)}</Button>
                ))}
                {data.needs_visit && visits?.length === 0 && <p>{t('ask.noVisits')}</p>}
                {page && <LinkButton look="secondary" to={page[0]}>{page[1]}</LinkButton>}
                <ReadAloud text={data.points.map((p) => pointText('answers', p)).join(' ')} />
                <Source reply={reply} />
              </div>
            </li>
          )
        })}
      </ol>
      <form onSubmit={submit} className="flex flex-col gap-3 rounded-card bg-white p-5 shadow-card lg:p-7">
        <label className="flex flex-col gap-2 font-semibold">{t('ask.label')}
          <textarea ref={box} rows={3} maxLength={300} className="field" value={text} onChange={(e) => setText(e.target.value)} aria-describedby="ask-hint" />
        </label>
        <p id="ask-hint" className="text-sm text-muted">{t('ask.hint')}</p>
        <Dictate text={text} setText={setText} />
        <ErrorNote code={error} />
        <Button type="submit" disabled={busy || !text.trim()}>{busy ? t('ai.working') : t('ask.send')}</Button>
      </form>
    </Screen>
  )
}
