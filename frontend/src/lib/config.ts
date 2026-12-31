import { useEffect, useState } from 'react'
import { call } from './api'

export interface Config {
  demo: boolean
  /** Open to anyone: a private made-up clinic for each visitor, and no real accounts. */
  public: boolean
  now: string
  checkin_code?: string
  hospital?: { name: string; name_ta: string }
}

export function useConfig() {
  const [config, setConfig] = useState<Config | null>(null)
  useEffect(() => {
    call<Config>('patient', 'GET', 'config').then(setConfig).catch(() => {})
  }, [])
  return config
}

export const DEMO_PASSWORD = 'carequeue-demo'
