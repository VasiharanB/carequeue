import type { CapacitorConfig } from '@capacitor/cli'

// The Android app carries the built pages inside it and talks to the live server (.env.app).
const config: CapacitorConfig = {
  appId: 'io.github.vasiharanb.carequeue',
  appName: 'CareQueue',
  webDir: 'dist',
  backgroundColor: '#ffffff',
  loggingBehavior: 'debug', // A released app writes nothing about visits to the phone's log.
  plugins: { SystemBars: { style: 'LIGHT' } }, // Dark symbols, because the pages are white.
}

export default config
