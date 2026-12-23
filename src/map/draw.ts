import { cityLevel, type City, type Game } from '../game/game'
import { COUNTRIES } from '../game/countries'
import { NEIGHBOUR_TOWNS } from '../game/land'
import type { NewState } from '../game/gov'
import { groundAt, railwayRoute, type Railway } from '../game/railway'
import { DEPOSITS, WORK_NAMES, type Work } from '../game/works'
import { MAP_HALF, type Atlas } from './atlas'
import { drawCity, drawDeposit, drawFlag, drawWork, iconSize, stamp } from './glyphs'
import { drawArrow, drawFlows, type Flows } from './flows'
import { drawDam, type DamState } from './dam'
import { EDGE, INK } from './ink'
import { COUNTRY_NAMES, RANGE_NAMES, STATE_NAMES, WATER_NAMES, type Name } from './names'

type Ctx = CanvasRenderingContext2D

/** Where the player is looking: the middle of the screen, and pixels per map unit. */
export interface View {
  x: number
  z: number
  scale: number
}

export interface Screen {
  width: number
  height: number
  ratio: number
}

export const toScreen = (v: View, s: Screen, x: number, z: number) => [(x - v.x) * v.scale + s.width / 2, (z - v.z) * v.scale + s.height / 2]
export const toMap = (v: View, s: Screen, px: number, py: number) => [(px - s.width / 2) / v.scale + v.x, (py - s.height / 2) / v.scale + v.z]

export const people = (n: number) =>
  n >= 999_500 ? `${(n / 1_000_000).toFixed(2)} million` : n >= 10_000 ? `${Math.round(n / 1000).toLocaleString('en')},000` : Math.floor(n).toLocaleString('en')

const SERIF = 'Alegreya, Georgia, serif'
const CAPS = '"Alegreya SC", Alegreya, Georgia, serif'
const SANS = '"Alegreya Sans", system-ui, sans-serif'
export const MAP_FONTS = [`800 20px ${CAPS}`, `700 20px ${SERIF}`, `italic 500 20px ${SERIF}`, `500 16px ${SANS}`]

const fade = (v: number, from: number, to: number) => Math.max(0, Math.min(1, (v - from) / (to - from)))

/** Letters set one by one along a gentle curve, as in a printed atlas. */
function word(g: Ctx, v: View, s: Screen, n: Name, font: (px: number) => string, color: string, alpha: number, halo = 0.7, smallest = 0) {
  const px = Math.min(n.most ?? 999, Math.max(smallest, n.size * v.scale))
  if (alpha <= 0.02 || px < 5) return
  const [cx, cy] = toScreen(v, s, n.x, n.z)
  g.font = font(px)
  const gap = (n.space / n.size) * px
  const letters = [...n.text].map((ch) => ({ ch, w: g.measureText(ch).width }))
  const total = letters.reduce((sum, l) => sum + l.w + gap, -gap)
  if (cx + total < 0 || cx - total > s.width || cy + total < 0 || cy - total > s.height) return
  g.save()
  g.translate(cx, cy)
  g.rotate(n.turn ?? 0)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.globalAlpha = alpha
  g.lineJoin = 'round'
  const set = (paint: (ch: string) => void) => {
    let at = -total / 2
    for (const { ch, w } of letters) {
      const t = (at + w / 2) / (total / 2)
      const bend = n.bend ?? 0
      g.save()
      g.translate(at + w / 2, bend * total * 0.25 * t * t)
      g.rotate(bend * t)
      paint(ch)
      g.restore()
      at += w + gap
    }
  }
  if (halo > 0) {
    g.strokeStyle = `rgba(251,245,230,${halo})`
    g.lineWidth = Math.max(2, px * 0.16)
    set((ch) => g.strokeText(ch, 0, 0))
  }
  g.fillStyle = color
  set((ch) => g.fillText(ch, 0, 0))
  g.restore()
}

function useMapSpace(g: Ctx, v: View, s: Screen) {
  const k = v.scale * s.ratio
  g.setTransform(k, 0, 0, k, (s.width / 2 - v.x * v.scale) * s.ratio, (s.height / 2 - v.z * v.scale) * s.ratio)
}

export type Line = [number, number][]

function trace(g: Ctx, v: View, s: Screen, points: Line) {
  g.beginPath()
  for (const p of points) g.lineTo(...(toScreen(v, s, p[0], p[1]) as [number, number]))
}

