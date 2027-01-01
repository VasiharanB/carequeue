import { inApp, SITE } from './native'
import type { User } from './types'

/** What only this page knows, so nobody else can use the code Google's answer comes back with. */
const KEY = 'carequeue.google'

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Leaves for Google. In the app, Android opens this address in the phone's own browser. */
export async function startGoogle(staff: boolean, to: string, language: string) {
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  localStorage.setItem(KEY, JSON.stringify({ verifier, to }))
  location.assign(`${SITE}/api/auth/google/start?${new URLSearchParams({ challenge, staff: String(staff), app: String(inApp), language })}`)
}

export interface SignedIn { token: string; user: User }

/** Back from Google: the part after # holds a code that works once. Returns where the person was going. */
export async function finishGoogle(
  api: <T>(method: string, path: string, body?: unknown) => Promise<T>, code: string,
): Promise<SignedIn & { to: string }> {
  const { verifier = '', to = '/' } = JSON.parse(localStorage.getItem(KEY) ?? '{}')
  localStorage.removeItem(KEY)
  return { ...(await api<SignedIn>('POST', 'auth/google', { code, verifier })), to }
}
