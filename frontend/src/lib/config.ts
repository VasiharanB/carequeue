import { useEffect, useState } from 'react'
import { call } from './api'

export interface Config {
  demo: boolean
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
