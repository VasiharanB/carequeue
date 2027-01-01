import { useEffect, useRef, useState } from 'react'
import { inApp, NativeRecognition, nativeVoicesReady } from './native'
import { hush, speak } from './prefs'

/** The parts of the browser's speech recognition that this app uses. TypeScript does not include them. */
interface Recognition {
  lang: string
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}
type Maker = new () => Recognition
const maker = (): Maker | undefined => {
  if (inApp) return NativeRecognition
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const canDictate = () => Boolean(maker())

export type VoiceProblem = 'denied' | 'silence' | 'network' | 'language' | 'failed'
const problems: Record<string, VoiceProblem> = {
  'not-allowed': 'denied', 'service-not-allowed': 'denied', 'audio-capture': 'denied',
  'no-speech': 'silence', network: 'network', 'language-not-supported': 'language',
}

/** Turns speech into text for the person to check. It never sends anything and keeps nothing. */
export function useDictation(language: string, onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState<VoiceProblem | null>(null)
  const current = useRef<Recognition | null>(null)

  const drop = () => {
    const was = current.current
    current.current = null
    if (was) {
      was.onresult = was.onerror = was.onend = null
      was.abort()
    }
  }
  useEffect(() => drop, [language]) // Also when leaving the page or signing out.

  const start = () => {
    const Make = maker()
    if (!Make || current.current) return
    const rec = new Make()
    let heard = false
    let failed = false
    rec.lang = language === 'ta' ? 'ta-IN' : 'en-IN'
    rec.interimResults = true
    rec.onresult = ({ results }) => {
      heard = true
      onText(Array.from(results, (r) => r[0].transcript).join(' ').trim())
    }
    rec.onerror = ({ error }) => {
      failed = true
      if (error !== 'aborted') setProblem(problems[error] ?? 'failed')
    }
    rec.onend = () => {
      current.current = null
      setListening(false)
      if (!heard && !failed) setProblem('silence')
    }
    current.current = rec
    setProblem(null)
    try {
      rec.start()
      setListening(true)
    } catch {
      drop()
      setProblem('failed')
    }
  }
  return {
    listening, problem, start,
    stop: () => current.current?.stop(),
    cancel: () => { drop(); setListening(false) },
  }
}

/** Some browsers load their voices late, so wait a moment for them. */
const voicesReady = () => inApp ? nativeVoicesReady : new Promise<void>((done) => {
  if (!('speechSynthesis' in window) || speechSynthesis.getVoices().length) return done()
  const timer = setTimeout(done, 1500)
  speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(timer); done() }, { once: true })
})

export function useReadAloud(language: string) {
  const [state, setState] = useState<'idle' | 'reading' | 'noVoice'>('idle')
  const turn = useRef(0)
  const reading = useRef(false)
  const stop = () => {
    turn.current++
    if (reading.current) hush()
    reading.current = false
    setState('idle')
  }
  useEffect(() => () => {
    turn.current++
    if (reading.current) hush()
  }, [language])
  const read = async (text: string) => {
    const mine = ++turn.current
    setState('reading')
    await voicesReady()
    if (mine !== turn.current) return
    reading.current = speak(text, language, () => {
      if (mine !== turn.current) return
      reading.current = false
      setState('idle')
    })
    if (!reading.current) setState('noVoice')
  }
  return { state, read, stop }
}
