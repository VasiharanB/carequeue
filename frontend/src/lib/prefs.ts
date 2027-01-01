import { useSyncExternalStore } from 'react'
import { inApp, nativeHush, nativeSpeak } from './native'

export interface Prefs {
  large: boolean
  voice: boolean
  vibrate: boolean
}

const KEY = 'carequeue.prefs'
const read = (): Prefs => ({
  large: false, voice: false, vibrate: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'),
})
let prefs = read()
const listeners = new Set<() => void>()
const apply = () => {
  document.documentElement.dataset.large = String(prefs.large)
}
apply()

export function setPrefs(change: Partial<Prefs>) {
  prefs = { ...prefs, ...change }
  localStorage.setItem(KEY, JSON.stringify(prefs))
  apply()
  listeners.forEach((l) => l())
}

export const usePrefs = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => prefs)

/** Speaks only when this phone has a voice for the language. */
export function speak(text: string, language: string, onEnd?: () => void) {
  if (inApp) return nativeSpeak(text, language, onEnd)
  if (!('speechSynthesis' in window)) return false
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(language))
  if (!voice) return false
  const words = new SpeechSynthesisUtterance(text)
  words.voice = voice
  words.lang = voice.lang
  if (onEnd) words.onend = words.onerror = onEnd
  speechSynthesis.cancel()
  speechSynthesis.speak(words)
  return true
}

export const hush = () => (inApp ? nativeHush() : speechSynthesis.cancel())
