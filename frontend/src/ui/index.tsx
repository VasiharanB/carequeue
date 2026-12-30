import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { clockRange, clockTime, minutes } from '../lib/time'
import type { Clash, Estimate } from '../lib/types'

const paths = {
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="M4 12.5l5 5L20 6.5" />,
  alert: <><path d="M12 4L2.5 20h19z" /><path d="M12 10v4.5M12 17.4v.1" /></>,
  bell: <path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4" />,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" /></>,
}
export type IconName = keyof typeof paths

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
    {paths[name]}
  </svg>
)

const base = 'inline-flex items-center justify-center text-center font-bold leading-tight disabled:cursor-not-allowed'
const looks = {
  primary: 'look-primary bg-brand text-white hover:bg-[#8f2f1c] disabled:bg-neutral-soft disabled:text-muted',
  secondary: 'border-[1.5px] border-control bg-white text-ink hover:bg-neutral-soft disabled:text-muted',
  quiet: 'look-quiet text-brand underline underline-offset-4 disabled:text-muted',
}
const sizes = { phone: 'min-h-14 rounded-[28px] px-5 py-3 text-[1.1875rem]', desk: 'min-h-12 rounded-3xl px-[22px] py-2.5' }
type Look = { look?: keyof typeof looks; size?: keyof typeof sizes }

export const Button = ({ look = 'primary', size = 'phone', className = '', ...rest }:
  Look & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={`${base} ${looks[look]} ${sizes[size]} ${className}`} {...rest} />
)
export const LinkButton = ({ look = 'primary', size = 'phone', className = '', to, children }:
  Look & { to: string; className?: string; children: ReactNode }) => (
  <Link to={to} className={`${base} ${looks[look]} ${sizes[size]} ${className}`}>{children}</Link>
)

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`flex flex-col gap-3 rounded-[20px] bg-white p-5 lg:rounded-3xl lg:p-7 lg:shadow-[0_1px_2px_#14262b14,0_14px_34px_-14px_#14262b40] ${className}`}>{children}</section>
)

const tones = {
  info: 'bg-neutral-soft text-ink', warn: 'bg-warn-soft text-warn',
  good: 'bg-good-soft text-good', brand: 'bg-brand-soft text-brand',
}
export type Tone = keyof typeof tones

export const fields = {
  kaavi: 'bg-brand text-white', peacock: 'bg-peacock text-white', turmeric: 'bg-turmeric text-ink',
}
export type Field = keyof typeof fields

export const Note = ({ tone = 'info', icon, title, children, live }:
  { tone?: Tone; icon: IconName; title: string; children?: ReactNode; live?: boolean }) => (
  <div className={`flex gap-3 rounded-2xl p-4 ${tones[tone]}`} role={live ? 'status' : undefined}>
    <Icon name={icon} />
    <div className="flex min-w-0 flex-col gap-1">
      <strong>{title}</strong>
      {children && <span className="text-ink">{children}</span>}
    </div>
  </div>
)

