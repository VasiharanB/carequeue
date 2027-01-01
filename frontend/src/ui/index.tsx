import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Clash } from '../lib/types'
import { Icon, type IconName } from './icons'

export { Icon, type IconName }

/** The mark: a clock in the shape of a C, and the one amber dot. */
export const Logo = ({ size = 36 }: { size?: number }) => (
  <img src="/icon.svg" width={size} height={size} alt="" className="flex-none" />
)

const base = 'inline-flex items-center justify-center rounded-control text-center font-semibold leading-tight disabled:cursor-not-allowed'
const looks = {
  primary: 'btn look-primary bg-brand text-white hover:bg-brand-dark disabled:bg-neutral-soft disabled:text-muted',
  secondary: 'btn border-[1.5px] border-control bg-white text-ink hover:bg-neutral-soft disabled:text-muted',
  quiet: 'text-brand hover:text-brand-dark disabled:text-muted',
}
const sizes = { phone: 'min-h-[54px] px-6 py-3', desk: 'min-h-[46px] px-5 py-2' }
type Look = { look?: keyof typeof looks; size?: keyof typeof sizes }

export const Button = ({ look = 'primary', size = 'phone', className = '', ...rest }:
  Look & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={`${base} ${looks[look]} ${sizes[size]} ${className}`} {...rest} />
)
export const LinkButton = ({ look = 'primary', size = 'phone', className = '', to, state, children }:
  Look & { to: string; state?: unknown; className?: string; children: ReactNode }) => (
  <Link to={to} state={state} className={`${base} ${looks[look]} ${sizes[size]} ${className}`}>{children}</Link>
)

/** A text link with an arrow, for "see all" */
export const MoreLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-brand hover:text-brand-dark">{children}<Icon name="arrow" size={19} /></Link>
)

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`flex min-w-0 flex-col gap-3 rounded-card bg-white p-5 shadow-card lg:p-7 ${className}`}>{children}</section>
)

/** The one "what to do now" card on a page. */
export const NowCard = ({ icon, title, children, live }: { icon: IconName; title: string; children?: ReactNode; live?: boolean }) => (
  <section role={live ? 'status' : undefined} className="flex flex-col gap-3 rounded-card bg-brand-tint p-5 lg:p-7">
    <span className="text-brand"><Icon name={icon} size={32} /></span>
    <h2 className="!text-2xl !leading-[1.25]">{title}</h2>
    {children}
  </section>
)

const tones = {
  info: 'bg-neutral-soft text-ink', warn: 'bg-warn-soft text-warn', good: 'bg-good-soft text-good',
  brand: 'bg-brand-tint text-brand', soft: 'bg-brand-soft text-brand', danger: 'bg-danger-soft text-danger',
}
export type Tone = keyof typeof tones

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
    {(tone === 'good' || tone === 'warn') && <span aria-hidden="true" className="size-2 flex-none rounded-full bg-current" />}{children}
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
