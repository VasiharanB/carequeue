import '@fontsource-variable/figtree'
import '@fontsource-variable/noto-sans-tamil'
import './index.css'
import './lib/i18n'
import './lib/prefs'
import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router'
import { inApp, startApp } from './lib/native'
import { Waking } from './ui/Waking'

const PatientApp = lazy(() => import('./patient/PatientApp'))
const StaffApp = lazy(() => import('./staff/StaffApp'))
const Demo = lazy(() => import('./Demo'))

function InApp() {
  const go = useNavigate()
  useEffect(() => { void startApp(go) }, [go])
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
