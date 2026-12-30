/*
 * The queue as a small 3D clinic doorway. Each figure is a person, one kolam line loops
 * around everyone, and you wear gold and carry your token. Everything is built from simple
 * shapes in code, so there are no model files to download.
 * The scene is decoration: the page must always say the same thing in words.
 */
import * as THREE from 'three'
import { diamond, lines, row, type Point } from './kolamLines'

export interface SceneState {
  /** home: courtyard. queue: people at the door. delay: the same with a clock. turn: the door is open for you. */
  mode: 'home' | 'queue' | 'delay' | 'turn'
  ahead: number
  token: number | string
  /** Already translated, for example "Room 2" */
  sign: string
  /** Length of the delay, for the clock */
  minutes?: number
}

const C = { kaavi: '#a93a24', peacock: '#0d4650', turmeric: '#f5b52e', ink: '#14262b', rice: '#fffaf2', leaf: '#2f8f5b', marigold: '#f08a1d', brass: '#d9a441' }
const FLOOR = { home: '#1c6672', queue: '#c9543b', delay: '#fbd67f', turn: '#c9543b' }
const WALL = { home: '#f4e3cf', queue: '#f4e3cf', delay: '#0d4650', turn: '#f4e3cf' }
const CLOTHES = ['#1f7a86', '#e9e2f0', '#2f8f5b', '#e58f7b', '#6c4a8a']
const SKIN = ['#8d5a3c', '#b57a52', '#6f4530', '#a56a45', '#c58d63']
const GAP = 1.55
const SHOWN = 5

const mat = (color: string, roughness = 0.65) => new THREE.MeshStandardMaterial({ color, roughness })
const mesh = (geometry: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, roughness?: number) => {
  const m = new THREE.Mesh(geometry, mat(color, roughness))
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}

/** A flat label drawn on a canvas, used for the room sign and the token. */
function label(text: string, bg: string, fg: string, w: number, h: number, round: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w * 256
  canvas.height = h * 256
  const g = canvas.getContext('2d')!
  g.fillStyle = bg
  g.beginPath()
  g.roundRect(0, 0, canvas.width, canvas.height, round * 256)
  g.fill()
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let size = canvas.height * 0.68
  const font = () => { g.font = `800 ${size}px "Anek Tamil Variable", "Anek Tamil", sans-serif` }
  font()
  while (g.measureText(text).width > canvas.width * 0.84 && size > 10) { size *= 0.93; font() }
  g.fillText(text, canvas.width / 2, canvas.height * 0.55)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function person(i: number, you: boolean) {
  const g = new THREE.Group()
  const cloth = you ? C.turmeric : CLOTHES[i % CLOTHES.length]
  const profile = [[0, 0], [0.4, 0], [0.42, 0.06], [0.33, 0.5], [0.27, 0.86], [0.22, 1], [0, 1.06]].map(([x, y]) => new THREE.Vector2(x, y))
  g.add(mesh(new THREE.LatheGeometry(profile, 28), cloth))
  // A draped cloth across the shoulder
  const drape = mesh(new THREE.TorusGeometry(0.31, 0.038, 10, 36), you ? C.kaavi : i % 2 ? C.marigold : C.rice, 0, 0.62, 0)
  drape.rotation.set(Math.PI / 2, 0.62, 0)
  drape.scale.set(1.1, 0.98, 1.5)
  g.add(drape)
  g.add(mesh(new THREE.SphereGeometry(0.25, 28, 20), SKIN[i % SKIN.length], 0, 1.27, 0))
  const hair = mesh(new THREE.SphereGeometry(0.268, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), i % 5 === 3 ? '#b9b4ae' : '#2a1b17', 0, 1.29, -0.02)
  hair.rotation.x = -0.72
  g.add(hair)
  for (const x of [-0.085, 0.085]) g.add(mesh(new THREE.SphereGeometry(0.027, 10, 8), C.ink, x, 1.28, 0.236))
  if (i % 2 === 0) g.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), C.kaavi, 0, 1.36, 0.232))
  if (i % 2 === 0) g.add(mesh(new THREE.SphereGeometry(0.12, 16, 12), i % 5 === 3 ? '#b9b4ae' : '#2a1b17', 0, 1.3, -0.29))
  g.scale.setScalar(you ? 1.08 : 0.94 + (i % 3) * 0.05)
  return g
}

