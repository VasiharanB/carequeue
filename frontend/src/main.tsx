import '@fontsource-variable/figtree'
import '@fontsource-variable/noto-sans-tamil'
import './index.css'
import './lib/i18n'
import './lib/prefs'
import { lazy, StrictMode, Suspense, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router'
import { getToken } from './lib/api'
import { inApp, startApp } from './lib/native'
import { Waking } from './ui/Waking'

const PatientApp = lazy(() => import('./patient/PatientApp'))
const StaffApp = lazy(() => import('./staff/StaffApp'))
const Demo = lazy(() => import('./Demo'))

function InApp() {
  const navigate = useNavigate()
  // The router makes a new function on every page. Starting must happen once, not on each of them.
  const latest = useRef(navigate)
  useEffect(() => { latest.current = navigate })
  useEffect(() => {
    const go = latest.current
    void startApp((path) => latest.current(path))
    // The app opens where the person left off: their own side, or the sign-in page.
    if (location.pathname !== '/') return
    if (getToken('staff')) go('/staff', { replace: true })
    else if (!getToken('patient')) go('/signin', { replace: true })
  }, [])
  return <Waking />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      {inApp && <InApp />}
      <Suspense>
        <Routes>
          <Route path="/staff/*" element={<StaffApp />} />
          {!inApp && <Route path="/demo" element={<Demo />} />}
          <Route path="/*" element={<PatientApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
)
