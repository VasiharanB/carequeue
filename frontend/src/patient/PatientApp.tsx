import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, Route, Routes } from 'react-router'
import { SessionProvider, useSession } from '../lib/session'
import { AlertsProvider } from '../lib/alerts'
import { speak, usePrefs } from '../lib/prefs'
import { alertLink, Alerts, alertText } from './Alerts'
import { Ask } from './Ask'
import { Book, Plan } from './Booking'
import { Doctors } from './Doctors'
import { CheckIn, Feedback, Settings } from './Extras'
import { Guide } from './Guide'
import { Home } from './Home'
import { Confirm, Options } from './Options'
import { Privacy } from './Privacy'
import { SignIn } from './SignIn'
import { VisitPage } from './VisitPage'
import { Visits } from './Visits'

/** Everything about a person's own visit needs an account. The rest of the website is open. */
const Mine = () => (useSession().user ? <Outlet /> : <SignIn />)

function Pages() {
  const { t, i18n: current } = useTranslation()
  const { voice } = usePrefs()
  useEffect(() => {
    document.documentElement.lang = current.language
  }, [current.language])
  return (
    <AlertsProvider text={alertText} to={alertLink} quiet={['booked', 'visit_done']} labels={{ open: t('alerts.open'), close: t('alerts.close') }}
      onNew={(item) => voice && speak(alertText(item), current.language)}>
    <Routes>
      <Route index element={<Home />} />
      <Route path="doctors" element={<Doctors />} />
      <Route path="book/:doctorId" element={<Book />} />
      <Route path="guide" element={<Guide />} />
      <Route path="privacy" element={<Privacy />} />
      <Route path="signin" element={<SignIn />} />
      <Route element={<Mine />}>
        <Route path="alerts" element={<Alerts />} />
        <Route path="checkin" element={<CheckIn />} />
        <Route path="ask" element={<Ask />} />
        <Route path="settings" element={<Settings />} />
        <Route path="visit" element={<Visits />} />
        <Route path="visit/:id" element={<VisitPage />} />
        <Route path="visit/:id/ask" element={<Ask />} />
        <Route path="visit/:id/check-in" element={<CheckIn />} />
        <Route path="visit/:id/time" element={<Plan />} />
        <Route path="visit/:id/options" element={<Options />} />
        <Route path="visit/:id/options/confirm" element={<Confirm />} />
        <Route path="visit/:id/feedback" element={<Feedback />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
    </AlertsProvider>
  )
}

export default function PatientApp() {
  return <SessionProvider area="patient"><Pages /></SessionProvider>
}
