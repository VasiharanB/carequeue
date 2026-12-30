import { useLoad, useSession } from '../lib/session'
import { FeedbackThemes, Numbers } from './Insights'
import { Page, Panel } from './StaffApp'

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
  const admin = useSession().user?.role === 'admin'
  const data = useLoad<Data>('staff/report').data
  if (!data) return null
  const worst = Math.max(...data.doctors.map((d) => d.delay_minutes), 1)
  const tiles: [string, string][] = [
    [String(data.doctors.reduce((n, d) => n + d.waiting, 0)), 'waiting now'],
    [data.median_wait === null ? 'None yet' : `${data.median_wait} min`, 'typical wait today (median)'],
    [`${data.moves_confirmed} of ${data.moves_requested}`, 'time changes confirmed today'],
    [String(data.clashes), 'waiting with a time clash'],
  ]
  return (
    <Page title="Today’s overview" sub="Counted live from today’s queues.">
      <div className="flex flex-wrap gap-4">
        {tiles.map(([value, name]) => (
          <div key={name} className="flex flex-[1_1_200px] flex-col rounded-2xl border-[1.5px] border-line bg-white px-6 py-5">
            <span className="text-4xl leading-[2.75rem] font-extrabold">{value}</span><span>{name}</span>
          </div>
        ))}
      </div>
      {admin && <Numbers facts={JSON.stringify(data)} />}
      <Panel title="Announced delay by doctor">
        {data.doctors.map((d) => (
          <div key={d.doctor} className="flex items-center gap-3">
            <span className="w-20 flex-none">{d.doctor}</span>
            <div className="h-7 flex-1" aria-hidden="true">
              {d.delay_minutes > 0 && <div className="h-7 rounded-r-md bg-brand" style={{ width: `${(d.delay_minutes / worst) * 100}%` }} />}
            </div>
            <strong className="w-20 flex-none text-right">{d.delay_minutes ? `${d.delay_minutes} min` : 'None'}</strong>
          </div>
        ))}
      </Panel>
      <Panel title="By doctor">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Numbers by doctor">
          <table className="w-full text-left">
            <thead><tr className="text-sm text-muted">{['Doctor', 'Seen', 'Waiting', 'Missed call', 'Typical wait'].map((h) => <th key={h} scope="col" className="py-2 pr-4">{h}</th>)}</tr></thead>
            <tbody>{data.doctors.map((d) => (
              <tr key={d.doctor} className="border-t border-line"><th scope="row" className="py-3 pr-4">{d.doctor}</th>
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
      {admin && <FeedbackThemes />}
    </Page>
  )
}
