import { useTranslation } from 'react-i18next'
import { AlertList, useAlerts, type AlertItem } from '../lib/alerts'
import i18n from '../lib/i18n'
import { clockTime, dayName, today } from '../lib/time'
import { DeviceAlerts } from '../ui/DeviceAlerts'
import { Band, Screen } from './Site'
import { named, when } from './words'

/** One sentence for each alert. An empty one is not shown. */
export function alertText(item: AlertItem) {
  const { t, language } = i18n
  const p = item.params as Record<string, string>
  const at = p.date && p.slot ? when(p.date, p.slot) : ''
  const room = item.doctor.room
  const words: Record<string, () => string> = {
    booked: () => t('alerts.booked', { doctor: named(item.doctor), when: at }),
    delay: () => (language === 'ta' ? p.message_ta : p.message_en),
    called: () => `${t('now.title')}. ${t('now.go', { room })}`,
    come_back: () => t('turn.comeBackText', { room }),
    move_confirmed: () => t('move.confirmed', { when: at }), move_declined: () => t('move.declined', { when: at }),
    move_offered: () => t('move.offer', { when: at }), urgent_first: () => t('turn.urgent'), missed: () => t('missed.title'),
    test_first_offer: () => t('help.offerText'), test_first_no: () => t('help.refusedText'),
    help_done: () => t('help.done'), delay_cleared: () => t('delay.cleared'), visit_done: () => t('done.title'),
  }
  return words[item.kind]?.() ?? ''
}
export const alertLink = (item: AlertItem) => `/visit/${item.visit}`

export function Alerts() {
  const { t } = useTranslation()
  const { items } = useAlerts()
  return (
    <Screen title={t('alerts.title')} narrow band={<Band narrow title={t('alerts.title')} crumbs={[[t('nav.home'), '/'], [t('alerts.title')]]}><p>{t('alerts.lead')}</p></Band>}>
      <DeviceAlerts title={t('alerts.device')} text={t('alerts.deviceText')} button={t('alerts.turnOn')} off={t('alerts.off')} />
      {items.length ? <AlertList text={alertText} to={alertLink} when={(at) => `${dayName(today(at), false)}, ${clockTime(at)}`} /> : <p>{t('alerts.none')}</p>}
    </Screen>
  )
}
