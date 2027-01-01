import { AlertList, useAlerts, type AlertItem } from '../lib/alerts'
import { clockTime, dayName, today } from '../lib/time'
import { DeviceAlerts } from '../ui/DeviceAlerts'
import { Page, Panel } from './StaffApp'

/** What a patient or the front desk did, in one sentence. Tokens only, never a name. */
export function alertText({ kind, token, params, doctor }: AlertItem) {
  const p = params as Record<string, string>
  const at = p.date && p.slot ? `${dayName(p.date, false)}, ${clockTime(p.slot)}` : ''
  const who = `${doctor.name}: token ${token}`
  const words: Record<string, string> = {
    booked: `${who} booked ${at}.`, cancelled: `${who} cancelled the visit.`, checked_in: `${who} has arrived.`,
    patient_late: `${who} is running about ${p.minutes} minutes late.`, move_requested: `${who} asks to move to ${at}.`,
    move_confirmed: `${who} accepted the new time.`, move_declined: `${who} kept the old time.`,
    move_withdrawn: `${who} took back the request for a new time.`, help_requested: `${who} asks the front desk for help.`,
    delay_announced: `${doctor.name}: patients were told about a delay of ${p.minutes} minutes.`,
    delay_cleared: `${doctor.name}: patients were told the delay is over.`, test_first_asked: `${who} asks to take a test first. Your answer is needed.`,
  }
  return words[kind] ?? ''
}
export const alertLink = ({ kind, doctor_id }: AlertItem) =>
  kind === 'move_requested' || kind === 'help_requested' ? '/staff/requests' : `/staff?doctor=${doctor_id}`

export function Alerts() {
  const { items } = useAlerts()
  return (
    <Page title="Alerts" sub="Bookings, changes, arrivals and delays from the last 7 days.">
      <DeviceAlerts title="Alerts on this device" text="Get a notification when CareQueue is open behind other apps."
        button="Turn on" off="Notifications are blocked for CareQueue. You can allow them in this device’s settings." />
      {items.length ? <AlertList text={alertText} to={alertLink} when={(at) => `${dayName(today(at), false)}, ${clockTime(at)}`} />
        : <Panel><p>No alerts yet. New bookings and changes from patients show here.</p></Panel>}
    </Page>
  )
}
