import i18n from './i18n'

const ZONE = 'Asia/Kolkata'

/** Minutes since midnight, from "10:40" or a full timestamp. */
export function minutes(value: string) {
  if (value.length === 5) return Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return get('hour') * 60 + get('minute')
}

const half = (total: number) => (Math.floor(total / 60) % 24 < 12 ? 'AM' : 'PM')
const bare = (total: number) => `${Math.floor(total / 60) % 12 || 12}:${String(total % 60).padStart(2, '0')}`

export const clockTime = (value: string | number) => {
  const total = typeof value === 'number' ? value : minutes(value)
  return `${bare(total)}\u00a0${half(total)}`
}

/** "10:40 to 11:10 AM", or other words around the same two times */
export const clockRange = (low: string | number, high: string | number, words: 'range' | 'day.span' = 'range') => {
  const [a, b] = [low, high].map((v) => (typeof v === 'number' ? v : minutes(v)))
  if (a === b && words === 'range') return clockTime(a)
  const start = half(a) === half(b) ? bare(a) : clockTime(a)
  return i18n.t(words, { a: start, b: clockTime(b) })
}

export const today = (now: string) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(now))

export const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Monday is 0. 4 January 2027 was a Monday. */
const weekday = (day: number) =>
  new Intl.DateTimeFormat(i18n.language === 'ta' ? 'ta-IN' : 'en-GB', { timeZone: 'UTC', weekday: 'short' }).format(new Date(Date.UTC(2027, 0, 4 + day)))

/** "Mon to Sat", or "Mon, Wed, Fri, Sat" when there are gaps */
export const dayNames = (days: number[]) => {
  const inRow = days.length > 2 && days.every((d, i) => d === days[0] + i)
  return inRow ? i18n.t('range', { a: weekday(days[0]), b: weekday(days[days.length - 1]) }) : days.map(weekday).join(', ')
}

export const dayName = (date: string, long = true) =>
  new Intl.DateTimeFormat(i18n.language === 'ta' ? 'ta-IN' : 'en-GB', {
    timeZone: 'UTC', weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short',
  }).format(new Date(`${date}T00:00:00Z`))
