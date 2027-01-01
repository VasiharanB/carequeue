import { inApp, SERVER } from './native'

// The patient and staff apps keep separate sign-ins, so the demo page can show both.
export type Area = 'patient' | 'staff'

export class ApiError extends Error {
  code: string
  fields?: Record<string, unknown>
  constructor(code: string, fields?: Record<string, unknown>) {
    super(code)
    this.code = code
    this.fields = fields
  }
}

const key = (area: Area) => `carequeue.${area}`
// On the website, closing the tab signs out, which suits shared clinic computers. The app is on a
// person's own phone, and Android closes apps by itself, so there the sign-in stays until it expires.
const store = inApp ? localStorage : sessionStorage
export const getToken = (area: Area) => store.getItem(key(area))
export const setToken = (area: Area, token: string | null) =>
  token ? store.setItem(key(area), token) : store.removeItem(key(area))

// The free server sleeps when nobody uses it and needs up to a minute to wake. The app says so.
const SLOW_MS = 4000
let slow = 0
const tell = (change: number) => {
  slow += change
  window.dispatchEvent(new CustomEvent('carequeue:slow', { detail: slow > 0 }))
}

export async function call<T>(area: Area, method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken(area)
  let reply: Response
  let waiting = false
  const timer = setTimeout(() => { waiting = true; tell(1) }, SLOW_MS)
  try {
    reply = await fetch(`${SERVER}/api/${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('offline')
  } finally {
    clearTimeout(timer)
    if (waiting) tell(-1)
  }
  if (reply.status === 204) return undefined as T
  const data = await reply.json().catch(() => ({ code: 'error' }))
  if (reply.status === 401 && token) {
    setToken(area, null)
    window.dispatchEvent(new CustomEvent('carequeue:signed-out', { detail: area }))
  }
  if (!reply.ok) throw new ApiError(data.code ?? 'error', data.fields)
  return data as T
}