/** Rice-flour line on the floor. */
function kolamLine(points: Point[], gap: number, thick: number, color = C.rice) {
  const g = new THREE.Group()
  const { paths, rings, radius } = lines(points, gap)
  const flour = () => new THREE.MeshStandardMaterial({ color, roughness: 0.9, emissive: color, emissiveIntensity: 0.15 })
  const at = (x: number, y: number) => new THREE.Vector3(x - gap / 2, 0, y - gap / 2)
  const add = (curve: THREE.Curve<THREE.Vector3>, steps: number, closed: boolean) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, steps, thick, 8, closed), flour())
    m.scale.y = 0.5
    m.receiveShadow = true
    g.add(m)
  }
  for (const d of paths) {
    const n = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    const path = new THREE.CurvePath<THREE.Vector3>()
    let from = at(n[0], n[1])
    for (let i = 2; i < n.length; i += 6) {
      const to = at(n[i + 4], n[i + 5])
      path.add(new THREE.CubicBezierCurve3(from, at(n[i], n[i + 1]), at(n[i + 2], n[i + 3]), to))
      from = to
    }
    add(path, path.curves.length * 18, false)
  }
  for (const [x, y] of rings) {
    const c = at(x, y)
    const circle = Array.from({ length: 48 }, (_, i) => new THREE.Vector3(c.x + Math.cos(i / 48 * 2 * Math.PI) * radius, 0, c.z + Math.sin(i / 48 * 2 * Math.PI) * radius))
    add(new THREE.CatmullRomCurve3(circle, true), 96, true)
  }
  return g
}

function doorway(s: SceneState) {
  const g = new THREE.Group()
  const wall = new THREE.Shape()
  wall.moveTo(-1.35, 0); wall.lineTo(1.35, 0); wall.lineTo(1.35, 3.1); wall.lineTo(-1.35, 3.1); wall.lineTo(-1.35, 0)
  const hole = new THREE.Path()
  hole.moveTo(-0.68, 0); hole.lineTo(-0.68, 1.5); hole.absarc(0, 1.5, 0.68, Math.PI, 0, true); hole.lineTo(0.68, 0); hole.lineTo(-0.68, 0)
  wall.holes.push(hole)
  const front = mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.45, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 24 }), WALL[s.mode], 0, 0.02, -0.45)
  g.add(front)
  // Roof edge and step
  g.add(mesh(new THREE.BoxGeometry(3.05, 0.2, 0.85), C.kaavi, 0, 3.22, -0.2))
  g.add(mesh(new THREE.BoxGeometry(2.7, 0.14, 0.7), C.peacock, 0, 3.39, -0.2))
  // Warm light inside
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.3), new THREE.MeshBasicMaterial({ color: s.mode === 'turn' || s.mode === 'home' ? '#ffe2a0' : '#3a2320' }))
  inside.position.set(0, 1.12, -0.44)
  g.add(inside)
  // Door leaf on a hinge
  const hinge = new THREE.Group()
  hinge.position.set(-0.66, 0, -0.2)
  const leaf = new THREE.Shape()
  leaf.moveTo(0, 0.02); leaf.lineTo(0, 1.5); leaf.absarc(0.66, 1.5, 0.66, Math.PI, 0, true); leaf.lineTo(1.32, 0.02); leaf.lineTo(0, 0.02)
  hinge.add(mesh(new THREE.ExtrudeGeometry(leaf, { depth: 0.09, bevelEnabled: false, curveSegments: 24 }), s.mode === 'delay' ? C.kaavi : C.peacock))
  hinge.add(mesh(new THREE.SphereGeometry(0.07, 16, 12), C.brass, 1.14, 1.02, 0.15, 0.3))
  hinge.name = 'hinge'
  g.add(hinge)
  // Leaf and marigold garland above the door
  for (let i = 0; i < 9; i++) {
    const x = -0.96 + i * 0.24
    const y = 2.5 - Math.sin(i / 8 * Math.PI) * 0.17
    g.add(mesh(new THREE.SphereGeometry(0.085, 14, 10), i % 2 ? C.turmeric : C.marigold, x, y, 0.14))
    const leafDrop = mesh(new THREE.ConeGeometry(0.075, 0.3, 10), C.leaf, x, y - 0.2, 0.12)
    leafDrop.rotation.x = Math.PI
    leafDrop.scale.z = 0.4
    g.add(leafDrop)
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshBasicMaterial({ map: label(s.sign, s.mode === 'delay' ? '#ffffff' : C.peacock, s.mode === 'delay' ? C.ink : '#ffffff', 1.7, 0.42, 0.12), transparent: true }))
  sign.position.set(0, 2.82, 0.1)
  g.add(sign)
  // Potted plants and a brass lamp
  for (const x of [-1.75, 1.75]) {
    g.add(mesh(new THREE.CylinderGeometry(0.26, 0.19, 0.36, 20), x < 0 ? C.brass : C.kaavi, x, 0.18, 0.2, 0.4))
    for (let i = 0; i < 7; i++) {
      const blade = mesh(new THREE.ConeGeometry(0.1, 0.8, 8), i % 2 ? C.leaf : '#3fa66d', x + Math.cos(i * 0.9) * 0.13, 0.68, 0.2 + Math.sin(i * 0.9) * 0.13)
      blade.rotation.set(Math.sin(i * 0.9) * 0.45, 0, -Math.cos(i * 0.9) * 0.45)
      g.add(blade)
    }
  }
  return g
}

