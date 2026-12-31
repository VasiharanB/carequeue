import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Clash } from '../lib/types'

const paths = {
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="M4 12.5l5 5L20 6.5" />,
  alert: <><path d="M12 4L2.5 20h19z" /><path d="M12 10v4.5M12 17.4v.1" /></>,
  bell: <path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4" />,
  ask: <path d="M4 5h16v11H11l-5 4v-4H4z" />,
  bones: <path d="M8 10l6 6a2.6 2.6 0 104 2 2.6 2.6 0 10-2-4l-6-6a2.6 2.6 0 10-4-2 2.6 2.6 0 102 4z" />,
  calendar: <path d="M4 6.5h16V20H4zM4 11h16M8.5 3.5v5M15.5 3.5v5" />,
  chart: <path d="M5 20v-7M12 20V5M19 20v-10" />,
  doctor: <><path d="M6 4H4.5v5a4.5 4.5 0 009 0V4H12M9 13.5v2a4.5 4.5 0 009 0V14" /><circle cx="18" cy="11.7" r="2.2" /></>,
  door: <path d="M6 20.5V3.5h12v17M3.5 20.5h17M14.5 12v.2" />,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  inbox: <path d="M3.5 13.5L6.5 5h11l3 8.5V19h-17zM3.5 13.5H9l1.2 2.5h3.6l1.2-2.5h5.5" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6v.1M4.5 12v.1M4.5 18v.1" />,
  scan: <path d="M4 8.5V4h4.5M15.5 4H20v4.5M20 15.5V20h-4.5M8.5 20H4v-4.5M8 12h8" />,
  settings: <><path d="M3.5 8H9M14 8h6.5M3.5 16h7M15.5 16h5" /><circle cx="11.5" cy="8" r="2.5" /><circle cx="13" cy="16" r="2.5" /></>,
  test: <path d="M9 3.5h6M10 3.5V10l-4.6 8.2A1.6 1.6 0 006.8 20.5h10.4a1.6 1.6 0 001.4-2.300L14 10V3.500M8 15h8" />,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" /></>,
}
export type IconName = keyof typeof paths

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
    {paths[name]}
  </svg>
)

/** The mark: a clock in the shape of a C, and the one amber dot. */
export const Logo = ({ size = 36 }: { size?: number }) => (
  <img src="/icon.svg" width={size} height={size} alt="" className="flex-none" />
)

const base = 'inline-flex items-center justify-center rounded-control text-center font-semibold leading-tight disabled:cursor-not-allowed'
const looks = {
  primary: 'look-primary bg-brand text-white hover:bg-brand-dark disabled:bg-neutral-soft disabled:text-muted',
  secondary: 'border-[1.5px] border-control bg-white text-ink hover:bg-neutral-soft disabled:text-muted',
  quiet: 'text-brand underline-offset-4 hover:underline disabled:text-muted',
}
const sizes = { phone: 'min-h-14 px-6 py-3', desk: 'min-h-[46px] px-5 py-2' }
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
  <section className={`flex min-w-0 flex-col gap-3 rounded-card bg-white p-5 shadow-card lg:p-7 ${className}`}>{children}</section>
)

/** The one "what to do now" card on a website page. */
export const NowCard = ({ icon, title, children, live }: { icon: IconName; title: string; children?: ReactNode; live?: boolean }) => (
  <section role={live ? 'status' : undefined} className="on-dark flex flex-col gap-3 rounded-card bg-brand-dark p-5 text-white lg:p-7">
    <Icon name={icon} size={28} />
    <h2 className="!text-2xl !leading-[1.25]">{title}</h2>
    {children}
  </section>
)

const tones = {
  info: 'bg-neutral-soft text-ink', warn: 'bg-warn-soft text-warn', good: 'bg-good-soft text-good',
  brand: 'bg-brand-tint text-brand', soft: 'bg-brand-soft text-brand', danger: 'bg-danger-soft text-danger',
}
export type Tone = keyof typeof tones

/** The news at the top of a page: what happened, in colour, with the page's main heading. */
export const Banner = ({ tone, icon, title, children, live, lang }:
  { tone: Tone; icon: IconName; title: string; children?: ReactNode; live?: boolean; lang?: string }) => (
  <div role={live ? 'alert' : undefined} className={`flex flex-col gap-2 rounded-card p-5 lg:flex-row lg:items-start lg:gap-5 lg:p-8 ${tones[tone]}`}>
    <Icon name={icon} size={32} />
    <div className="flex min-w-0 flex-col gap-1.5 text-ink"><h1 lang={lang}>{title}</h1>{children}</div>
  </div>
)

/** A small coloured square behind an icon */
export const Tile = ({ icon }: { icon: IconName }) => (
  <span className="flex size-12 flex-none items-center justify-center rounded-control bg-brand-tint text-brand"><Icon name={icon} /></span>
)

export const Note = ({ tone = 'soft', icon, title, children, live }:
  { tone?: Tone; icon: IconName; title: string; children?: ReactNode; live?: boolean }) => (
  <div className={`flex gap-3 rounded-card p-5 ${tones[tone]}`} role={live ? 'status' : undefined}>
    <Icon name={icon} />
    <div className="flex min-w-0 flex-col gap-1">
      <strong className="text-ink">{title}</strong>
      {children && <span className="text-ink">{children}</span>}
    </div>
  </div>
)

export const Chip = ({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-sm font-semibold ${tones[tone]}`}>
    {children}
  </span>
)

export function ErrorNote({ code }: { code: string | null }) {
  const { t } = useTranslation()
  if (!code) return null
  const key = `error.${code}`
  return (
    <div role="alert" className={`flex gap-3 rounded-card p-4 ${tones.warn}`}>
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
            s.state === 'done' ? '!bg-brand text-white' : s.state === 'now' ? 'border-2 border-brand' : '!bg-line'}`}>
            {s.state === 'done' && <Icon name="check" size={16} />}
          </span>
          <div><strong>{s.title}</strong>{s.text && <p className="text-sm text-muted">{s.text}</p>}</div>
        </li>
      ))}
    </ol>
  )
}

export function FitChip({ conflicts }: { conflicts: Clash[] }) {
  const { t } = useTranslation()
  if (!conflicts.length) return <Chip tone="good">{t('options.fits')}</Chip>
  const sure = conflicts.some((c) => c.level === 'likely' && c.kind !== 'commitment')
  return <Chip tone="warn">{sure ? t('day.clash') : t('day.overlap')}</Chip>
}

/** One choice of a few. The whole box can be pressed. */
export const Radios = <T extends string>({ name, label, value, onChange, choices, row }: {
  name: string; label: ReactNode; value: T | ''; onChange: (value: T) => void; choices: [T, string, string?][]; row?: boolean
}) => (
  <fieldset>
    <legend className="pb-2 font-semibold">{label}</legend>
    <div className={`grid gap-2 ${row ? 'sm:grid-cols-2' : ''}`}>
      {choices.map(([key, text, lang]) => (
        <label key={key} lang={lang} className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-control border-[1.5px] border-control bg-white px-4 py-2.5 has-checked:border-brand has-checked:bg-brand-soft has-checked:font-semibold">
          <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />{text}
        </label>
      ))}
    </div>
  </fieldset>
)
