import { useId } from 'react'
import { useTranslation } from 'react-i18next'

/*
 * A kolam is a line drawn around dots. Each dot is a person in the queue, one
 * line loops around everyone, and you are the gold dot. This works for any set
 * of joined dots on a grid, so one ring, a row or a diamond all use it.
 */
type Point = [number, number]
type Knot = [number, number, number, number] // position, then direction

const sides: Point[] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const round = (n: number) => Number(n.toFixed(1))

export const row = (n: number): Point[] => Array.from({ length: n }, (_, i) => [i, 0])
export const diamond = (n: number): Point[] => {
  const points: Point[] = []
  for (let y = 0; y < 2 * n - 1; y++)
    for (let x = 0; x < 2 * n - 1; x++)
      if (Math.abs(x - n + 1) + Math.abs(y - n + 1) < n) points.push([x, y])
  return points
}

function lines(points: Point[], gap: number) {
  const index = new Map(points.map((p, i) => [String(p), i]))
  const centre = points.map(([x, y]): Point => [(x + 0.5) * gap, (y + 0.5) * gap])
  const next = (i: number, side: number) => index.get(String([points[i][0] + sides[side][0], points[i][1] + sides[side][1]]))
  const radius = 0.45 * gap
  const turn = (value: number) => (value + 8) % 4

  // Lines cross halfway between two joined dots, and pass outside a free side.
  const knot = (i: number, side: number, spin: number, edge?: 'in' | 'out'): Knot => {
    const [gx, gy] = sides[side]
    const reach = edge ? 0.5 * gap : radius
    const lean = edge === 'in' ? -1 : edge ? 1 : 0
    const scale = lean ? Math.SQRT1_2 : 1
    return [centre[i][0] + gx * reach, centre[i][1] + gy * reach, (-gy * spin + lean * gx) * scale, (gx * spin + lean * gy) * scale]
  }
  const curve = (a: Knot, b: Knot, first: boolean) => {
    const pull = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.39
    const start = first ? `M${round(a[0])} ${round(a[1])}` : ''
    return `${start}C${round(a[0] + a[2] * pull)} ${round(a[1] + a[3] * pull)} ${round(b[0] - b[2] * pull)} ${round(b[1] - b[3] * pull)} ${round(b[0])} ${round(b[1])}`
  }

  const rings: Point[] = []
  const paths: string[] = []
  const seen = new Set<string>()
  points.forEach((_, origin) => {
    const joined = [0, 1, 2, 3].filter((side) => next(origin, side) !== undefined)
    if (!joined.length) rings.push(centre[origin])
    for (const begin of joined) {
      let [i, side, spin, path] = [origin, begin, 1, '']
      for (;;) {
        let n = 1
        while (next(i, turn(side + spin * n)) === undefined) n++
        const exit = turn(side + spin * n)
        const key = `${i}:${spin > 0 ? side : exit}`
        if (seen.has(key)) break
        seen.add(key)
        let last = knot(i, side, spin, 'in')
        for (let j = 1; j < n; j++) {
          const point = knot(i, turn(side + spin * j), spin)
          path += curve(last, point, !path)
          last = point
        }
        path += curve(last, knot(i, exit, spin, 'out'), !path)
        i = next(i, exit)!
        side = turn(exit + 2)
        spin = -spin
      }
      if (path) paths.push(path)
    }
  })
  return { centre, rings, paths, radius }
}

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
  width?: number
  className?: string
}

export function Kolam({ points, gap, you, gold = [], labels, label, dot = '#f6d5cb', dotSize = gap * 0.12, width = 4, className = '' }: KolamProps) {
  const id = useId()
  const { centre, rings, paths, radius } = lines(points, gap)
  const w = (Math.max(...points.map((p) => p[0])) + 1) * gap + 6
  const h = (Math.max(...points.map((p) => p[1])) + 1) * gap + 6
  return (
    <svg viewBox={`-3 -3 ${w} ${h}`} width={w} height={h} className={`block h-auto max-w-full flex-none ${className}`}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {/* A new number of dots is a new drawing, so the line draws itself again. */}
      <g key={points.length} className="kolam-line" fill="none" stroke="#fff" strokeWidth={width} strokeLinecap="round">
        {rings.map(([x, y]) => <circle key={`${x},${y}`} pathLength={1} cx={x} cy={y} r={radius} />)}
        {paths.map((d) => <path key={d} pathLength={1} d={d} />)}
      </g>
      {centre.map(([x, y], i) => (
        <g key={id + i}>
          <circle cx={round(x)} cy={round(y)} r={round(i === you && !labels ? dotSize * 1.7 : dotSize)}
            fill={i === you || gold.includes(i) ? 'var(--color-turmeric)' : dot} />
          {labels && <text x={round(x)} y={round(y + dotSize * 0.36)} textAnchor="middle" fontSize={round(dotSize * 1.05)}
            fontWeight={800} fill="var(--color-ink)">{labels[i]}</text>}
        </g>
      ))}
    </svg>
  )
}

/** The patient's queue. Above 5 people, the first dot stands for everyone further ahead. */
export function QueueKolam({ ahead }: { ahead: number }) {
  const { t } = useTranslation()
  const shown = Math.min(ahead, 5)
  const more = ahead > 5
  const gap = [110, 150, 110, 86, 70, 57][shown]
  return (
    <Kolam points={row(shown + 1)} gap={gap} you={shown} width={5} dotSize={gap * (more ? 0.27 : 0.12)}
      labels={more ? [`+${ahead - 4}`, '', '', '', '', ''] : undefined} label={t('turn.ahead', { count: ahead })} />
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