function clock(minutes: number) {
  const late60 = Math.min(minutes, 59) / 60
  const g = new THREE.Group()
  const rim = mesh(new THREE.TorusGeometry(0.98, 0.13, 16, 56), C.kaavi)
  const face = mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.12, 56), '#ffffff')
  face.rotation.x = Math.PI / 2
  g.add(rim, face)
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2
    g.add(mesh(new THREE.SphereGeometry(i % 3 ? 0.04 : 0.075, 12, 8), C.ink, Math.sin(a) * 0.76, Math.cos(a) * 0.76, 0.08))
  }
  // The late part of the hour, in turmeric
  const late = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.62, 48, 1, Math.PI / 2 - Math.PI * 2 * late60, Math.PI * 2 * late60), new THREE.MeshBasicMaterial({ color: C.turmeric }))
  late.position.z = 0.075
  g.add(late)
  const hand = (len: number, turn: number, name: string) => {
    const h = new THREE.Group()
    h.add(mesh(new THREE.BoxGeometry(0.07, len, 0.05), C.ink, 0, len / 2, 0.12))
    h.rotation.z = turn
    h.name = name
    g.add(h)
  }
  hand(0.42, -Math.PI * 2 * (10 + late60) / 12, 'hour')
  hand(0.68, -Math.PI * 2 * late60, 'minute')
  g.add(mesh(new THREE.SphereGeometry(0.08, 14, 10), C.kaavi, 0, 0, 0.16))
  // Stand
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.05, 14), C.peacock, 0, -1.5, 0))
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 28), C.peacock, 0, -2, 0))
  return g
}

function floor(w: number, d: number, color: string) {
  const s = new THREE.Shape()
  const r = Math.min(w, d) * 0.32
  const [x, y] = [-w / 2, -d / 2]
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  const m = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 4, curveSegments: 24 }), color, 0, -0.44, 0, 0.8)
  m.rotation.x = -Math.PI / 2
  return m
}

function free(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return
    if (o instanceof THREE.Mesh) o.geometry.dispose()
    const m = o.material as THREE.MeshBasicMaterial
    m.map?.dispose()
    m.dispose()
  })
  root.removeFromParent()
}

const ease = (t: number) => 1 - (1 - t) ** 3

