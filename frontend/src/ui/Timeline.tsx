import { clockRange, clockTime, minutes } from '../lib/time'
import type { Estimate } from '../lib/types'

export interface Lane {
  name: string
  start: number
  end: number
  kind: 'doctor' | 'other'
}
export interface Limit {
  label: string
  at: number
}

export const doctorLane = (name: string, e: Estimate): Lane => ({
  name, start: minutes(e.start_low), end: minutes(e.finish_high), kind: 'doctor',
})

type Span = [number, number]

/** The parts of a row to mark: where the doctor and another appointment meet, or the visit runs past a limit. */
function clashesOf(lane: Lane, lanes: Lane[], limits: Limit[]) {
  const against = lanes.filter((l) => (l.kind === 'doctor') !== (lane.kind === 'doctor'))
  const spans = against.map((l): Span => [Math.max(lane.start, l.start), Math.min(lane.end, l.end)])
  if (lane.kind === 'doctor' && limits.length) spans.push([Math.max(lane.start, Math.min(...limits.map((l) => l.at))), lane.end])
  const found: Span[] = []
  for (const [a, b] of spans.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])) {
    const last = found.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else found.push([a, b])
  }
  return found
}

/** The day, one row for each appointment. Every name and time is in words; the bars are only the picture. */
export function Timeline({ lanes, limits }: { lanes: Lane[]; limits: Limit[] }) {
  const points = [...lanes.flatMap((l) => [l.start, l.end]), ...limits.map((l) => l.at)]
  if (!points.length) return null
  const from = Math.floor(Math.min(...points) / 60) * 60
  const to = Math.max(Math.ceil((Math.max(...points) + 20) / 30) * 30, from + 120)
  const x = (at: number) => ((Math.min(Math.max(at, from), to) - from) / (to - from)) * 100
  const step = to - from > 240 ? 120 : 60
  const ticks: number[] = []
  for (let at = from; at < to; at += step) ticks.push(at)
  const place = ([a, b]: Span) => ({ left: `${x(a)}%`, width: `max(${x(b) - x(a)}%, 6px)` })
  // Words stay inside the picture: at the left edge they start at the line, at the right edge they end there.
  const words = (at: number) => ({ left: `${x(at)}%`, transform: `translateX(-${x(at)}%)` })
  const axis = (className: string) => (
    <div className={`relative h-6 text-sm text-muted ${className}`} aria-hidden="true">
      {ticks.map((at) => <span key={at} className="absolute whitespace-nowrap" style={words(at)}>{clockTime(at).replace(':00', '')}</span>)}
    </div>
  )
  const beside = '@min-[480px]:ml-[11.5rem]'
  return (
    <div className="@container">
      {axis(`hidden @min-[480px]:block ${beside}`)}
      <div className="relative py-1.5">
        <div aria-hidden="true" className={`absolute inset-y-0 right-0 left-0 hidden @min-[480px]:block @min-[480px]:left-[11.5rem]`}>
          {ticks.map((at) => <span key={at} className="absolute inset-y-0 w-px bg-line" style={{ left: `${x(at)}%` }} />)}
        </div>
        <ul className="relative flex flex-col gap-3.5">
          {lanes.map((lane) => (
            <li key={lane.name + lane.start} className="flex flex-col gap-1 @min-[480px]:flex-row @min-[480px]:items-center @min-[480px]:gap-0">
              <p className="flex max-w-full flex-wrap gap-x-4 pr-2 text-sm @min-[480px]:w-[11.5rem] @min-[480px]:flex-none @min-[480px]:flex-col">
                <strong>{lane.name}</strong><span className="text-muted">{/* The bar runs from the earliest call to the latest finish, so its words say so. */}
                  {clockRange(lane.start, lane.end, lane.kind === 'doctor' ? 'day.span' : 'range')}</span>
              </p>
              <div aria-hidden="true" className="relative h-7 min-w-0 flex-1 @max-[479px]:flex-none rounded-lg bg-neutral-soft @min-[480px]:h-8">
                <div className={`absolute inset-y-0 rounded-lg ${lane.kind === 'doctor' ? 'bg-brand' : 'bg-brand-dark'}`} style={place([lane.start, lane.end])} />
                {clashesOf(lane, lanes, limits).map((c) => (
                  <div key={c[0]} data-clash className="absolute inset-y-0 box-border border-[1.5px] border-ink bg-clash" style={place(c)} />
                ))}
                {/* One piece for each row, so the line never runs through a name or a time. */}
                {limits.map((l) => <span key={l.label} className="absolute -inset-y-1 -ml-px w-0.5 bg-ink @min-[480px]:-inset-y-3" style={{ left: `${x(l.at)}%` }} />)}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className={beside}>
        {limits.map((l) => (
          <p key={l.label} className="flex text-sm"><strong className="relative" style={words(l.at)}>{l.label}</strong></p>
        ))}
      </div>
      {axis('@min-[480px]:hidden')}
    </div>
  )
}
