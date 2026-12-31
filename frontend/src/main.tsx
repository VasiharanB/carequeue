import '@fontsource-variable/figtree'
import '@fontsource-variable/noto-sans-tamil'
import './index.css'
import './lib/i18n'
import './lib/prefs'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'

const PatientApp = lazy(() => import('./patient/PatientApp'))
const StaffApp = lazy(() => import('./staff/StaffApp'))
const Demo = lazy(() => import('./Demo'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense>
        <Routes>
          <Route path="/staff/*" element={<StaffApp />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/*" element={<PatientApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
)
