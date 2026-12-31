import i18n from '../lib/i18n'
import { clockTime, dayName } from '../lib/time'
import type { Clash, Doctor, Visit } from '../lib/types'
import { doctorLane, type Lane, type Limit } from '../ui/Timeline'
import { minutes } from '../lib/time'

const tamil = () => i18n.language === 'ta'
export const named = (item: { name: string; name_ta: string }) => (tamil() && item.name_ta) || item.name
export const labelled = (item: { label?: string | null; label_ta?: string | null }) =>
  (tamil() && item.label_ta) || item.label || ''
export const when = (date: string, slot: string) => `${dayName(date, false)}, ${clockTime(slot)}`

export const clashText = (c: Clash) =>
  i18n.t(`clash.${c.kind}`, { time: clockTime(c.time), name: labelled(c) })

export function limitsOf(visit: Visit): Limit[] {
  return (['leave_by', 'transport_at', 'caregiver_until'] as const).flatMap((kind) => {
    const time = visit.time_budget[kind]
    return time ? [{ label: i18n.t(`day.${kind}`, { time: clockTime(time) }), at: minutes(time) }] : []
  })
}

export const otherLanes = (visit: Visit): Lane[] =>
  visit.commitments.map((c) => ({
    name: labelled(c), start: minutes(c.time), end: minutes(c.time) + c.minutes, kind: 'other',
  }))

export function lanesOf(visit: Visit): Lane[] {
  const doctor = visit.estimate ? [doctorLane(named(visit.doctor), visit.estimate)] : []
  return [...doctor, ...otherLanes(visit)]
}

export const doctorAndRoom = (d: Doctor) => `${named(d)}, ${i18n.t('room', { room: d.room })}`