export const Chip = ({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-sm font-bold ${tones[tone]}`}>
    {children}
  </span>
)

export function ErrorNote({ code }: { code: string | null }) {
  const { t } = useTranslation()
  if (!code) return null
  const key = `error.${code}`
  return (
    <div role="alert" className={`flex gap-3 rounded-2xl p-4 ${tones.warn}`}>
      <Icon name="alert" />
      <strong>{t(key as 'error.error', { defaultValue: t('error.error') })}</strong>
    </div>
  )
}

export function Steps({ items }: { items: { state: 'done' | 'now' | 'next'; title: string; text?: string }[] }) {
  return (
    <ol className="flex flex-col gap-4">
      {items.map((s) => (
        <li key={s.title} className="flex items-start gap-3" aria-current={s.state === 'now' ? 'step' : undefined}>
          <span className={`flex size-6 flex-none items-center justify-center rounded-full bg-white ${
            s.state === 'done' ? '!bg-good text-white' : s.state === 'now' ? 'border-[6px] border-brand' : 'border-2 border-control'}`}>
            {s.state === 'done' && <Icon name="check" size={16} />}
          </span>
          <div><strong>{s.title}</strong>{s.text && <p className="text-sm text-muted">{s.text}</p>}</div>
        </li>
      ))}
    </ol>
  )
}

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

/** The day on one line: doctor, other appointments, where they clash, and when the patient must leave. */
export function DayStrip({ lanes, limits }: { lanes: Lane[]; limits: Limit[] }) {
  const points = [...lanes.flatMap((l) => [l.start, l.end]), ...limits.map((l) => l.at)]
  if (!points.length) return null
  const from = Math.floor(Math.min(...points) / 30) * 30
  const to = Math.max(Math.ceil((Math.max(...points) + 10) / 30) * 30, from + 90)
  const x = (at: number) => ((Math.min(Math.max(at, from), to) - from) / (to - from)) * 100
  const doctor = lanes.find((l) => l.kind === 'doctor')

  // Where the doctor visit overlaps another appointment, or runs past a limit.
  const clashes: [number, number][] = []
  if (doctor) {
    const spans = lanes.filter((l) => l !== doctor)
      .map((l): [number, number] => [Math.max(doctor.start, l.start), Math.min(doctor.end, l.end)])
    if (limits.length) spans.push([Math.max(doctor.start, Math.min(...limits.map((l) => l.at))), doctor.end])
    for (const [a, b] of spans.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])) {
      const last = clashes.at(-1)
      if (last && a <= last[1]) last[1] = Math.max(last[1], b)
      else clashes.push([a, b])
    }
  }
  const step = to - from > 240 ? 120 : 60
  const ticks: number[] = []
  for (let at = Math.ceil(from / 60) * 60; at <= to; at += step) ticks.push(at)
  const band = 'absolute -inset-y-1.5'
  const place = ([a, b]: [number, number]) => ({ left: `min(${x(a)}%, calc(100% - 8px))`, width: `max(${x(b) - x(a)}%, 8px)` })
  const colour = (lane: Lane) => (lane.kind === 'doctor' ? 'bg-brand' : 'bg-peacock')

  return (
    <div>
      {/* Names and times sit above the picture, so the clash band never covers words. */}
      <ul className="mb-4 flex flex-col gap-1.5 text-sm">
        {lanes.map((lane) => (
          <li key={lane.name + lane.start} className="flex flex-wrap justify-between gap-x-3">
            <strong className="flex min-w-0 items-center gap-[7px]"><span className={`size-3 flex-none rounded-full ${colour(lane)}`} />{lane.name}</strong>
            <span className="ml-auto text-right">{clockRange(lane.start, lane.end)}</span>
          </li>
        ))}
      </ul>
      <div className="relative flex flex-col gap-2" aria-hidden="true">
        {limits.map((l) => (
          <div key={l.label} className={`${band} border-l-[3px] border-dotted border-ink`} style={{ left: `${x(l.at)}%` }} />
        ))}
        {clashes.map((c) => <div key={c[0]} className={`${band} rounded-lg bg-turmeric`} style={place(c)} />)}
        {lanes.map((lane) => (
          <div key={lane.name + lane.start} className="relative h-[22px]">
            <div className="absolute inset-x-0 top-[9px] h-1 rounded-sm bg-neutral-soft" />
            <div className={`absolute inset-y-0 min-w-3 rounded-[11px] ${colour(lane)}`}
              style={{ left: `${x(lane.start)}%`, width: `${x(lane.end) - x(lane.start)}%` }} />
          </div>
        ))}
        {clashes.map((c) => <div key={c[0]} className={`${band} rounded-lg border-[3px] border-ink`} style={place(c)} />)}
      </div>
      <div className="relative mt-3 h-5 text-[0.9375rem] leading-5 text-muted" aria-hidden="true">
        {ticks.map((at) => (
          <span key={at} className="absolute whitespace-nowrap" style={{ left: `${x(at)}%`, transform: `translateX(-${x(at)}%)` }}>
            {clockTime(at).replace(':00', '')}
          </span>
        ))}
      </div>
      {limits.map((l) => (
        <div key={l.label} className="flex text-[0.9375rem]">
          <strong className="relative" style={{ left: `${x(l.at)}%`, transform: `translateX(-${x(l.at)}%)` }}>{l.label}</strong>
        </div>
      ))}
    </div>
  )
}

export function FitChip({ conflicts }: { conflicts: Clash[] }) {
  const { t } = useTranslation()
  if (!conflicts.length) return <Chip tone="good">{t('options.fits')}</Chip>
  const sure = conflicts.some((c) => c.level === 'likely' && c.kind !== 'commitment')
  return <Chip tone="warn">{sure ? t('day.clash') : t('day.overlap')}</Chip>
}

export const Radios = <T extends string>({ name, label, value, onChange, choices }: {
  name: string; label: string; value: T | ''; onChange: (value: T) => void; choices: [T, string][]
}) => (
  <fieldset>
    <legend className="pb-1 font-bold">{label}</legend>
    {choices.map(([key, text]) => (
      <label key={key} className="flex min-h-12 items-center gap-3">
        <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />{text}
      </label>
    ))}
  </fieldset>
)
