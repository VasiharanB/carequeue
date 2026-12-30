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
// Session storage: closing the tab signs out, which suits shared clinic computers.
export const getToken = (area: Area) => sessionStorage.getItem(key(area))
export const setToken = (area: Area, token: string | null) =>
  token ? sessionStorage.setItem(key(area), token) : sessionStorage.removeItem(key(area))

export async function call<T>(area: Area, method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken(area)
  let reply: Response
  try {
    reply = await fetch(`/api/${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('offline')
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
