import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, call, getToken, setToken, type Area } from './api'
import { SITE } from './native'
import type { User } from './types'

interface Session {
  area: Area
  user: User | null
  setUser: (user: User) => void
  signIn: (path: 'auth/login' | 'auth/register', body: unknown) => Promise<User>
  /** Keeps a sign-in the server just gave. A staff account always goes to the staff side. */
  enter: (reply: { token: string; user: User }) => User
  signOut: () => void
  /** Goes up each time the server says something changed. */
  version: number
  online: boolean
  api: <T>(method: string, path: string, body?: unknown) => Promise<T>
}

const Context = createContext<Session | null>(null)

export function useSession() {
  const session = useContext(Context)
  if (!session) throw new Error('useSession needs a SessionProvider')
  return session
}

const REFRESH_MS = 30_000

export function SessionProvider({ area, children }: { area: Area; children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(() => !getToken(area))
  const [version, setVersion] = useState(0)
  const [online, setOnline] = useState(true)
  const api = useCallback(
    <T,>(method: string, path: string, body?: unknown) => call<T>(area, method, path, body),
    [area],
  )

  useEffect(() => {
    if (getToken(area))
      api<User>('GET', 'me')
        .then(setUser)
        .catch(() => {})
        .finally(() => setReady(true))
    const out = (event: Event) => (event as CustomEvent).detail === area && setUser(null)
    window.addEventListener('carequeue:signed-out', out)
    return () => window.removeEventListener('carequeue:signed-out', out)
  }, [area, api])

  // Live updates. The socket only says "changed"; the page then asks the API.
  const userId = user?.id
  useEffect(() => {
    if (!userId) {
      // The public pages show live numbers too. Without an account they simply ask again.
      const again = setInterval(() => setVersion((v) => v + 1), REFRESH_MS)
      return () => clearInterval(again)
    }
    let socket: WebSocket
    let retry: ReturnType<typeof setTimeout>
    let wait = 1000
    let closed = false
    const bump = () => setVersion((v) => v + 1)
    const open = () => {
      socket = new WebSocket(`${SITE.replace(/^http/, 'ws')}/ws/updates`)
      socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token: getToken(area) }))
      socket.onmessage = (message) => {
        if (JSON.parse(message.data).type === 'ready') {
          wait = 1000
          setOnline(true)
        }
        bump() // Also after reconnecting, to catch anything missed.
      }
      socket.onclose = () => {
        if (closed) return
        setOnline(false)
        retry = setTimeout(open, wait)
        wait = Math.min(wait * 2, 15_000)
      }
    }
    open()
    const refresh = setInterval(bump, REFRESH_MS) // Estimates move with the clock.
    return () => {
      closed = true
      clearTimeout(retry)
      clearInterval(refresh)
      socket.close()
    }
  }, [userId, area])

  const enter: Session['enter'] = ({ token, user: person }) => {
    if (area === 'patient' && person.role !== 'patient') setToken('staff', token)
    else {
      setToken(area, token)
      setUser(person)
    }
    return person
  }
  const signIn: Session['signIn'] = async (path, body) => enter(await api<{ token: string; user: User }>('POST', path, body))
  const signOut = () => {
    api('POST', 'auth/logout').catch(() => {})
    setToken(area, null)
    setUser(null)
  }

  if (!ready) return null
  return (
    <Context.Provider value={{ area, user, setUser, signIn, enter, signOut, version, online, api }}>
      {children}
    </Context.Provider>
  )
}

/** Loads data and keeps it fresh. Old data stays on screen while new data loads. */
export function useLoad<T>(path: string | null) {
  const { api, version } = useSession()
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)
  const shown = useRef(0)
  const reload = useCallback(() => {
    if (!path) return
    const mine = ++latest.current
    api<T>('GET', path)
      .then((value) => {
        if (mine < shown.current) return // The page already shows something newer.
        shown.current = mine
        setData(value)
        setError(null)
      })
      .catch((e: ApiError) => mine === latest.current && setError(e.code))
  }, [api, path])
  useEffect(() => {
    shown.current = latest.current + 1 // An answer about the last path must not appear under this one.
  }, [path])
  useEffect(reload, [reload, version])
  const replace = useCallback((value: T) => {
    shown.current = latest.current + 1 // Answers to earlier requests are now out of date.
    setData(value)
    // Someone else may have changed the queue while this answer was on its way, so ask once more.
    reload()
  }, [reload])
  return { data, error, reload, replace }
}

/** Runs one action at a time and keeps its error code for the page to show. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)
  const run = async (work: () => Promise<unknown>) => {
    if (running.current) return false
    running.current = true
    setBusy(true)
    setError(null)
    try {
      await work()
      return true
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'error')
      return false
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, error, run, setError }
}
