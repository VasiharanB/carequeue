import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from '../ui'
import { showOnDevice } from './native'
import { usePrefs } from './prefs'
import { useLoad, useSession } from './session'

export interface AlertItem {
  id: number; kind: string; params: Record<string, unknown>; at: string
  visit?: number; token?: number; doctor_id?: number
  doctor: { name: string; name_ta: string; room: string }
}
interface Feed { seen: number; items: AlertItem[] }

const Context = createContext<{ items: AlertItem[]; seen: number; unread: number; markSeen: () => void }>(
  { items: [], seen: 0, unread: 0, markSeen: () => {} })
export const useAlerts = () => useContext(Context)

/**
 * Keeps the list fresh, and shows each new alert as it arrives: a card on the page, or the
 * device's own notification when CareQueue is open behind something else.
 */
export function AlertsProvider({ text, to, quiet = [], labels, onNew, children }: {
  text: (item: AlertItem) => string; to: (item: AlertItem) => string; quiet?: string[]
  labels: { open: string; close: string }; onNew?: (item: AlertItem) => void; children: ReactNode
}) {
  const { user, api } = useSession()
  const { pathname } = useLocation()
  const prefs = usePrefs()
  const { data, replace } = useLoad<Feed>(user ? 'alerts' : null)
  const feed = user ? data : null
  const last = useRef<number | null>(null)
  const [shown, setShown] = useState<AlertItem | null>(null)
  const latest = useRef({ text, to, onNew, prefs, pathname, quiet })
  useEffect(() => { latest.current = { text, to, onNew, prefs, pathname, quiet } })

  useEffect(() => { last.current = null }, [user?.id])
  useEffect(() => {
    if (!feed) return
    const now = latest.current
    const newest = feed.items.find((i) => !now.quiet.includes(i.kind) && now.text(i))
    const before = last.current
    last.current = Math.max(before ?? 0, feed.items[0]?.id ?? 0)
    if (before === null || !newest || newest.id <= before) return
    if (now.prefs.vibrate) navigator.vibrate?.(newest.kind === 'called' ? [400, 150, 400, 150, 400] : [250, 100, 250])
    now.onNew?.(newest)
    if (document.hidden) void showOnDevice(newest.id, now.text(newest), now.to(newest))
    // That page already says it, in full.
    if (now.pathname !== now.to(newest)) setShown(newest)
  }, [feed])
  useEffect(() => {
    if (!shown) return
    const timer = setTimeout(() => setShown(null), 12_000)
    return () => clearTimeout(timer)
  }, [shown])

  const items = feed?.items.filter((i) => text(i)) ?? []
  const seen = feed?.seen ?? 0
  const top = feed?.items[0]?.id ?? 0
  const markSeen = () => { if (top > seen) api<Feed>('POST', 'alerts', { seen: top }).then(replace).catch(() => {}) }
  return (
    <Context.Provider value={{ items, seen, unread: items.filter((i) => i.id > seen).length, markSeen }}>
      {children}
      {shown && user && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-[460px] items-center gap-3 rounded-card bg-deep py-3 pr-2 pl-4 text-white shadow-lift sm:right-6 sm:bottom-6 sm:left-auto sm:mx-0">
          <Icon name="bell" />
          <span className="min-w-0 flex-1 py-1 text-sm font-semibold">{text(shown)}</span>
          <Link to={to(shown)} onClick={() => setShown(null)} className="flex min-h-11 flex-none items-center rounded-control bg-white px-4 text-sm font-semibold text-ink">{labels.open}</Link>
          <button type="button" aria-label={labels.close} onClick={() => setShown(null)} className="flex size-11 flex-none items-center justify-center"><Icon name="close" size={20} /></button>
        </div>
      )}
    </Context.Provider>
  )
}

/** The list itself, the newest first. */
export function AlertList({ text, to, when }: { text: (i: AlertItem) => string; to: (i: AlertItem) => string; when: (at: string) => string }) {
  const { items, seen, markSeen } = useAlerts()
  // What was new when the page opened stays marked while it is open.
  const [first] = useState(seen)
  const [known, setKnown] = useState<number | null>(seen || null)
  if (known === null && seen) setKnown(seen)
  const mark = useRef(markSeen)
  useEffect(() => { mark.current = markSeen })
  const top = items[0]?.id
  useEffect(() => { if (top) mark.current() }, [top])
  return (
    <ol className="flex flex-col overflow-hidden rounded-card bg-white shadow-card">
      {items.map((i) => (
        <li key={i.id} className="border-b border-line last:border-0">
          <Link to={to(i)} className="flex min-h-16 items-center gap-4 px-5 py-4 hover:bg-brand-soft">
            <span aria-hidden="true" className={`size-2.5 flex-none rounded-full ${i.id > first ? 'bg-brand' : 'bg-line'}`} />
            <span className="min-w-0 flex-1"><span className={i.id > first ? 'font-semibold' : ''}>{text(i)}</span><span className="block text-sm text-muted">{when(i.at)}</span></span>
            <span className="text-brand"><Icon name="next" size={20} /></span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
