import { useLoad, useSession } from '../lib/session'
import { useConfig } from '../lib/config'
import { FeedbackThemes, Numbers } from './Insights'
import { Columns, Page, Panel, Tiles } from './StaffApp'

interface Data {
  doctors: { doctor: string; seen: number; waiting: number; missed: number; median_wait: number | null; delay_minutes: number; delays: number }[]
  median_wait: number | null
  moves_requested: number
  moves_confirmed: number
  help_requests: number
  clashes: number
  feedback_count: number
  feedback_knew_wait: number
  comments: string[]
}

export function Report() {
  const config = useConfig()
  const admin = useSession().user?.role === 'admin'
  const data = useLoad<Data>('staff/report').data
  if (!data) return null
  const worst = Math.max(...data.doctors.map((d) => d.delay_minutes), 1)
  const waiting = data.doctors.reduce((n, d) => n + d.waiting, 0)
  const main = (
    <>
      <Panel title="Announced delay by doctor">
        {data.doctors.map((d) => (
          <div key={d.doctor} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="w-full sm:w-52">{d.doctor}</span>
            <div className="h-5 flex-1" aria-hidden="true">
              {d.delay_minutes > 0 && <div className="h-5 rounded-md bg-brand" style={{ width: `${(d.delay_minutes / worst) * 100}%` }} />}
            </div>
            <strong className="w-20 flex-none text-right">{d.delay_minutes ? `${d.delay_minutes} min` : 'None'}</strong>
          </div>
        ))}
      </Panel>
      <Panel title="By doctor">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Numbers by doctor">
          <table className="w-full text-left max-sm:text-sm">
            <thead><tr className="text-sm text-muted">{['Doctor', 'Seen', 'Waiting', 'Missed', 'Usual wait'].map((h) => <th key={h} scope="col" className="py-2 pr-2 align-bottom last:pr-0 sm:pr-4">{h}</th>)}</tr></thead>
            <tbody>{data.doctors.map((d) => (
              <tr key={d.doctor} className="border-t border-line"><th scope="row" className="py-3 pr-2 sm:pr-4 sm:whitespace-nowrap">{d.doctor}</th>
                <td>{d.seen}</td><td>{d.waiting}</td><td>{d.missed}</td><td>{d.median_wait === null ? 'None yet' : `${d.median_wait} min`}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </Panel>
      <Panel title="What patients said">
        {data.feedback_count === 0 ? <p className="text-muted">No feedback yet.</p>
          : <p>{data.feedback_knew_wait} of {data.feedback_count} knew what was happening the whole time.</p>}
        {data.comments.map((c, i) => <blockquote key={i} className="border-l-4 border-line pl-4">{c}</blockquote>)}
      </Panel>
      {admin && config && <FeedbackThemes demo={config.demo} />}
    </>
  )
  return (
    <Page title="Today’s overview" sub="Counted live from today’s queues.">
      <Tiles items={[
        ['Waiting now', String(waiting), waiting === 1 ? '1 person in all queues' : 'In all queues'],
        ['Typical wait today', data.median_wait === null ? 'None yet' : `${data.median_wait} min`, 'Median for everyone called'],
        ['Time changes confirmed', `${data.moves_confirmed} of ${data.moves_requested}`, 'Asked for today'],
        ['Waiting with a time clash', String(data.clashes), 'Their plans may overlap the visit'],
      ]} />
      {admin ? <Columns wide={main} side={<Numbers facts={JSON.stringify(data)} />} /> : main}
    </Page>
  )
}
