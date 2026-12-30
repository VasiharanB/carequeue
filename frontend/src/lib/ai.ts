import { useEffect, useRef, useState } from 'react'
import { useAction, useSession } from './session'

export interface AiReply<T> {
  source: 'gemini' | 'local' | 'mixed'
  /** A practice stand-in answered, not Google. */
  simulated: boolean
  reason_code: string | null
  locale: 'en' | 'ta'
  data: T
  /** Exactly what the server sent to the AI, or null when nothing left. */
  sent: unknown
}

export interface Point {
  key: string
  params: Record<string, unknown>
}

/**
 * One AI request at a time, only when someone asks for it.
 * `facts` describes what the answer is about. When it changes, the old answer goes away
 * and a late one is dropped. Nothing is asked again without a new tap.
 */
export function useAi<T>(facts: string) {
  const { api } = useSession()
  const { busy, error, run } = useAction()
  const [now, setNow] = useState({ facts, round: 0 })
  const [reply, setReply] = useState<AiReply<T> | null>(null)
  const [outdated, setOutdated] = useState(false)
  if (now.facts !== facts) {
    setNow({ facts, round: now.round + 1 })
    if (reply) setOutdated(true)
    setReply(null)
  }
  const round = useRef(0)
  useEffect(() => {
    round.current = now.round
    return () => {
      round.current = -1 // Left the page or signed out.
    }
  }, [now.round])

  const ask = (path: string, body: unknown) => run(async () => {
    const mine = round.current
    setOutdated(false)
    const value = await api<AiReply<T>>('POST', path, body)
    if (mine === round.current) setReply(value)
    else setOutdated(true)
  })
  return { reply, busy, error, outdated, ask, clear: () => setReply(null) }
}
