import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { createKolamScene, SceneState } from './kolamScene'

const FLAT = 'cq-flat'
export const prefersFlat = () => {
  try { return localStorage.getItem(FLAT) === '1' } catch { return false }
}
export const setFlat = (flat: boolean) => {
  try { localStorage.setItem(FLAT, flat ? '1' : '0') } catch { /* private mode */ }
  dispatchEvent(new Event(FLAT))
}

/**
 * The 3D queue. `children` is the flat kolam: it shows first, and stays if the patient
 * turned 3D off, asked the browser to save data, or the browser has no WebGL.
 * Three.js loads on its own, after the words are on screen.
 */
export function Kolam3D({ label, children, className = '', ...state }: SceneState & { /** Leave out for decoration. */ label?: string; children: ReactNode; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createKolamScene> | null>(null)
  const latest = useRef<SceneState>(state)
  const [flat, choose] = useState(prefersFlat)
  const [ready, setReady] = useState(false)
  const { mode, ahead, token, sign, minutes } = state

  useEffect(() => {
    const read = () => choose(prefersFlat())
    addEventListener(FLAT, read)
    return () => removeEventListener(FLAT, read)
  }, [])

  useEffect(() => {
    latest.current = { mode, ahead, token, sign, minutes }
    scene.current?.set(latest.current)
  }, [mode, ahead, token, sign, minutes])

  useEffect(() => {
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    if (flat || saveData) return
    let gone = false
    import('./kolamScene').then(async ({ createKolamScene }) => {
      await document.fonts.ready
      if (gone || !canvas.current) return
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      scene.current = createKolamScene(canvas.current, latest.current, still)
      canvas.current.addEventListener('webglcontextlost', () => setReady(false), { once: true })
      setReady(true)
    }).catch(() => setReady(false)) // The flat kolam is already there.
    return () => {
      gone = true
      scene.current?.dispose()
      scene.current = null
      setReady(false)
    }
  }, [flat])

  return (
    <div className={`relative ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {/* A canvas keeps one WebGL context for life, so switching back needs a new one. */}
      <canvas key={String(flat)} ref={canvas} aria-hidden="true" className={`absolute inset-0 size-full ${ready ? '' : 'invisible'}`} />
      {!ready && <div aria-hidden="true" className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  )
}
