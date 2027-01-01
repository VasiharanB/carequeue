export type Role = 'admin' | 'doctor' | 'reception' | 'patient'

export interface User {
  id: number
  name: string
  role: Role
  language: 'en' | 'ta'
  hospital: { name: string; name_ta: string }
  doctor_id?: number
  can_set_priority?: boolean
}

export interface Doctor {
  id: number
  name: string
  name_ta: string
  room: string
  department: { id: number; name: string; name_ta: string }
  is_available: boolean
  portrait: string
}

/** What the public pages know about a doctor. Tokens only, never a patient's name. */
export interface DoctorInfo extends Doctor {
  speaks: string[]
  /** Monday is 0 */
  weekdays: number[]
  /** [["09:00", "13:00"], ["14:00", "16:00"]] */
  sessions: [string, string][]
  /** "off" has no hours today, "later" has not begun and "done" has finished. */
  today: 'off' | 'later' | 'in' | 'done'
  consult_minutes: number
  waiting: number
  seeing: number | null
  delay_minutes: number | null
  /** The first free times of the day that was asked for */
  free: string[]
  next_free: { date: string; slot: string } | null
}

export interface Estimate {
  ahead: number
  start_low: string
  start_high: string
  finish_low: string
  finish_high: string
}

export interface Clash {
  kind: 'leave_by' | 'transport_at' | 'caregiver_until' | 'commitment'
  time: string
  level: 'likely' | 'possible'
  label?: string
  label_ta?: string
}

export interface Commitment {
  id: number
  label: string
  label_ta: string
  time: string
  minutes: number
  order_rule: 'unknown' | 'any_order' | 'after_consult'
  added_by_patient: boolean
}

export interface Delay {
  minutes: number
  reason: string
  message_en: string
  message_ta: string
  announced_at: string
  resumes_at: string
}

export interface Move {
  id: number
  status: 'waiting_staff' | 'waiting_patient' | 'confirmed' | 'declined' | 'withdrawn'
  from_date: string
  from_slot: string
  to_date: string
  to_slot: string
  created_at: string
}

export interface Help {
  id: number
  created_at: string
  label: string | null
  label_ta: string | null
  new_time: string | null
  lab_agreed: boolean
  doctor_agreed: boolean | null
}

export interface Notice {
  id: number
  kind: string
  params: Record<string, unknown>
  created_at: string
  read: boolean
}

export type EntryState = 'waiting' | 'called' | 'in_room' | 'done' | 'missed' | 'emergency'

export interface VisitBrief {
  id: number
  token: number
  date: string
  slot: string
  status: 'booked' | 'checked_in' | 'completed' | 'cancelled'
  state: EntryState | null
  doctor: Doctor
  has_feedback: boolean
}

export interface TimeBudget {
  leave_by: string | null
  transport_at: string | null
  caregiver_until: string | null
}

export interface Visit extends VisitBrief {
  now: string
  is_today: boolean
  entry: { state: EntryState; stepped_out: boolean; priority: boolean; called_at: string | null } | null
  return_when_ahead: number
  allow_wait_elsewhere: boolean
  estimate: Estimate | null
  track: { token: number; state: string }[]
  delay: Delay | null
  conflicts: Clash[]
  time_budget: TimeBudget
  commitments: Commitment[]
  move: Move | null
  help: Help | null
  consult_minutes: number
  notifications: Notice[]
}

export interface LaterSlot {
  date: string
  slot: string
  same_day: boolean
  estimate: Estimate
  conflicts: Clash[]
}

export interface Option {
  kind: 'stay' | 'wait_elsewhere' | 'later_slot' | 'ask_reception'
  estimate?: Estimate
  conflicts?: Clash[]
  return_by?: string
  slots?: LaterSlot[]
}

export interface QueueRow {
  id: number
  visit_id: number
  token: number
  name: string
  /** Empty when the clinic has no number */
  phone: string
  has_app: boolean
  slot: string
  walk_in: boolean
  state: EntryState
  priority: boolean
  stepped_out: boolean
  started_at: string | null
  called_at: string | null
  estimate: Estimate | null
  conflicts: Clash[]
  commitments: { label: string; time: string }[]
  limits: { kind: Clash['kind']; time: string }[]
  help_open: boolean
  move_open: boolean
}

export interface StaffQueue {
  now: string
  doctor: Doctor
  can_set_priority: boolean
  delay: Delay | null
  affected: number
  rows: QueueRow[]
  expected: { visit_id: number; token: number; name: string; phone: string; slot: string }[]
}

export interface Overview {
  now: string
  doctors: (Doctor & { phone: string; waiting: number; delay: Delay | null })[]
  moves: number
  helps: number
  longest_wait: { token: number; doctor: string; since: string } | null
  oldest_request: string | null
  checkin_code?: string
}

export interface StaffMove extends Move {
  token: number
  name: string
  doctor: { id: number; name: string }
  visit_id: number
  minutes: number
  estimate: Estimate | null
  slot_free: boolean
  limits: { kind: Clash['kind']; time: string }[]
  commitments: { label: string; time: string; minutes: number }[]
}

export interface StaffHelp extends Help {
  topic: string
  visit_id: number
  token: number
  name: string
  doctor: { id: number; name: string }
  commitments: { id: number; label: string; time: string; order_rule: Commitment['order_rule'] }[]
}
