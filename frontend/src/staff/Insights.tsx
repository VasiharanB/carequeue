import { useState } from 'react'
import { useAi } from '../lib/ai'
import { clockTime, dayName } from '../lib/time'
import { Button, Chip } from '../ui'
import { AiSource } from './AiSource'
import { Panel, Problem } from './StaffApp'

interface Insight { evidence: string; check: string; value: number | null; of?: number; doctors?: string[] }

const questions: [string, string][] = [
  ['overview', 'What should I look at first?'], ['longest_delay', 'Which queue has the longest announced delay now?'],
  ['moves', 'How many time changes were confirmed today?'], ['typical_wait', 'How long is the typical wait today?'],
  ['clashes_now', 'Who is waiting with a time clash now?'], ['help_today', 'How many patients asked for help today?'],
]
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`
/** The sentence, and which number on this page it comes from. The number is the clinic’s, not the AI’s. */
function describe({ evidence, value, of, doctors }: Insight): [string, string] {
  const n = value ?? 0
  switch (evidence) {
    case 'longest_delay': return [n ? `${doctors?.join(' and ')} ${doctors?.length === 1 ? 'has' : 'share'} the longest announced delay, about ${n} minutes.` : 'No doctor has an announced delay.', 'Announced delay by doctor, now']
    case 'clashes_now': return [`${people(n)} waiting ${n === 1 ? 'has' : 'have'} a time clash.`, 'Waiting with a time clash, now']
    case 'typical_wait': return [value === null ? 'Nobody has been called yet, so there is no typical wait.' : `The typical wait is ${n} minutes.`, 'Median wait for everyone called today']
    case 'moves': return [of ? `${n} of ${of} time changes asked for today ${n === 1 ? 'is' : 'are'} confirmed.` : 'Nobody has asked for a time change today.', 'Time changes asked for today']
    case 'help_today': return [`${people(n)} asked reception for help today.`, 'Help requests made today']
    case 'missed_now': return [`${people(n)} missed the call and ${n === 1 ? 'has' : 'have'} not rejoined.`, 'Missed calls, now']
    case 'waiting_now': return [`${people(n)} ${n === 1 ? 'is' : 'are'} waiting.`, 'Waiting in all queues, now']
    default: return [`${people(n)} ${n === 1 ? 'has' : 'have'} been seen today.`, 'Finished visits today']
  }
}
const checks: Record<string, string> = {
  notice_current: 'Is the delay notice still right?', clashing_patients: 'Has someone spoken to the patients with a clash?',
  free_slots: 'Are there free times to offer?', wait_expected: 'Is this what patients were told to expect?',
  open_moves: 'Is a request still waiting for an answer?', open_help: 'Is a help request still open?',
  call_method: 'Could they hear or see the call?', spread: 'Is one queue much longer than the others?',
}

/** `facts` is the page’s own report. A change there removes the old explanation. */
export function Numbers({ facts }: { facts: string }) {
  const [question, setQuestion] = useState('overview')
  const { reply, busy, error, outdated, ask, clear } = useAi<{ as_of: string; insights: Insight[] }>(facts)
  return (
    <Panel title="Explain today’s numbers">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-[1_1_300px] flex-col gap-2 font-semibold">Question
          <select className="field" value={question} disabled={busy} onChange={(e) => { setQuestion(e.target.value); clear() }}>
            {questions.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
          </select></label>
        <Button size="desk" look="secondary" disabled={busy} onClick={() => ask('staff/ai/operations', { question })}>{busy ? 'One moment' : 'Explain'}</Button>
      </div>
      <Problem code={error} />
      <div role="status" className="flex flex-col gap-3 empty:hidden">
        {outdated && !busy && <p className="font-semibold text-warn">The numbers changed. Ask again for the latest.</p>}
        {reply?.data.insights.map((i) => {
          const [text, source] = describe(i)
          return (
            <div key={i.evidence} className="flex flex-col gap-1 border-l-4 border-brand pl-4">
              <strong>{text}</strong><span>Worth checking: {checks[i.check]}</span>
              <span className="text-sm text-muted">{source}. Read at {clockTime(reply.data.as_of)}.</span>
            </div>
          )
        })}
        {reply?.reason_code === 'no_data' && <p>There is not enough data yet for an explanation.</p>}
      </div>
      {reply && reply.reason_code !== 'no_data' && <AiSource reply={reply} fallback="These come straight from the numbers on this page." />}
    </Panel>
  )
}

type Period = 'today' | 'week' | 'month' | 'sample'
interface Comment { ref: string; text: string; held: boolean; repeated: boolean; theme: string | null; sentiment: string | null }
interface Themes {
  period: Period; from: string | null; to: string | null; total: number; blank: number; left_out: number; held: number; analysed: number
  survey: { knew_wait: Record<string, number>; in_time: Record<string, number> }
  comments: Comment[]; themes: { theme: string; count: number; percent: number }[] | null
}
const themeNames: Record<string, [string, string]> = {
  wait_updates: ['Waiting updates', 'Look at when and how delay notices go out.'], language: ['Language', 'Check that every message appears in both languages.'],
  check_in: ['Check-in', 'Try the code at the door with a few phones.'], staff_help: ['Staff help', 'Share these comments with the team.'],
  accessibility: ['Accessibility', 'Show patients the larger text setting.'], other: ['Something else', 'Read these one by one.'],
}

/** The made-up sample is for practice in demo mode only. */
export function FeedbackThemes({ demo }: { demo: boolean }) {
  const [period, setPeriod] = useState<Period>(demo ? 'sample' : 'month')
  const [agreed, setAgreed] = useState(false)
  // Corrections live on this page only. The original answers are never changed.
  const [fixes, setFixes] = useState<Record<string, string>>({})
  const { reply, busy, error, ask, clear } = useAi<Themes>(period)
  const data = reply?.data
  const context = (reply as { context?: string } | null)?.context
  const open = data?.comments.filter((c) => !c.held) ?? []
  const load = (reviewed = '') => { setFixes({}); setAgreed(false); ask('staff/ai/feedback', { period, reviewed }) }
  const themeOf = (c: Comment) => fixes[c.ref] ?? c.theme ?? ''
  const fixed = Object.keys(fixes).length
  const sorted = open.filter(themeOf)
  const counts = fixed || !data?.themes
    ? Object.keys(themeNames).map((theme) => ({ theme, count: sorted.filter((c) => themeOf(c) === theme).length }))
      .filter((x) => x.count).sort((a, b) => b.count - a.count).map((x) => ({ ...x, percent: Math.round((100 * x.count) / sorted.length) }))
    : data.themes
  const needsReview = reply?.reason_code === 'needs_review' || reply?.reason_code === 'changed'
  return (
    <Panel title="Themes in feedback">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-[1_1_300px] flex-col gap-2 font-semibold">Feedback from
          <select className="field" value={period} disabled={busy} onChange={(e) => { setPeriod(e.target.value as Period); setFixes({}); setAgreed(false); clear() }}>
            {demo && <option value="sample">A made-up sample, for the demo</option>}<option value="today">Today</option>
            <option value="week">The last 7 days</option><option value="month">The last 30 days</option>
          </select></label>
        <Button size="desk" look="secondary" disabled={busy} onClick={() => load()}>{busy ? 'One moment' : period === 'sample' ? 'Find themes' : 'Show comments'}</Button>
      </div>
      <Problem code={error} />
      {data && (
        <>
          <div role="status" className="flex flex-col gap-1">
            {data.period === 'sample' && <Chip tone="warn">Made-up sample, not clinic feedback</Chip>}
            {data.from && data.to && <p>{data.from === data.to ? dayName(data.from) : `${dayName(data.from)} to ${dayName(data.to)}`}</p>}
            <p><strong>{data.total}</strong> {data.total === 1 ? 'answer' : 'answers'}: {data.blank} without a comment, {data.held} kept here for a person to read
              {data.left_out > 0 && `, ${data.left_out} older ones left out`}, {data.analysed} sorted by AI.</p>
            {data.total > 0 && <p>{data.survey.knew_wait.yes} of {data.total} knew what was happening the whole time. {data.survey.in_time.yes} finished in time, {data.survey.in_time.no} did not, {data.survey.in_time.no_limit} had no limit.</p>}
            {data.total > 0 && data.total < 10 && <p className="text-warn">This is a very small sample. Read the comments themselves.</p>}
          </div>
          {needsReview && (
            <div className="flex flex-col gap-3 rounded-card border-[1.5px] border-control p-4">
              <p>{reply.reason_code === 'changed' ? 'New feedback arrived. Read the comments again before sending them.' : 'Anyone can type a comment, so read them below before they go to Gemini.'}</p>
              <label className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                These comments are made up and name nobody</label>
              <Button size="desk" className="self-start" disabled={!agreed || busy} onClick={() => load(context)}>Send and find themes</Button>
            </div>
          )}
          {counts.length > 0 && (
            <ul className="flex flex-col gap-3">
              {counts.map((x) => (
                <li key={x.theme} className="flex flex-col gap-1">
                  <span className="flex justify-between gap-3"><strong>{themeNames[x.theme][0]}</strong><span>{x.count} of {sorted.length}, {x.percent}%</span></span>
                  <span className="h-3 rounded-md bg-brand" aria-hidden="true" style={{ width: `${x.percent}%` }} />
                  <span className="text-sm text-muted">Worth checking: {themeNames[x.theme][1]}</span>
                </li>
              ))}
            </ul>
          )}
          {fixed > 0 && <p className="font-semibold">Recounted with {fixed} of your corrections. They stay on this page only.</p>}
          {reply.reason_code === 'no_comments' ? <p>There are no comments to sort for this period.</p>
            : !needsReview && <AiSource reply={reply} fallback="Themes are not available. The counts above are still right, and you can sort comments by hand below." />}
          {data.comments.length > 0 && (
            <details open={needsReview || !data.themes || undefined}>
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand hover:text-brand-dark">Read and correct the comments</summary>
              <ul className="flex flex-col divide-y divide-line">
                {data.comments.map((c, n) => (
                  <li key={c.ref} className="flex flex-wrap items-center gap-3 py-3">
                    <p className="min-w-0 flex-[1_1_300px]">{c.text}{c.repeated && <span className="text-sm text-muted"> (same words as another)</span>}</p>
                    {c.held ? <Chip tone="warn">Not sent to AI</Chip> : (
                      <select aria-label={`Theme for comment ${n + 1}`} className="field !w-52" value={themeOf(c)} onChange={(e) => setFixes({ ...fixes, [c.ref]: e.target.value })}>
                        {!themeOf(c) && <option value="">Not sorted</option>}
                        {Object.entries(themeNames).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
                      </select>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </Panel>
  )
}