/** A railway as atlases print it: a dark line with light pieces in it. */
function railway(g: Ctx, v: View, s: Screen, r: Railway) {
  const wide = Math.min(7, Math.max(3.6, v.scale * 0.24))
  g.lineCap = 'butt'
  g.lineJoin = 'round'
  trace(g, v, s, r.points)
  for (const [color, width] of [['rgba(251,245,230,0.85)', wide + 3], [INK.line, wide]] as const) {
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  g.strokeStyle = '#fdf8ea'
  g.lineWidth = wide - 2.2
  g.setLineDash([wide * 1.7, wide * 1.7])
  g.stroke()
  g.setLineDash([])
  // Bridges get their two railings.
  if (!railwayRoute(r).bridges) return
  g.strokeStyle = INK.line
  g.lineWidth = 1.5
  for (const [a, b] of bridgesOf(r)) {
    const [[x0, y0], [x1, y1]] = [toScreen(v, s, ...a), toScreen(v, s, ...b)]
    const l = Math.hypot(x1 - x0, y1 - y0) || 1
    const [nx, ny] = [(-(y1 - y0) / l) * (wide / 2 + 2.6), ((x1 - x0) / l) * (wide / 2 + 2.6)]
    for (const k of [-1, 1]) {
      g.beginPath()
      g.moveTo(x0 + nx * k * 1.7, y0 + ny * k * 1.7)
      g.lineTo(x0 + nx * k + ((x1 - x0) / l) * 2.5, y0 + ny * k + ((y1 - y0) / l) * 2.5)
      g.lineTo(x1 + nx * k - ((x1 - x0) / l) * 2.5, y1 + ny * k - ((y1 - y0) / l) * 2.5)
      g.lineTo(x1 + nx * k * 1.7, y1 + ny * k * 1.7)
      g.stroke()
    }
  }
}

const spans = new WeakMap<Railway, [[number, number], [number, number]][]>()
/** Where a railway crosses rivers. */
function bridgesOf(r: Railway) {
  let list = spans.get(r)
  if (list) return list
  spans.set(r, (list = []))
  let start: [number, number] | null = null
  let last = r.points[0]
  for (let n = 1; n < r.points.length; n++) {
    const [a, b] = [r.points[n - 1], r.points[n]]
    for (let k = 1; k <= 4; k++) {
      const p: [number, number] = [a[0] + ((b[0] - a[0]) * k) / 4, a[1] + ((b[1] - a[1]) * k) / 4]
      const wet = groundAt(...p) === 'bridge'
      if (wet) start ??= last
      else if (start) {
        list.push([start, p])
        start = null
      }
      last = p
    }
  }
  return list
}

/** The printed page: everything that only changes when the player moves the map. */
export function drawPage(g: Ctx, atlas: Atlas, v: View, s: Screen, cities: City[], railways: Railway[], works: Work[], states: NewState[], home = '', fallen: number[] = [], dam: DamState | null = null) {
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.fillStyle = INK.seaFar
  g.fillRect(0, 0, s.width * s.ratio, s.height * s.ratio)
  useMapSpace(g, v, s)
  /** Pixels to map units, for lines that keep their width while zooming. */
  const px = 1 / v.scale
  const H = MAP_HALF
  g.imageSmoothingQuality = 'high'
  g.lineJoin = g.lineCap = 'round'
  g.drawImage(atlas.seaPaint, -H, -H, 2 * H, 2 * H)

  g.strokeStyle = INK.seaLine
  for (const w of atlas.waterlines) {
    g.globalAlpha = w.alpha
    g.lineWidth = Math.max(0.8 * px, 0.05)
    g.stroke(w.path)
  }
  g.globalAlpha = 1

  g.save()
  g.clip(atlas.land)
  g.drawImage(atlas.landPaint, -H, -H, 2 * H, 2 * H)

  // Roomy grid of the empire's surveyors, very faint.
  g.strokeStyle = 'rgba(42,58,67,0.07)'
  g.lineWidth = px
  g.beginPath()
  for (let a = -80; a <= 80; a += 20) {
    g.moveTo(a, -H)
    g.lineTo(a, H)
    g.moveTo(-H, a)
    g.lineTo(H, a)
  }
  g.stroke()

  g.setLineDash([0.02, Math.max(0.34, 4 * px)])
  g.strokeStyle = 'rgba(42,58,67,0.75)'
  g.lineWidth = Math.max(0.1, 1.5 * px)
  g.stroke(atlas.states)
  g.setLineDash([])

  g.strokeStyle = 'rgba(42,58,67,0.45)'
  for (const r of atlas.rivers) {
    g.lineWidth = r.width + Math.max(0.1, 1.6 * px)
    g.stroke(r.path)
  }
  // Below a closed dam the river is thin, and its dry bed shows.
  for (const r of atlas.rivers) {
    const left = r.below && dam ? 1 - dam.missing * 0.9 : 1
    if (left < 1) {
      g.strokeStyle = '#d9c593'
      g.lineWidth = Math.max(r.width, 1.4 * px)
      g.stroke(r.path)
    }
    g.strokeStyle = INK.river
    g.lineWidth = Math.max(r.width * left, 1.2 * px)
    g.stroke(r.path)
  }
  g.fillStyle = INK.river
  g.fill(atlas.lake)
  g.strokeStyle = 'rgba(42,58,67,0.7)'
  g.lineWidth = Math.max(0.06, 1.1 * px)
  g.stroke(atlas.lake)

  const border = (path: Path2D, width: number) => {
    g.strokeStyle = 'rgba(251,245,230,0.75)'
    g.lineWidth = Math.max(width * 2.4, 4 * px)
    g.stroke(path)
    g.strokeStyle = INK.line
    g.lineWidth = Math.max(width, 1.5 * px)
    const dash = Math.max(0.75, 7 * px)
    g.setLineDash([dash, dash * 0.55, dash * 0.04, dash * 0.55])
    g.stroke(path)
    g.setLineDash([])
  }
  border(atlas.borders, 0.14)
  border(atlas.homeBorder, 0.17)
  g.restore()

  g.strokeStyle = INK.line
  g.lineWidth = Math.max(0.1, 1.3 * px)
  g.stroke(atlas.land)

  const [x0, z0] = toMap(v, s, 0, 0)
  const [x1, z1] = toMap(v, s, s.width, s.height)
  for (const d of atlas.glyphs) {
    if (d.x < x0 - 3 || d.x > x1 + 3 || d.z < z0 - 1 || d.z > z1 + 6) continue
    if (cities.some((c) => Math.hypot(c.x - d.x, c.z - d.z + d.width * 0.3) < c.radius * 0.92)) continue
    if (works.some((w) => Math.abs(w.x - d.x) < 1.5 && Math.abs(w.z - d.z) < 1.2)) continue
    if (NEIGHBOUR_TOWNS.some((t) => Math.abs(t.x - d.x) < 2.6 && Math.abs(t.z - d.z) < 2)) continue
    stamp(g, d.sprite, d.x, d.z, d.width, d.width * v.scale * s.ratio)
  }

  if (dam) {
    g.setTransform(s.ratio, 0, 0, s.ratio, 0, 0)
    drawDam(g, v, s, dam)
    useMapSpace(g, v, s)
  }

  // Before the first city, only the player's own land is bright.
  if (!cities.length) {
    g.fillStyle = 'rgba(24,48,60,0.42)'
    g.fill(atlas.abroad, 'evenodd')
  }

  g.setTransform(s.ratio, 0, 0, s.ratio, 0, 0)
  for (const r of railways) railway(g, v, s, r)
  const far = 1 - fade(v.scale, 14, 24)
  const caps = (p: number) => `800 ${p}px ${CAPS}`
  const italic = (p: number) => `italic 500 ${p}px ${SERIF}`
  WATER_NAMES.forEach((n) => word(g, v, s, n, italic, '#2c6678', n.size < 2 ? fade(v.scale, 10, 14) : 0.9, n.size < 2 ? 0.6 : 0))
  RANGE_NAMES.forEach((n) => word(g, v, s, n, italic, INK.line, fade(v.scale, 7, 10), 1))
  COUNTRY_NAMES.forEach((n, i) => word(g, v, s, n, caps, fallen.includes(i + 1) ? '#94590a' : EDGE[i + 1], 0.35 + far * 0.6, 0.65))
  // From far away the player's country has one name. Closer in, its states take over.
  const close = fade(v.scale, 5.8, 6.1)
  word(g, v, s, { text: home || COUNTRIES[0].name, x: 0, z: 3, size: 4, space: 0.3, bend: 0.2 }, caps, '#94590a', 1 - close, 0.8)
  STATE_NAMES.forEach((n) => word(g, v, s, n, caps, '#7a5a1e', close * 0.72, 0.5, 11))
  // New states have their name above their city.
  for (const n of states) {
    const radius = cities.find((c) => c.id === n.city)?.radius ?? 2
    word(g, v, s, { text: n.name, x: n.x, z: n.z - radius - 1.7, size: 1.5, space: 0.3, bend: 0.2, most: 26 }, caps, '#7a5a1e', close * 0.72, 0.5, 11)
  }
}

/** The railway that the player plans or taps. */
export interface LinePlan {
  points: Line | null
  /** Under the finger, before it is made smooth. */
  trace: Line | null
  ok: boolean
  from: number
  to: number | null
  /** Cities that can be the other end. */
  open: number[]
}

function drawLine(g: Ctx, v: View, s: Screen, points: Line, color: string, dashed = false) {
  g.lineCap = g.lineJoin = 'round'
  trace(g, v, s, points)
  g.strokeStyle = 'rgba(251,245,230,0.9)'
  g.lineWidth = 9
  g.stroke()
  g.strokeStyle = color
  g.lineWidth = 4.6
  if (dashed) g.setLineDash([2, 9])
  g.stroke()
  g.setLineDash([])
}

export interface Plan {
  x: number
  z: number
  radius: number
  ok: boolean
}

/** Icons grow with the map, but slower than the land does. */
export const iconWidth = (v: View, population: number) => iconSize(population) * Math.min(2.1, Math.max(0.85, (v.scale / 16) ** 0.55))

/** Farms and mines grow a little with the zoom, like cities. */
export const workWidth = (v: View, size: number) => (36 + size * 5) * Math.min(1.9, Math.max(0.72, (v.scale / 16) ** 0.55))

function cityLabel(g: Ctx, x: number, y: number, name: string, count: string, big: boolean, strong: boolean) {
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.lineJoin = 'round'
  g.strokeStyle = 'rgba(251,245,230,0.92)'
  const line = (text: string, font: string, dy: number, color: string) => {
    g.font = font
    g.lineWidth = 4
    g.strokeText(text, x, y + dy)
    g.fillStyle = color
    g.fillText(text, x, y + dy)
  }
  line(name, `${strong ? 700 : 500} ${big ? 19 : 14.5}px ${SERIF}`, 0, strong ? INK.line : INK.soft)
  if (count) line(count, `500 ${big ? 15 : 13}px ${SANS}`, big ? 16 : 14, strong ? '#44545b' : INK.soft)
  return g.measureText(count).width
}

/** Cities, the chosen spot and the circle of a new city. Drawn again whenever the game moves on. */
export function drawOverlay(g: Ctx, v: View, s: Screen, state: { cities: City[]; works: Work[]; work: number | null; selected: number | null; spot: { x: number; z: number } | null; plan: Plan | null; line: LinePlan | null; chosen: Railway | null; born: Map<number, number>; now: number; war?: () => boolean; flows?: { flows: Flows; game: Game; step: number; lines: boolean } | null }) {
  g.setTransform(s.ratio, 0, 0, s.ratio, 0, 0)
  g.clearRect(0, 0, s.width, s.height)
  let moving = false

  for (const t of NEIGHBOUR_TOWNS) {
    const [x, y] = toScreen(v, s, t.x, t.z)
    if (x < -120 || y < -60 || x > s.width + 60 || y > s.height + 60) continue
    if (!t.capital && v.scale < 5.5) continue
    const w = iconWidth(v, t.population) * 0.72
    g.save()
    g.globalAlpha = 0.85
    g.translate(x, y)
    g.scale(w, w)
    drawCity(g, cityLevel(t.population), t.name.length * 7)
    g.restore()
    if (v.scale > 4) cityLabel(g, x + w * 0.58, y + 1, t.name, v.scale > 9 ? people(t.population) : '', false, false)
  }

  if (state.chosen) {
    trace(g, v, s, state.chosen.points)
    g.strokeStyle = 'rgba(217,143,31,0.6)'
    g.lineWidth = 15
    g.lineCap = g.lineJoin = 'round'
    g.stroke()
    railway(g, v, s, state.chosen)
  }
  const { line } = state
  if (line?.trace) drawLine(g, v, s, line.trace, '#c77a10', true)
  else if (line?.points) drawLine(g, v, s, line.points, line.ok ? INK.good : INK.bad)

  for (const c of state.cities) {
    const [x, y] = toScreen(v, s, c.x, c.z)
    const r = c.radius * v.scale
    // The start, the end, and every city that a line could go to.
    if (line && (line.from === c.id || line.to === c.id || (line.to === null && line.open.includes(c.id)))) {
      g.beginPath()
      g.arc(x, y, Math.max(r, 24) + 6, 0, 7)
      g.strokeStyle = 'rgba(251,245,230,0.9)'
      g.lineWidth = 7
      g.stroke()
      g.strokeStyle = line.from === c.id || line.to === c.id ? INK.good : '#d98f1f'
      g.lineWidth = 3.4
      g.stroke()
    }
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fillStyle = state.selected === c.id ? 'rgba(255,250,236,0.62)' : 'rgba(255,250,236,0.4)'
    g.fill()
    g.setLineDash([5, 5])
    g.lineWidth = state.selected === c.id ? 2.2 : 1.3
    g.strokeStyle = INK.line
    g.stroke()
    g.setLineDash([])
  }
  if (state.flows?.lines) drawFlows(g, v, s, state.flows.flows, state.flows.game, state.flows.step)
  // What lies in the ground, and the farms and mines.
  for (const d of DEPOSITS) {
    if (v.scale < 5 || !state.cities.length || state.works.some((w) => w.x === d.x && w.z === d.z)) continue
    const [x, y] = toScreen(v, s, d.x, d.z)
    const w = v.scale > 11 ? 26 : 20
    g.save()
    g.translate(x, y)
    g.scale(w, w)
    drawDeposit(g, d.kind)
    g.restore()
    cityLabel(g, x + w * 0.62, y + 4, d.kind[0].toUpperCase() + d.kind.slice(1), '', false, false)
  }
  for (const k of [...state.works].sort((a, b) => a.z - b.z)) {
    const [x, y] = toScreen(v, s, k.x, k.z)
    const w = workWidth(v, k.size)
    if (state.work === k.id) {
      g.beginPath()
      g.ellipse(x, y, w * 0.72, w * 0.42, 0, 0, 7)
      g.fillStyle = 'rgba(240,179,46,0.5)'
      g.fill()
    }
    g.save()
    g.translate(x, y)
    g.scale(w, w)
    drawWork(g, k.kind, k.size)
    g.restore()
    if (v.scale > 11) cityLabel(g, x + w * 0.6, y + 5, WORK_NAMES[k.kind], '', false, false)
  }
  for (const c of [...state.cities].sort((a, b) => a.z - b.z)) {
    const [x, y] = toScreen(v, s, c.x, c.z)
    const w = iconWidth(v, c.population)
    // A new city drops onto the page and settles.
    const age = (state.now - (state.born.get(c.id) ?? -9999)) / 550
    if (age < 1) moving = true
    const t = Math.min(1, age)
    const settle = t < 1 ? 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 : 1
    g.save()
    g.translate(x, y + w * 0.1 - (1 - t) ** 2 * 46)
    g.scale(w * settle, w * settle)
    drawCity(g, cityLevel(c.population), c.seed)
    if (c.capital) {
      g.translate(-0.5, 0)
      g.scale(0.72, 0.72)
      drawFlag(g)
    }
    g.restore()
    // Beside the circle, never across its edge.
    if (t > 0.6) {
      const from = x + Math.max(w * 0.6, c.radius * v.scale + 6)
      const wide = cityLabel(g, from, y + 4, c.name, people(c.population), true, true)
      if (state.flows) drawArrow(g, from + wide + 13, y + 15, state.flows.flows.rates.get(c.id) ?? 0)
    }
  }

  if (state.war?.()) moving = true

  if (state.spot) {
    const [x, y] = toScreen(v, s, state.spot.x, state.spot.z)
    g.lineCap = 'round'
    for (const [color, width] of [[INK.paper, 6], [INK.line, 2.6]] as const) {
      g.strokeStyle = color
      g.lineWidth = width
      g.beginPath()
      g.moveTo(x - 6, y - 6)
      g.lineTo(x + 6, y + 6)
      g.moveTo(x + 6, y - 6)
      g.lineTo(x - 6, y + 6)
      g.stroke()
    }
  }

  if (state.plan) {
    const p = state.plan
    const [x, y] = toScreen(v, s, p.x, p.z)
    const r = p.radius * v.scale
    const color = p.ok ? INK.good : INK.bad
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.globalAlpha = 0.24
    g.fillStyle = color
    g.fill()
    g.globalAlpha = 1
    g.lineWidth = 6
    g.strokeStyle = 'rgba(251,245,230,0.85)'
    g.stroke()
    g.lineWidth = 2.6
    g.strokeStyle = color
    g.stroke()
    g.beginPath()
    g.arc(x, y, 4, 0, 7)
    g.fillStyle = color
    g.fill()
    // Handle for changing the size.
    g.beginPath()
    g.arc(x + r, y, 13, 0, 7)
    g.fillStyle = INK.paper
    g.fill()
    g.lineWidth = 2.6
    g.stroke()
    g.lineCap = g.lineJoin = 'round'
    g.beginPath()
    for (const side of [-1, 1]) {
      g.moveTo(x + r + side * 3, y - 4)
      g.lineTo(x + r + side * 7, y)
      g.lineTo(x + r + side * 3, y + 4)
    }
    g.stroke()
  }
  return moving
}
