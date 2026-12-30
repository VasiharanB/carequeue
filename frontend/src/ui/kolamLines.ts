/* The kolam line as SVG paths. Shared by the flat drawing (Kolam.tsx) and the 3D scene (kolamScene.ts). */
export type Point = [number, number]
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

export function lines(points: Point[], gap: number) {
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
