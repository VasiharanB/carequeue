// The staff app is in English for now. Patients have English and Tamil.
import { clockTime } from '../lib/time'
import type { Clash } from '../lib/types'

export const minutesSince = (then: string, now: string) => Math.max(0, Math.round((Date.parse(now) - Date.parse(then)) / 60000))

export const limitText = (l: { kind: Clash['kind']; time: string }) =>
  ({
    leave_by: `Leaves by ${clockTime(l.time)}`,
    transport_at: `Ride at ${clockTime(l.time)}`,
    caregiver_until: `Helper until ${clockTime(l.time)}`,
    commitment: clockTime(l.time),
  })[l.kind]

const errors: Record<string, string> = {
  offline: 'No connection. Check the network and try again.',
  slot_taken: 'That time is no longer free. The patient keeps the current place.',
  request_closed: 'This request has already been answered.',
  queue_changed: 'The queue just changed. This is the latest.',
  queue_empty: 'Nobody is waiting.',
  finish_current_first: 'Finish or mark the current patient first.',
  doctor_unavailable: 'The doctor is marked as not available.',
  cannot_move_further: 'This person cannot move further. A priority case is never passed.',
  priority_locked: 'A clinical priority case can only be changed by a doctor.',
  clinical_staff_only: 'Only an authorised doctor can do this.',
  must_follow_consult: 'This test must come after the consultation.',
  time_passed: 'That time has already passed.',
  visit_not_movable: 'This visit can no longer be moved.',
  request_already_open: 'This visit already has an open request.',
  no_app: 'This person has no app. Speak to them at the desk.',
  permission_denied: 'Your account cannot do this.',
  wrong_sign_in: 'That username or password is not right.',
  throttled: 'Too many tries. Wait a few minutes.',
  cookies_off: 'Please allow cookies for this site, then load the page again.',
  own_account: 'You cannot switch off your own account.',
  already_checked_in: 'This person is already checked in.',
  invalid: 'Please check what you entered.',
}
export const errorText = (code: string) => errors[code] ?? 'Something went wrong. Please try again.'

/** Suggested wording from fixed templates. Staff read, edit and approve it. */
export function draftDelay(doctor: { name: string; name_ta: string }, minutes: number, reason: string) {
  const en: Record<string, string> = {
    called_away: ' because of an urgent call', arriving_late: ' and will arrive late',
    longer_visits: ' because earlier visits took longer', none: '',
  }
  const ta: Record<string, string> = {
    called_away: 'அவசர அழைப்பு காரணமாக ', arriving_late: 'வருகை தாமதமானதால் ',
    longer_visits: 'முந்தைய நோயாளிகளுக்குக் கூடுதல் நேரம் தேவைப்பட்டதால் ', none: '',
  }
  return {
    en: `${doctor.name} is running about ${minutes} minutes late${en[reason]}. Your place is safe. Open CareQueue to see your options, or ask the front desk.`,
    ta: `${doctor.name_ta || doctor.name} ${ta[reason]}சுமார் ${minutes} நிமிடம் தாமதமாகப் பார்ப்பார். உங்கள் இடம் பாதுகாப்பாக உள்ளது. உங்கள் விருப்பங்களை CareQueue-இல் பாருங்கள் அல்லது வரவேற்பில் கேளுங்கள்.`,
  }
}

const actions: Record<string, string> = {
  booked: 'booked', cancelled: 'cancelled', checked_in: 'checked in', walk_in_added: 'added as a walk-in',
  called: 'called', visit_started: 'visit started', visit_done: 'visit finished', missed: 'missed the call',
  rejoined: 'rejoined the queue', place_changed: 'place changed', priority_priority: 'clinical priority recorded',
  priority_emergency: 'emergency decision recorded', priority_usual: 'returned to the usual order',
  stepped_out: 'stepped out', in_waiting_area: 'back in the waiting area', delay_announced: 'Delay notice approved',
  delay_cleared: 'Delay cleared', doctor_available: 'Doctor available', doctor_unavailable: 'Doctor not available',
  move_requested: 'asked for a new time', move_offered: 'offered a new time', move_confirmed: 'new time confirmed',
  move_declined: 'new time declined', move_withdrawn: 'request withdrawn', patient_late: 'said they are running late', help_requested: 'asked reception to help',
  help_done: 'help finished', help_cancelled: 'help request cancelled', test_first_asked: 'doctor asked about test order',
  test_first_agreed: 'doctor agreed to test first', test_first_refused: 'doctor kept the usual order',
  test_first_accepted: 'patient accepted test first', settings_changed: 'Clinic rules changed', account_changed: 'Staff account changed',
}
export const actionText = (action: string, token: number | null) =>
  token ? `Token ${token} ${actions[action] ?? action}` : (actions[action] ?? action)