/** Throws if the browser has no WebGL. Catch it and show the flat kolam instead. */
export function createKolamScene(canvas: HTMLCanvasElement, first: SceneState, still: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 80)
  scene.add(new THREE.HemisphereLight('#ffffff', '#c9a58f', 2.1))
  const sun = new THREE.DirectionalLight('#fff1d8', 2.6)
  sun.position.set(-5, 10, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 5
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 })
  sun.shadow.normalBias = 0.03
  scene.add(sun)

  const world = new THREE.Group()
  scene.add(world)
  let set = new THREE.Group()
  let people: { body: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; leaving: boolean }[] = []
  let state = first
  let began = performance.now()
  let frame = 0
  let visible = true
  const look = { x: 0, y: 0, tx: 0, ty: 0 }
  let extent = [-5, 5, -3, 3] // left, right, bottom, top of the scene as the camera sees it

  const spot = (i: number) => new THREE.Vector3(i * GAP, 0, 0)
  const shown = (s: SceneState) => (s.mode === 'home' ? 0 : s.mode === 'turn' ? 1 : Math.min(s.ahead, SHOWN) + 1)

  function badge(s: SceneState) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(String(s.token), '#ffffff', C.ink, 1.05, 0.72, 0.24), depthTest: false }))
    sprite.scale.set(1.05, 0.72, 1)
    sprite.position.y = 2.12
    sprite.renderOrder = 5
    sprite.name = 'badge'
    return sprite
  }

  function build(next: SceneState) {
    const before = state
    const sameQueue = people.length > 0 && next.mode === before.mode && next.mode !== 'home' && next.mode !== 'turn'
    const steps = sameQueue ? shown(before) - shown(next) : 0
    const old = people
    old.forEach((p) => p.body.removeFromParent())
    free(set)
    set = new THREE.Group()
    world.add(set)
    people = []
    state = next
    began = performance.now()

    const n = shown(next)
    if (next.mode === 'home') {
      set.add(floor(9.4, 7.6, FLOOR.home))
      const line = kolamLine(diamond(3), 1.06, 0.055)
      line.name = 'line'
      line.position.set(-2.12, 0.02, -1.15)
      set.add(line)
      diamond(3).forEach(([x, y]) => set.add(mesh(new THREE.SphereGeometry(0.1, 16, 12), C.turmeric, (x - 2) * 1.06, 0.06, (y - 2) * 1.06 + 0.97)))
      const door = doorway(next)
      door.position.set(0, 0, -2.35)
      set.add(door)
      ;[[-3.3, 0.2, 0], [3.3, 0.9, 1], [2.75, 2.35, 3]].forEach(([x, z, i]) => {
        const p = person(i, false)
        p.position.set(x, 0, z)
        p.rotation.y = x < 0 ? 0.8 : -0.8
        set.add(p)
      })
    } else {
      const long = n * GAP
      const wide = long + 3.6
      const mid = (n - 1) * GAP / 2
      const f = floor(wide, 4.1, FLOOR[next.mode])
      f.position.x = 0
      set.add(f)
      const centre = new THREE.Group()
      centre.position.x = -mid + 1.45
      centre.name = 'centre'
      set.add(centre)
      const line = kolamLine(row(n), GAP, 0.06, next.mode === 'delay' ? C.kaavi : C.rice)
      line.name = 'line'
      line.position.y = 0.02
      centre.add(line)
      const door = doorway(next)
      door.position.set(-2.25, 0, -0.75)
      door.rotation.y = 0.62
      centre.add(door)
      if (next.mode === 'delay') {
        const c = clock(next.minutes ?? 40)
        c.position.set((n > 2 ? (n - 1) / 2 : 0.3) * GAP + 0.1, 2.08, -1.6) // Clear of the token badge
        c.name = 'clock'
        centre.add(c)
      }
      // Loose marigold petals
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4
        const petal = mesh(new THREE.SphereGeometry(0.055, 10, 8), i % 2 ? C.turmeric : C.marigold, (long / 2 + 0.2) * Math.cos(a) * 0.96 + mid, 0.02, 1.35 + Math.sin(a) * 0.28)
        petal.scale.y = 0.5
        centre.add(petal)
      }
      for (let i = 0; i < n; i++) {
        const you = i === n - 1
        const key = shown(before) === n || !sameQueue ? i : i + steps
        const body = person(you ? 1 : key, you)
        if (you) body.add(badge(next))
        else if (i === 0 && next.ahead > SHOWN) {
          const more = badge({ ...next, token: `+${next.ahead - SHOWN + 1}` })
          body.add(more)
        }
        const to = spot(i)
        const from = steps ? spot(i + steps) : to.clone()
        centre.add(body)
        body.rotation.y = -0.5
        people.push({ body, from, to, leaving: false })
      }
      // Whoever was at the front walks in through the door
      for (let i = 0; i < Math.min(steps, 1); i++) {
        const body = person(0, false)
        centre.add(body)
        people.push({ body, from: spot(0), to: new THREE.Vector3(-2.1, 0, -0.7), leaving: true })
      }
    }
    measure()
    resize()
  }

  function measure() {
    camera.position.set(0, 9.4, 15.5)
    camera.lookAt(0, 1, 0)
    camera.updateMatrixWorld()
    people.forEach((p) => p.body.position.copy(p.to))
    world.rotation.set(0, rest(), 0)
    world.updateMatrixWorld(true)
    const all = new THREE.Box2()
    const part = new THREE.Box3()
    const v = new THREE.Vector3()
    set.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return
      o.geometry.computeBoundingBox()
      part.copy(o.geometry.boundingBox!)
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? part.max.x : part.min.x, i & 2 ? part.max.y : part.min.y, i & 4 ? part.max.z : part.min.z)
        v.applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
        all.expandByPoint(new THREE.Vector2(v.x, v.y))
      }
    })
    extent = [all.min.x, all.max.x, all.min.y, all.max.y]
  }
  const rest = () => (state.mode === 'home' ? -0.32 : -0.2)

  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.position.set(0, 9.4, 15.5)
    camera.lookAt(0, 1, 0)
    camera.updateMatrixWorld()
    // Fit what is really there, seen from the camera, with room to turn a little.
    const [x0, x1, y0, y1] = extent
    const half = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / (w / h)) * 1.05
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
    camera.top = cy + half
    camera.bottom = cy - half
    camera.left = cx - half * w / h
    camera.right = cx + half * w / h
    camera.updateProjectionMatrix()
    draw()
  }

  function draw(now = performance.now()) {
    const t = still ? 1 : Math.min((now - began) / 1100, 1)
    const e = ease(t)
    look.x += (look.tx - look.x) * 0.06
    look.y += (look.ty - look.y) * 0.06
    world.rotation.y = rest() + look.x * 0.16
    world.rotation.x = look.y * 0.05
    set.getObjectByName('line')?.children.forEach((m) => {
      const g = (m as THREE.Mesh).geometry
      g.setDrawRange(0, Math.ceil((g.index!.count * e) / 6) * 6)
    })
    const hinge = set.getObjectByName('hinge')
    if (hinge) hinge.rotation.y = state.mode === 'turn' ? -1.9 * e : state.mode === 'home' ? -1.2 : people.some((p) => p.leaving) ? -1.9 * Math.sin(Math.PI * t) : 0
    const minute = set.getObjectByName('minute')
    if (minute) minute.rotation.z = -Math.PI * 2 * Math.min(state.minutes ?? 40, 59) / 60 * e
    for (const p of people) {
      p.body.position.lerpVectors(p.from, p.to, e)
      const walking = !p.from.equals(p.to) && t < 1
      p.body.position.y = walking ? Math.abs(Math.sin(t * Math.PI * 3)) * 0.13 : 0
      if (p.leaving) p.body.visible = t < 0.72
      const b = p.body.getObjectByName('badge')
      if (b) b.position.y = 2.12 + (still ? 0 : Math.sin(now / 700) * 0.05)
    }
    renderer.render(scene, camera)
  }

  function loop(now: number) {
    draw(now)
    frame = visible && !still && !document.hidden ? requestAnimationFrame(loop) : 0
  }
  const start = () => {
    cancelAnimationFrame(frame)
    if (still) draw()
    else frame = requestAnimationFrame(loop)
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    look.tx = (e.clientX / innerWidth) * 2 - 1
    look.ty = (e.clientY / innerHeight) * 2 - 1
  }

  build(first)
  const sizes = new ResizeObserver(resize)
  sizes.observe(canvas)
  const seen = new IntersectionObserver(([x]) => { visible = x.isIntersecting; if (visible) start() })
  seen.observe(canvas)
  document.addEventListener('visibilitychange', start)
  if (!still) addEventListener('pointermove', move)
  start()

  return {
    set(next: SceneState) {
      if (JSON.stringify(next) !== JSON.stringify(state)) { build(next); start() }
    },
    /** Call once the web font has loaded, so the sign uses it. */
    refresh() { people = []; build(state); start() },
    dispose() {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      seen.disconnect()
      document.removeEventListener('visibilitychange', start)
      removeEventListener('pointermove', move)
      free(world)
      renderer.dispose()
    },
  }
}
