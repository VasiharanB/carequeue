import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, Route, Routes } from 'react-router'
import { SessionProvider, useSession } from '../lib/session'
import { Ask } from './Ask'
import { Book, Plan } from './Booking'
import { Doctors } from './Doctors'
import { CheckIn, Feedback, Settings } from './Extras'
import { Guide } from './Guide'
import { Home } from './Home'
import { Confirm, Options } from './Options'
import { SignIn } from './SignIn'
import { VisitPage } from './VisitPage'
import { Visits } from './Visits'

/** Everything about a person's own visit needs an account. The rest of the website is open. */
const Mine = () => (useSession().user ? <Outlet /> : <SignIn />)

function Pages() {
  const { i18n: current } = useTranslation()
  useEffect(() => {
    document.documentElement.lang = current.language
  }, [current.language])
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="doctors" element={<Doctors />} />
      <Route path="book/:doctorId" element={<Book />} />
      <Route path="guide" element={<Guide />} />
      <Route element={<Mine />}>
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
  )
}

export default function PatientApp() {
  return <SessionProvider area="patient"><Pages /></SessionProvider>
}
