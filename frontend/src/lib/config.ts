import { useEffect, useState } from 'react'
import { call } from './api'

export interface Config {
  demo: boolean
  /** Open to anyone: a private made-up clinic for each visitor, and no real accounts. */
  public: boolean
  /** One lasting clinic on the real clock. Most of its patients are assumed. */
  live: boolean
  /** Sign-in with Google is set up on this server. */
  google: boolean
  now: string
  checkin_code?: string
  hospital?: { name: string; name_ta: string }
}

export function useConfig() {
  const [config, setConfig] = useState<Config | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let gone = false
    // Sign-in and check-in wait for this answer, so keep asking when the connection is bad.
    const ask = () => {
      call<Config>('patient', 'GET', 'config').then((c) => gone || setConfig(c))
        .catch(() => { if (!gone) timer = setTimeout(ask, 5000) })
    }
    ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [])
  return config
}

export const DEMO_PASSWORD = 'carequeue-demo'
