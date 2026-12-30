import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { lines, row, type Point } from './kolamLines'

const round = (n: number) => Number(n.toFixed(1))

/*
 * A kolam is a line drawn around dots. Each dot is a person in the queue, one
 * line loops around everyone, and you are the gold dot. This works for any set
 * of joined dots on a grid, so one ring, a row or a diamond all use it.
 */
interface KolamProps {
  points: Point[]
  gap: number
  /** Index of the gold dot */
  you?: number
  /** More gold dots */
  gold?: number[]
  labels?: (string | number)[]
  /** Read aloud. Leave out for decoration. */
  label?: string
  dot?: string
  dotSize?: number
  line?: string
  youDot?: string
  width?: number
  className?: string
}

export function Kolam({ points, gap, you, gold = [], labels, label, dot = '#f6d5cb', dotSize = gap * 0.12, width = 4, line = '#fff', youDot = 'var(--color-turmeric)', className = '' }: KolamProps) {
  const id = useId()
  const { centre, rings, paths, radius } = lines(points, gap)
  const w = (Math.max(...points.map((p) => p[0])) + 1) * gap + 6
  const h = (Math.max(...points.map((p) => p[1])) + 1) * gap + 6
  return (
    <svg viewBox={`-3 -3 ${w} ${h}`} width={w} height={h} className={`block h-auto max-w-full flex-none ${className}`}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {/* A new number of dots is a new drawing, so the line draws itself again. */}
      <g key={points.length} className="kolam-line" fill="none" stroke={line} strokeWidth={width} strokeLinecap="round">
        {rings.map(([x, y]) => <circle key={`${x},${y}`} pathLength={1} cx={x} cy={y} r={radius} />)}
        {paths.map((d) => <path key={d} pathLength={1} d={d} />)}
      </g>
      {centre.map(([x, y], i) => (
        <g key={id + i}>
          <circle cx={round(x)} cy={round(y)} r={round(i === you && !labels ? dotSize * 1.7 : dotSize)}
            fill={i === you || gold.includes(i) ? youDot : dot} />
          {labels && <text x={round(x)} y={round(y + dotSize * 0.36)} textAnchor="middle" fontSize={round(dotSize * 1.05)}
            fontWeight={800} fill="var(--color-ink)">{labels[i]}</text>}
        </g>
      ))}
    </svg>
  )
}

/** The patient's queue. Above 5 people, the first dot stands for everyone further ahead. */
export function QueueKolam({ ahead, onGold }: { ahead: number; onGold?: boolean }) {
  const { t } = useTranslation()
  const shown = Math.min(ahead, 5)
  const more = ahead > 5
  const gap = [110, 150, 110, 86, 70, 57][shown]
  return (
    <Kolam points={row(shown + 1)} gap={gap} you={shown} width={5} dotSize={gap * (more ? 0.27 : 0.12)}
      labels={more ? [`+${ahead - 4}`, '', '', '', '', ''] : undefined} label={t('turn.ahead', { count: ahead })}
      className="lg:w-[min(100%,620px)]" {...(onGold && { line: 'var(--color-ink)', dot: '#fff', youDot: 'var(--color-brand)' })} />
  )
}

/** Reception's view: token numbers in calling order, gold where a time clash needs attention. */
export function TokenKolam({ tokens }: { tokens: { token: number; clash: boolean }[] }) {
  const shown = tokens.slice(0, tokens.length > 6 ? 5 : 6)
  const rest = tokens.length - shown.length
  const labels: (string | number)[] = [...shown.map((x) => x.token), ...(rest ? [`+${rest}`] : [])]
  const gold = shown.flatMap((x, i) => (x.clash ? [i] : []))
  return (
    <Kolam points={row(labels.length)} gap={96} width={4} dotSize={26} labels={labels} gold={gold}
      label={`Calling order: tokens ${tokens.map((x) => x.token).join(', ')}`} />
  )
}
