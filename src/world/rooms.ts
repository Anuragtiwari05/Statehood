import * as THREE from 'three'
import type { Style } from '../game/gov'
import { landHeight, NEIGHBOUR_TOWNS } from '../game/land'
import { COUNTRIES, regionAt } from '../game/countries'
import { hash } from '../game/noise'
import { WASH } from '../map/ink'
import { arc, board, frame, paintFlag, round, sheet, square, sweep, type Cover, type Point, RoomKit } from './roomKit'

export type RoomId = 'parliament' | 'office' | 'bank' | 'finance' | 'revenue' | 'court' | 'defence'

/** A place to stand and look around. */
export interface Spot {
  name: string
  at: [number, number, number]
  look: [number, number, number]
}
export interface Seat {
  x: number
  y: number
  z: number
  turn: number
}
export interface Lamp {
  at: [number, number, number]
  power: number
  color?: string
  shadow?: boolean
}
export interface RoomPlan {
  spots: Spot[]
  lamps: Lamp[]
  /** Light from everywhere. */
  soft: number
  sky?: string
  /** The 100 members, from the government side to the other side. */
  seats?: Seat[]
  /** The board that shows the votes. */
  votes?: { redraw: (draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void) => void }
}
/** Words and numbers of the game that hang on the walls. */
export interface RoomFacts {
  country: string
  lines: string[]
}

const GOLD: Cover = { color: '#c79a45', rough: 0.35, metal: 0.85 }
const PI = Math.PI

/** A wall with a skirting, a rail at the height of a chair, and a moulding under the ceiling. */
function wall(kit: RoomKit, way: Point[], high: number, low: Cover, upper: Cover, trim: Cover, { rail = 1.15, closed = true, smooth = false } = {}) {
  const o = { closed, smooth }
  kit.surface(low, sweep([[0, 0], [0, rail]], way, o))
  kit.surface(upper, sweep([[0, rail], [0, high]], way, o))
  kit.surface(trim, sweep([[0, 0], [-0.05, 0], [-0.05, 0.2], [-0.03, 0.24], [0, 0.26]], way, o), sweep([[0, rail - 0.08], [-0.05, rail - 0.05], [-0.08, rail], [-0.05, rail + 0.05], [0, rail + 0.08]], way, o))
  kit.surface(trim, sweep([[0, high - 0.62], [-0.06, high - 0.6], [-0.06, high - 0.5], [-0.12, high - 0.42], [-0.26, high - 0.24], [-0.36, high - 0.14], [-0.4, high - 0.1], [-0.4, high]], way, o))
}

/** Frames of wood or plaster on a wall, at even distances. */
function panels(kit: RoomKit, cover: Cover, way: Point[], step: number, w: number, h: number, y: number, closed = true, wide = 0.05) {
  for (let i = 0; i < (closed ? way.length : way.length - 1); i++) {
    const [a, b] = [way[i], way[(i + 1) % way.length]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.floor(l / step)
    const turn = Math.atan2(-(b[1] - a[1]) / l, (b[0] - a[0]) / l) + PI
    for (let k = 0; k < n; k++) {
      const f = 0.5 + (k - (n - 1) / 2) * (step / l)
      kit.surface(cover, frame(w, h, wide, 0.03).rotateY(turn + PI).translate(a[0] + (b[0] - a[0]) * f, y, a[1] + (b[1] - a[1]) * f))
    }
  }
}

/** A ceiling of deep squares, with an opening for light in the middle. */
export function coffers(kit: RoomKit, w: number, d: number, y: number, z: number, across: number, along: number, cover: Cover, back: Cover, light?: Point) {
  kit.surface(back, sheet(w, d, 0, y + 0.45, z))
  const [cw, cd] = [w / across, d / along]
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < along; j++) {
      const [x, zz] = [-w / 2 + cw * (i + 0.5), z - d / 2 + cd * (j + 0.5)]
      const inside = light && Math.abs(x) < light[0] / 2 && Math.abs(zz - z) < light[1] / 2
      const way: Point[] = square(cw - 0.5, cd - 0.5).map(([a, b]) => [a + x, b + zz])
      kit.surface(cover, sweep([[0.26, y], [0, y], [0, y + 0.12], [-0.08, y + 0.2], [-0.08, y + 0.34], [-0.2, y + 0.44]], way, { closed: true, smooth: false }))
      if (inside) kit.surface({ color: '#fff3da', glow: 1.15, rough: 1 }, sheet(cw - 0.7, cd - 0.7, x, y + 0.36, zz))
    }
  }
}

/** A pole with the flag of the country. */
function flag(kit: RoomKit, x: number, y: number, z: number, turn = 0, high = 2.7) {
  const pole = [[0, 0], [0.24, 0], [0.24, 0.04], [0.09, 0.1], [0.025, 0.16], [0.022, high], [0.05, high + 0.04], [0.045, high + 0.1], [0, high + 0.2]].map(([a, b]) => new THREE.Vector2(a, b))
  kit.surface(GOLD, new THREE.LatheGeometry(pole, 16).translate(x, y, z))
  const cloth = kit.painted(0.95, 1.75, 256, (g, w, h) => {
    paintFlag(g, w, h)
  }, 0, 3)
  cloth.mesh.position.set(x + Math.cos(turn) * 0.42, y + high - 0.95, z - Math.sin(turn) * 0.42)
  cloth.mesh.rotation.set(0, turn, -0.1)
  cloth.mesh.castShadow = true
}

function bigFlag(kit: RoomKit, w: number, h: number, x: number, y: number, z: number) {
  const f = kit.painted(w, h, 768, paintFlag, 0, 4)
  f.mesh.position.set(x, y, z)
}

/** The half sun of the country in gold, as a round sign on a wall. */
function emblem(kit: RoomKit, r: number, x: number, y: number, z: number, turn = 0, name = '') {
  const e = kit.painted(r * 2, r * 2, 384, (g, w) => {
    const c = w / 2
    const ring = (s: number, color: string) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(c, c, c * s, 0, 7)
      g.fill()
    }
    ring(1, '#b98a35')
    ring(0.94, '#16454b')
    ring(0.68, '#d9b25c')
    ring(0.65, '#1f7f86')
    g.fillStyle = '#f0b32e'
    g.beginPath()
    g.arc(c, c * 1.12, c * 0.26, PI, 0)
    g.fill()
    g.strokeStyle = '#f0b32e'
    g.lineWidth = w * 0.018
    for (let i = 0; i <= 8; i++) {
      const a = PI + (i * PI) / 8
      g.beginPath()
      g.moveTo(c + Math.cos(a) * c * 0.33, c * 1.12 + Math.sin(a) * c * 0.33)
      g.lineTo(c + Math.cos(a) * c * 0.48, c * 1.12 + Math.sin(a) * c * 0.48)
      g.stroke()
    }
    g.fillRect(c * 0.62, c * 1.16, c * 0.76, w * 0.018)
    g.fillStyle = '#f2dfae'
    g.font = `600 ${w * 0.085}px Georgia, serif`
    g.textAlign = 'center'
    const text = name.toUpperCase().slice(0, 24)
    for (let i = 0; i < text.length; i++) {
      g.save()
      g.translate(c, c)
      g.rotate((i - (text.length - 1) / 2) * 0.17)
      g.fillText(text[i], 0, -c * 0.76)
      g.restore()
    }
  })
  const m = e.mesh.material as THREE.MeshStandardMaterial
  m.alphaTest = 0.5
  e.mesh.position.set(x, y, z)
  e.mesh.rotation.y = turn
}

/** Gold words on dark wood. */
function sign(kit: RoomKit, w: number, h: number, x: number, y: number, z: number, turn: number, title: string, lines: string[] = [], glow = 0.25) {
  const s = kit.painted(w, h, 1024, (g, a, b) => {
    g.fillStyle = '#1b1510'
    g.fillRect(0, 0, a, b)
    g.strokeStyle = '#c79a45'
    g.lineWidth = b * 0.02
    g.strokeRect(b * 0.04, b * 0.04, a - b * 0.08, b - b * 0.08)
    g.fillStyle = '#e9c676'
    g.textAlign = 'center'
    const row = b / (lines.length * 0.8 + 1.7)
    g.font = `600 ${row * 0.72}px Georgia, serif`
    g.fillText(title, a / 2, row * 1.1, a * 0.9)
    g.fillStyle = '#f5ead0'
    g.font = `${row * 0.5}px Georgia, serif`
    lines.forEach((l, i) => g.fillText(l, a / 2, row * (2 + i * 0.8), a * 0.9))
  }, glow)
  s.mesh.position.set(x, y, z)
  s.mesh.rotation.y = turn
  kit.surface(GOLD, frame(w, h, 0.05, 0.05).rotateY(turn).translate(x, y, z))
  return s
}

/** Our part of the world, painted from the real land of the game. */
export function paintWorld(g: CanvasRenderingContext2D, w: number, h: number, home: string, night = false) {
  const [cols, rows] = [180, Math.round((180 * h) / w)]
  const wide = 116
  const small = document.createElement('canvas')
  small.width = cols
  small.height = rows
  const s = small.getContext('2d')!
  const image = s.createImageData(cols, rows)
  const c = new THREE.Color()
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = (i / cols - 0.5) * wide
      const z = (j / rows - 0.5) * wide * (h / w)
      const high = landHeight(x, z)
      const at = (j * cols + i) * 4
      if (high <= 0) c.set(night ? '#07242e' : '#9cc4cf')
      else c.set(WASH[regionAt(COUNTRIES, x, z)] ?? '#e2dc9f').multiplyScalar(night ? 0.34 : 1 - Math.min(0.3, high * 0.05))
      image.data.set([c.r ** (1 / 2.2) * 255, c.g ** (1 / 2.2) * 255, c.b ** (1 / 2.2) * 255, 255], at)
    }
  }
  s.putImageData(image, 0, 0)
  g.imageSmoothingEnabled = true
  g.drawImage(small, 0, 0, w, h)
  const at = (x: number, z: number): Point => [(x / wide + 0.5) * w, (z / (wide * (h / w)) + 0.5) * h]
  g.strokeStyle = night ? '#4fd1c555' : '#6b5a3a55'
  g.lineWidth = 1.5
  for (let k = 1; k < 10; k++) {
    g.beginPath()
    g.moveTo((k * w) / 10, 0)
    g.lineTo((k * w) / 10, h)
    g.moveTo(0, (k * h) / 10)
    g.lineTo(w, (k * h) / 10)
    g.stroke()
  }
  g.textAlign = 'center'
  g.font = `600 ${w * 0.018}px sans-serif`
  for (const t of NEIGHBOUR_TOWNS) {
    const [x, y] = at(t.x, t.z)
    g.fillStyle = night ? '#ff8f6b' : '#8d2f1f'
    g.beginPath()
    g.arc(x, y, w * 0.006, 0, 7)
    g.fill()
    g.fillText(t.name, x, y - w * 0.012)
  }
  g.font = `700 ${w * 0.03}px Georgia, serif`
  g.fillStyle = night ? '#8ff0e4' : '#3b2c17'
  for (const n of COUNTRIES) g.fillText((n === COUNTRIES[0] ? home : n.name).toUpperCase(), ...at(n.x, n.z + 5))
}

/** Seated people. They look a little different from seat to seat. */
function sit(kit: RoomKit, seats: Seat[], lift = 0, forward = 0.1) {
  seats.forEach((s, n) => {
    const who = 1 + Math.floor(hash(n * 7.3, 4.1) * 5)
    const turn = s.turn + (hash(n, 9.7) - 0.5) * 0.5
    kit.put(`member${who}`, s.x + Math.sin(s.turn) * forward, s.y + lift, s.z + Math.cos(s.turn) * forward, turn, { scale: 0.96 + hash(n, 2.2) * 0.08, noShadow: true })
  })
}

/** Lines of seats in a bow around the middle, 100 in all. */
function bow(rows: { r: number; y: number; seats: number }[], from: number, to: number, aisles: number[], gap: number): Seat[] {
  const out: (Seat & { a: number })[] = []
  for (const row of rows) {
    const free = gap / row.r
    // Seats stand in the parts between the aisles.
    const edges = [from, ...aisles, to]
    const parts = edges.slice(1).map((e, i) => [edges[i] + (i ? free : 0), e - (i < aisles.length ? free : 0)])
    const all = parts.reduce((s, [a, b]) => s + b - a, 0)
    let left = row.seats
    parts.forEach(([a, b], i) => {
      const n = i === parts.length - 1 ? left : Math.round((row.seats * (b - a)) / all)
      left -= n
      for (let k = 0; k < n; k++) {
        const g = a + ((b - a) * (k + 0.5)) / n
        out.push({ x: Math.cos(g) * row.r, y: row.y, z: Math.sin(g) * row.r, turn: -g - PI / 2, a: g })
      }
    })
  }
  return out.sort((p, q) => p.a - q.a)
}

/** The desk of the Speaker: steps with a wooden front and a light stone top. */
function rostrum(kit: RoomKit, z: number, levels: [number, number, number][], wood: Cover, top: Cover, from = 0.12, to = PI - 0.12) {
  for (const [r, floor, high] of levels) {
    const way = arc(r, from, to, 40, 0, z)
    kit.surface(wood, sweep([[-0.5, floor], [-0.5, floor + high - 0.06], [-0.46, floor + high - 0.06]], way), sweep([[0.02, floor], [0.02, floor + 0.16], [-0.02, floor + 0.2], [-0.02, floor + high - 0.18], [0.03, floor + high - 0.12], [0.05, floor + high - 0.06]], way))
    kit.surface(top, sweep([[0.09, floor + high - 0.06], [0.1, floor + high - 0.03], [0.09, floor + high], [-0.55, floor + high], [-0.55, floor + high - 0.06], [0.09, floor + high - 0.06]], way, { caps: true }))
    panels(kit, wood, arc(r - 0.02, from + 0.06, to - 0.06, Math.max(5, Math.round(r * 3.2)), 0, z), 0.3, 0.6, high - 0.62, floor + high / 2 - 0.02, false, 0.035)
    for (const e of [from, to]) kit.surface(wood, board(0.5, high - 0.06, 0.08, Math.cos(e) * (r - 0.25), floor + (high - 0.06) / 2, z + Math.sin(e) * (r - 0.25), -e))
  }
}

const VOTES = (g: CanvasRenderingContext2D, w: number, h: number, yes: number, no: number, title: string) => {
  g.fillStyle = '#0b1215'
  g.fillRect(0, 0, w, h)
  g.textAlign = 'center'
  g.fillStyle = '#e9c676'
  g.font = `600 ${h * 0.17}px Georgia, serif`
  g.fillText(title, w / 2, h * 0.24, w * 0.92)
  g.font = `700 ${h * 0.4}px sans-serif`
  g.fillStyle = '#4be08a'
  g.fillText(String(yes), w * 0.27, h * 0.7)
  g.fillStyle = '#ff6a55'
  g.fillText(String(no), w * 0.73, h * 0.7)
  g.font = `600 ${h * 0.13}px sans-serif`
  g.fillStyle = '#d8e4e4'
  g.fillText('YES', w * 0.27, h * 0.9)
  g.fillText('NO', w * 0.73, h * 0.9)
}
export const voteText = (yes: number, no: number, title: string) => (g: CanvasRenderingContext2D, w: number, h: number) => VOTES(g, w, h, yes, no, title)

function voteBoard(kit: RoomKit, w: number, x: number, y: number, z: number, turn = 0) {
  const h = w * 0.4
  const b = kit.painted(w, h, 768, voteText(0, 0, 'The house is sitting'), 0.9)
  b.mesh.position.set(x, y, z)
  b.mesh.rotation.y = turn
  kit.surface({ color: '#241c14', rough: 0.4 }, frame(w, h, 0.1, 0.08).rotateY(turn).translate(x, y, z))
  return b
}

/** Like the House of Representatives in Washington. */
function american(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const walnut: Cover = { map: 'walnut', color: '#d9b08a', metres: 1.6, rough: 0.45 }
  const dark: Cover = { map: 'walnut', color: '#a87a56', metres: 1.4, rough: 0.4 }
  const stone: Cover = { map: 'marble', color: '#e9e2d4', metres: 2.4, rough: 0.3, bump: 0.2 }
  const cream: Cover = { map: 'plaster', color: '#e6dcc4', metres: 3, rough: 0.9, bump: 0.25 }
  const carpet: Cover = { map: 'pattern', color: '#2b4a8c', metres: 1.6, rough: 1, bump: 0.4 }
  const [w, d, h, mid] = [31, 25, 10, 5]
  const way = square(w, d).map(([x, z]): Point => [x, z + mid])
  kit.surface(carpet, sheet(w, d, 0, 0, mid))
  wall(kit, way, h, walnut, cream, dark, { rail: 4.4 })
  panels(kit, dark, way, 1.7, 1.3, 2.9, 2.2)
  panels(kit, { ...cream, color: '#d6c8a6' }, way, 2.6, 1.9, 2.5, 7.2, true, 0.09)
  coffers(kit, w, d, h, mid, 9, 7, cream, { ...cream, color: '#c9b98f' }, [11, 9])

  // Rising floor and seats
  const rows = [14, 17, 21, 24, 24].map((seats, n) => ({ r: 6 + n * 1.45, y: 0.12 + n * 0.26, seats }))
  const [from, to] = [0.1, PI - 0.1]
  rows.forEach((row, n) => {
    const y0 = n ? rows[n - 1].y : 0
    kit.surface(carpet, sweep([[-0.62, y0], [-0.62, row.y], [n === rows.length - 1 ? 5.5 : 0.9, row.y]], arc(row.r, -0.02, PI + 0.02, 60)))
    kit.surface(dark, sweep([[-0.66, row.y - 0.09], [-0.66, row.y + 0.012], [-0.56, row.y + 0.012]], arc(row.r, -0.02, PI + 0.02, 60)))
  })
  const seats = bow(rows, from, to, [PI * 0.31, PI * 0.5, PI * 0.69], 0.55)
  for (const s of seats) kit.put('seat', s.x, s.y, s.z, s.turn, { dye: '#6b4427', noShadow: true })
  sit(kit, seats.filter((_, n) => hash(n, 5.5) > 0.12), 0, 0.1)
  // Tables for the leaders of both sides
  for (const s of [-1, 1]) {
    kit.put('desk_b', s * 2.7, 0, 3.7, PI + s * 0.35)
    kit.put('banklamp', s * 3.2, 0.8, 3.6, PI)
  }

  // The Speaker
  const z = -7.2
  for (const [r, y] of [[4.3, 0.3], [3, 0.75], [1.9, 1.35]]) {
    kit.surface(carpet, round(r, 0, y, z))
    kit.surface(dark, sweep([[0, 0], [0, y]], arc(r, 0, PI, 40, 0, z)))
  }
  rostrum(kit, z, [[4.1, 0.3, 0.95], [2.85, 0.75, 1.15], [1.7, 1.35, 1.1]], dark, stone)
  kit.put('judgechair', 0, 1.35, z + 0.55, 0, { scale: 1.1 })
  kit.put('member3', 0, 1.42, z + 0.7, 0)
  kit.put('gavel', 0.45, 2.45, z + 1.5, 0.5)
  for (const x of [-1.6, 0, 1.6]) kit.put(`member${x ? (x > 0 ? 4 : 1) : 2}`, x * 0.95, 0.8, z + 2 - Math.abs(x) * 0.35, x * 0.3)
  kit.put('lectern', 0, 0, z + 5.4, PI, { scale: 0.0138, cover: { map: 'walnut', color: '#c79468', metres: 1, rough: 0.4 } })

  // Behind the Speaker: the flag between marble pillars
  const back = mid - d / 2
  kit.surface(stone, board(8.6, 6.6, 0.3, 0, 3.3, back + 0.1))
  kit.surface(stone, sweep([[0, 6.6], [-0.1, 6.62], [-0.1, 6.8], [-0.24, 6.95], [-0.34, 7.1], [-0.34, 7.2], [0, 7.2]], [[-4.6, back + 0.2], [4.6, back + 0.2]], { caps: true }))
  for (const x of [-4, -2.6, 2.6, 4]) kit.put('column_a', x, 0, back + 0.55, 0, { scale: [0.75, 1.32, 0.75], cover: stone })
  bigFlag(kit, 3.1, 4.7, 0, 4.1, back + 0.42)
  for (const x of [-6.2, 6.2]) flag(kit, x, 0, back + 0.8, x < 0 ? 0 : PI, 3.4)
  emblem(kit, 0.7, 0, 8.3, back + 0.12, 0, facts.country)

  // The gallery around three sides
  const [gw, gd] = [w - 5.4, d - 2.7]
  const balcony: Point[] = [[gw / 2, back + 0.05], [gw / 2, back + gd], [-gw / 2, back + gd], [-gw / 2, back + 0.05]]
  kit.surface(dark, sweep([[2.7, 4.35], [0, 4.35], [0, 4.6], [-0.1, 4.66], [-0.1, 4.78], [0, 4.84], [0, 5.5], [-0.08, 5.56], [-0.08, 5.66], [0.16, 5.66], [0.16, 4.7], [2.7, 4.7]], balcony, { smooth: false }))
  panels(kit, { ...GOLD, metal: 0.6 }, balcony, 1.5, 1.1, 0.42, 5.17, false, 0.025)
  for (let x = -11; x <= 11; x += 2.2) if (Math.abs(x) > 0.1) kit.put('pew', x, 4.7, mid + d / 2 - 1.1, PI, { noShadow: true })
  for (const s of [-1, 1]) for (let k = -4; k < 15; k += 2.2) kit.put('pew', s * (w / 2 - 1.1), 4.7, k, -s * PI / 2, { noShadow: true })
  for (const [x, zz] of [[-gw / 2, 0], [-gw / 2, 7.5], [gw / 2, 0], [gw / 2, 7.5], [-6.5, back + gd], [6.5, back + gd]] as Point[]) kit.put('column_a', x + Math.sign(x) * 0.3 * (Math.abs(x) > 10 ? 1 : 0), 0, zz, 0, { scale: [0.6, 0.87, 0.6], cover: stone })
  const votes = voteBoard(kit, 3.4, 8.6, 7.1, back + 0.2)
  return {
    seats, votes, soft: 1.15,
    spots: [
      { name: 'From the seats', at: [2.4, 3.6, 13.4], look: [0, 2.2, -7] },
      { name: 'Speaker', at: [0, 3.3, -5.7], look: [0, 1.4, 8] },
      { name: 'Gallery', at: [-11.5, 7, 13], look: [2, 1, -3] },
    ],
    lamps: [{ at: [0, 9.4, 5], power: 320, shadow: true }, { at: [-9, 8, -2], power: 90 }, { at: [9, 8, -2], power: 90 }, { at: [0, 6.5, -2.5], power: 60, color: '#ffe2b8' }],
  }
}

/** Like the Lok Sabha in Delhi: a horseshoe of green seats in a round hall. */
function indian(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const teak: Cover = { map: 'teak', color: '#f0c090', metres: 1.5, rough: 0.5 }
  const deep: Cover = { map: 'teak', color: '#b9824f', metres: 1.4, rough: 0.45 }
  const stone: Cover = { map: 'sandstone', color: '#f3cba8', metres: 2.6, rough: 0.9 }
  const cream: Cover = { map: 'plaster', color: '#f3e7cb', metres: 3, rough: 0.9, bump: 0.25 }
  const carpet: Cover = { map: 'flowers', color: '#2f6b45', metres: 1.4, rough: 1, bump: 0.4 }
  const green: Cover = { map: 'leather', color: '#2f7d4c', metres: 0.9, rough: 0.5 }
  const R = 15.5
  const h = 8.2
  const circle = arc(R, 0, PI * 2, 96).slice(0, -1)
  kit.surface(carpet, round(R))
  wall(kit, circle, h, teak, cream, deep, { rail: 3.6, smooth: true })
  panels(kit, deep, arc(R, 0, PI * 2, 48).slice(0, -1), 1.9, 1.35, 2.5, 1.85)
  // Pointed windows of carved stone high on the wall, and a dome
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * PI) / 12
    const [x, z] = [Math.cos(a) * (R - 0.06), Math.sin(a) * (R - 0.06)]
    const turn = -a - PI / 2
    const arch = (r: number, up: number) => {
      const s = new THREE.Shape()
      s.moveTo(-r, -1.1)
      s.lineTo(-r, up)
      s.quadraticCurveTo(-r, up + r * 0.9, 0, up + r * 1.5)
      s.quadraticCurveTo(r, up + r * 0.9, r, up)
      s.lineTo(r, -1.1)
      s.closePath()
      return s
    }
    const outer = arch(0.95, 0.5)
    outer.holes.push(new THREE.Path(arch(0.72, 0.46).getPoints(12)))
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 5.5, z)
    kit.surface(stone, place(new THREE.ExtrudeGeometry(outer, { depth: 0.14, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 12 })))
    kit.surface({ color: '#ffe6b5', glow: 0.75, rough: 1 }, place(new THREE.ShapeGeometry(arch(0.72, 0.46), 12).translate(0, 0, 0.02)))
    const bars = Array.from({ length: 9 }, (_, k) => k)
    for (const k of bars) for (const s of [-1, 1]) kit.surface(stone, place(board(0.05, 2.1, 0.05, 0, 0, 0).rotateZ(s * 0.78).translate((k - 4) * 0.34, -0.1, 0.07).applyMatrix4(new THREE.Matrix4())))
    if (i % 2 === 0) kit.put('column_a', Math.cos(a - PI / 24) * (R - 0.75), 0, Math.sin(a - PI / 24) * (R - 0.75), turn, { scale: [1.05, 1.6, 1.05], cover: stone })
  }
  const dome: Point[] = Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14) * (PI / 2)
    return [-1.2 - (R - 1.2) * Math.sin(a), h + 4.6 * (1 - Math.cos(a)) * 0.35 + 4.2 * Math.sin(a) ** 1.5]
  })
  kit.surface(cream, sweep([[-0.35, h], [-1.2, h], [-1.2, h + 0.3]], circle), sweep(dome.map(([d, y]) => [d, y + 0.3]), circle))
  for (let i = 0; i < 24; i++) {
    const a = (i * PI) / 12
    const rib = dome.slice(0, 12).map(([d, y]) => new THREE.Vector3(Math.cos(a) * (R + d), y + 0.24, Math.sin(a) * (R + d)))
    kit.surface({ ...GOLD, metal: 0.5 }, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rib), 20, 0.06, 6))
  }
  kit.put('Chandelier_03', 0, h + 3.8, 3, 0, { scale: 2.1 })

  const rows = [15, 18, 20, 23, 24].map((seats, n) => ({ r: 5.4 + n * 1.62, y: 0.1 + n * 0.22, seats }))
  const [from, to] = [-0.42, PI + 0.42]
  const aisles = [PI * 0.16, PI * 0.39, PI * 0.61, PI * 0.84]
  rows.forEach((row, n) => {
    kit.surface(carpet, sweep([[-0.95, n ? rows[n - 1].y : 0], [-0.95, row.y], [n === rows.length - 1 ? 3.2 : 0.75, row.y]], arc(row.r, from - 0.1, to + 0.1, 72)))
    const free = 0.5 / row.r
    const edges = [from, ...aisles, to]
    edges.slice(1).forEach((e, i) => {
      const [a, b] = [edges[i] + (i ? free : 0), e - (i < aisles.length ? free : 0)]
      const way = arc(row.r, a, b, 14)
      const y = row.y
      // Green bench
      kit.surface(green, sweep([[-0.28, y + 0.2], [-0.3, y + 0.38], [-0.27, y + 0.46], [-0.18, y + 0.49], [0.12, y + 0.46], [0.2, y + 0.5], [0.27, y + 0.95], [0.31, y + 1.02], [0.37, y + 1.0], [0.38, y + 0.9]], way, { caps: true }))
      kit.surface(deep, sweep([[-0.24, y], [-0.24, y + 0.22], [0.36, y + 0.22], [0.42, y + 1.0], [0.46, y + 1.06], [0.4, y + 1.08]], way), sweep([[0.42, y], [0.42, y + 1.04]], way))
      // Desk in front of it
      kit.surface(teak, sweep([[-0.84, y], [-0.84, y + 0.74], [-0.88, y + 0.8], [-0.86, y + 0.83], [-0.5, y + 0.76], [-0.5, y + 0.72], [-0.8, y + 0.74]], way, { caps: true }))
      panels(kit, deep, arc(row.r - 0.84, a + 0.02, b - 0.02, Math.max(2, Math.round((b - a) * row.r / 1.1))), 0.5, 0.8, 0.42, y + 0.4, false, 0.03)
    })
  })
  const seats = bow(rows, from, to, aisles, 0.62)
  sit(kit, seats.filter((_, n) => hash(n, 5.5) > 0.1), 0.02, 0.06)

  // The Speaker under a carved canopy
  const z = -9.6
  kit.surface(carpet, round(4, 0, 0.35, z), round(2.4, 0, 0.95, z))
  kit.surface(deep, sweep([[0, 0], [0, 0.35]], arc(4, 0, PI, 40, 0, z)), sweep([[0, 0.3], [0, 0.95]], arc(2.4, 0, PI, 40, 0, z)))
  rostrum(kit, z, [[3.6, 0.35, 0.95], [2.1, 0.95, 1.1]], deep, teak)
  kit.put('throne', 0, 0.95, z + 0.5, 0, { scale: 1.05 })
  kit.put('member5', 0, 1.06, z + 0.85, 0)
  for (const x of [-1.5, 0, 1.5]) kit.put(`member${x ? (x > 0 ? 3 : 2) : 1}`, x, 0.4, z + 2.5 - Math.abs(x) * 0.2, x * 0.25)
  kit.surface(teak, board(5, 5.6, 0.25, 0, 3.4, z - 1.2), board(5.6, 0.3, 1.9, 0, 6, z - 0.5), board(5.2, 0.35, 1.6, 0, 6.3, z - 0.5))
  for (const x of [-2.4, 2.4]) kit.put('column_a', x, 0.35, z + 0.2, 0, { scale: [0.55, 1.1, 0.55], cover: teak })
  panels(kit, deep, [[-2.4, z - 1.05], [2.4, z - 1.05]], 1.1, 0.7, 2.2, 3.1, false, 0.05)
  emblem(kit, 0.75, 0, 5.05, z - 1.02, 0, facts.country)
  for (const x of [-3.6, 3.6]) flag(kit, x, 0.35, z - 0.4, x < 0 ? 0 : PI, 3)
  kit.put('desk_a', 0, 0, -3.3, 0)
  kit.put('book_encyclopedia_set_01', 0.3, 0.97, -3.3)
  const votes = voteBoard(kit, 3, 5.2, 5, -13.4, -0.36)
  return {
    seats, votes, soft: 1.1,
    spots: [
      { name: 'From the seats', at: [1.6, 3.6, 12.6], look: [0, 2.2, -9] },
      { name: 'Speaker', at: [0, 2.9, -8], look: [0, 1.6, 8] },
      { name: 'Under the dome', at: [-10.8, 4.6, 7.4], look: [4, 3, -6] },
    ],
    lamps: [{ at: [0, 9.6, 3], power: 330, shadow: true, color: '#fff0d6' }, { at: [-9, 5, -5], power: 70, color: '#ffe0b0' }, { at: [9, 5, -5], power: 70, color: '#ffe0b0' }, { at: [0, 5, -6.5], power: 45, color: '#ffe0b0' }],
  }
}

/** Like the House of Commons in London: two sides that look at each other. */
function british(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const oak: Cover = { map: 'cherry', color: '#b98a55', metres: 1.5, rough: 0.5 }
  const dark: Cover = { map: 'cherry', color: '#7f5730', metres: 1.3, rough: 0.45 }
  const stone: Cover = { map: 'plaster', color: '#cfc3a5', metres: 3, rough: 0.95 }
  const carpet: Cover = { map: 'pattern', color: '#4a7a55', metres: 1.2, rough: 1, bump: 0.4 }
  const green: Cover = { map: 'leather', color: '#1f6b3c', metres: 0.9, rough: 0.4 }
  const [w, d, h] = [17, 28, 10.5]
  const way = square(w, d)
  kit.surface(carpet, sheet(w, d))
  wall(kit, way, h, oak, stone, dark, { rail: 4.9 })
  panels(kit, dark, way, 0.9, 0.62, 1.5, 3.9)
  panels(kit, dark, way, 0.9, 0.62, 1.9, 1.6)
  coffers(kit, w, d, h, 0, 5, 9, dark, oak)
  // Tall windows
  for (const s of [-1, 1]) {
    for (let k = -4; k <= 4; k++) {
      const place = (g: THREE.BufferGeometry) => g.rotateY(-s * PI / 2).translate(s * (w / 2 - 0.05), 7.6, k * 3)
      const outline = new THREE.Shape()
      outline.moveTo(-0.8, -1.5)
      outline.lineTo(-0.8, 0.7)
      outline.quadraticCurveTo(-0.75, 1.5, 0, 1.9)
      outline.quadraticCurveTo(0.75, 1.5, 0.8, 0.7)
      outline.lineTo(0.8, -1.5)
      outline.closePath()
      kit.surface({ color: '#e8f0ea', glow: 0.8, rough: 1 }, place(new THREE.ShapeGeometry(outline, 12).translate(0, 0, 0.03)))
      const around = new THREE.Shape(outline.getPoints(12).map((p) => new THREE.Vector2(p.x * 1.22, p.y * 1.12)))
      around.holes.push(new THREE.Path(outline.getPoints(12)))
      kit.surface(stone, place(new THREE.ExtrudeGeometry(around, { depth: 0.16, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 })))
      for (const x of [-0.27, 0.27]) kit.surface(stone, place(board(0.07, 3, 0.08, x, 0, 0.08)))
      for (const y of [-0.5, 0.5]) kit.surface(stone, place(board(1.6, 0.06, 0.08, 0, y, 0.08)))
    }
  }
  // Benches
  const seats: Seat[] = []
  for (const s of [-1, 1]) {
    for (let n = 0; n < 5; n++) {
      const [x, y] = [2.7 + n * 1.02, n * 0.3]
      const place = (outline: Point[], from: number, to: number, o = {}) => sweep(outline.map(([a, b]): Point => [a, b + y]), s > 0 ? [[x, from], [x, to]] : [[-x, to], [-x, from]], o)
      kit.surface(carpet, place([[-0.5, -0.3], [-0.5, 0], [n === 4 ? 1.8 : 0.55, 0]], -9.5, 11.5))
      kit.surface(dark, place([[-0.53, -0.08], [-0.53, 0.012], [-0.44, 0.012]], -9.5, 11.5))
      for (const [from, to] of [[-8.6, 0.4], [1.5, 10.5]]) {
        kit.surface(green, place([[-0.3, 0.2], [-0.33, 0.38], [-0.3, 0.47], [-0.2, 0.5], [0.14, 0.46], [0.2, 0.5], [0.26, 0.98], [0.31, 1.05], [0.37, 1.04], [0.38, 0.94]], from, to, { caps: true }))
        kit.surface(dark, place([[-0.26, 0], [-0.26, 0.22], [0.36, 0.22], [0.42, 1.04], [0.47, 1.1], [0.4, 1.12]], from, to), place([[0.42, 0], [0.42, 1.08]], from, to))
        for (const e of [from - 0.04, to + 0.04]) kit.surface(dark, board(0.78, 0.66, 0.07, s * (x + 0.02), y + 0.33, e))
        for (let k = 0; k < 5; k++) seats.push({ x: s * x, y, z: from + ((to - from) * (k + 0.5)) / 5, turn: -s * PI / 2 })
      }
    }
  }
  // The government sits on one side, in order from the front.
  seats.sort((a, b) => Math.sign(a.x) - Math.sign(b.x) || (a.x < 0 ? Math.abs(a.x) - Math.abs(b.x) : Math.abs(b.x) - Math.abs(a.x)) || a.z - b.z)
  sit(kit, seats.filter((_, n) => hash(n, 5.5) > 0.1), 0.03, 0.08)
  // The Speaker, the table and the red lines
  kit.surface(dark, board(3.4, 0.4, 2.6, 0, 0.2, -11.6), board(2.2, 3.6, 0.3, 0, 2.4, -12.7), board(2.6, 0.25, 1.7, 0, 4.3, -12), board(2.2, 0.3, 1.4, 0, 4.55, -12))
  kit.put('throne', 0, 0.4, -11.9, 0, { scale: 1.1 })
  kit.put('member3', 0, 0.52, -11.5, 0)
  kit.put('rostrum', 0, 0, -9.3, PI * 0.72, { scale: [0.62, 0.66, 0.62] })
  for (const x of [-0.7, 0.7]) kit.put(x < 0 ? 'member1' : 'member4', x, 0.06, -9.9, 0)
  kit.put('table6', 0, 0, -4.6, PI / 2, { scale: [0.62, 0.84, 0.95] })
  for (const x of [-0.55, 0.55]) kit.put('book_encyclopedia_set_01', x, 0.84, -6, x < 0 ? PI / 2 : -PI / 2)
  kit.put('mantel_clock_01', 0, 0.84, -4)
  for (const s of [-1, 1]) kit.surface({ map: 'velvet', color: '#a3242a', metres: 1, rough: 1 }, sheet(0.12, 20, s * 1.75, 0.012, 1))
  for (const z of [-8, 0, 8]) kit.put('Chandelier_03', 0, h + 0.1, z, 0, { scale: 1.5 })
  // Galleries
  for (const s of [-1, 1]) {
    const line: Point[] = s > 0 ? [[w / 2 - 1.5, -d / 2], [w / 2 - 1.5, d / 2]] : [[-w / 2 + 1.5, d / 2], [-w / 2 + 1.5, -d / 2]]
    kit.surface(dark, sweep([[1.5, 4.6], [0, 4.6], [0, 4.9], [-0.1, 4.95], [-0.1, 5.05], [0, 5.1], [0, 5.75], [-0.08, 5.8], [-0.08, 5.9], [0.14, 5.9], [0.14, 4.95], [1.5, 4.95]], line))
    panels(kit, oak, line, 0.9, 0.62, 0.45, 5.42, false, 0.03)
    for (let z = -11; z <= 11; z += 2.1) kit.put('pew', s * (w / 2 - 0.6), 4.95, z, -s * PI / 2, { noShadow: true })
  }
  bigFlag(kit, 2, 3, 0, 7.3, -d / 2 + 0.2)
  emblem(kit, 0.55, 0, 3.6, -12.5, 0, facts.country)
  const votes = voteBoard(kit, 2.6, 5, 7.6, -d / 2 + 0.2)
  return {
    seats, votes, soft: 1.05,
    spots: [
      { name: 'From the door', at: [0.4, 2.7, 12.6], look: [0, 2.3, -11] },
      { name: 'Speaker', at: [0, 3, -10.9], look: [0, 1.5, 6] },
      { name: 'Your bench', at: [-5.6, 3.2, 8], look: [5, 1.4, -3] },
    ],
    lamps: [{ at: [0, 9, 0], power: 260, shadow: true, color: '#fff2dc' }, { at: [0, 7.5, -8], power: 90, color: '#ffe3b8' }, { at: [0, 7.5, 8], power: 90, color: '#ffe3b8' }],
  }
}

/** A tall window with a curtain. The garden outside is painted. */
function curtain(kit: RoomKit, x: number, y: number, z: number, turn: number, scale: number | [number, number, number], w: number, h: number) {
  const view = kit.painted(w, h, 384, (g, a, b) => {
    const sky = g.createLinearGradient(0, 0, 0, b)
    sky.addColorStop(0, '#a9d2ec')
    sky.addColorStop(0.6, '#eaf4f3')
    g.fillStyle = sky
    g.fillRect(0, 0, a, b)
    for (let i = 0; i < 90; i++) {
      const far = i / 90
      g.fillStyle = `hsl(${95 + hash(i, 3) * 22}, ${30 + far * 14}%, ${58 - far * 24}%)`
      g.beginPath()
      g.arc(hash(i, 1) * a, b * (0.62 + far * 0.12) - hash(i, 2) * b * 0.1, a * (0.05 + hash(i, 4) * 0.08), 0, 7)
      g.fill()
    }
    g.fillStyle = '#86ad5a'
    g.fillRect(0, b * 0.74, a, b)
    g.strokeStyle = '#f4efe3'
    g.lineWidth = a * 0.03
    for (let i = 0; i <= 3; i++) g.strokeRect((i * a) / 3, -5, a / 3, b + 10)
    for (let i = 1; i < 5; i++) {
      g.beginPath()
      g.moveTo(0, (i * b) / 5)
      g.lineTo(a, (i * b) / 5)
      g.stroke()
    }
  }, 0.85)
  const [s, c] = [Math.sin(turn), Math.cos(turn)]
  view.mesh.position.set(x, y + h / 2, z)
  view.mesh.rotation.y = turn
  kit.surface({ color: '#f1ece0', rough: 0.6 }, frame(w, h, 0.1, 0.1).rotateY(turn).translate(x, y + h / 2, z))
  kit.put('curtains', x + s * 0.32, y - 0.25, z + c * 0.32, turn, { scale })
}

/** Like the Oval Office. */
function office(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const cream: Cover = { map: 'plaster', color: '#f0e6cd', metres: 2.6, rough: 0.9, bump: 0.2 }
  const white: Cover = { color: '#f7f2e6', rough: 0.55 }
  const [a, b, h] = [5.4, 6.6, 5]
  const oval = arc(1, 0, PI * 2, 72).slice(0, -1).map(([x, z]): Point => [x * a, z * b])
  kit.surface({ map: 'parquet', color: '#e3b98c', metres: 2, rough: 0.35, bump: 0.3 }, round(1).scale(a, 1, b))
  wall(kit, oval, h, white, cream, white, { rail: 0.95, smooth: true })
  kit.surface(white, sweep([[-0.4, h], [-0.8, h + 0.28], [-1.5, h + 0.55], [-2.6, h + 0.72], [-5.4, h + 0.75]], oval))
  emblem(kit, 0.9, 0, h + 0.7, 0)
  kit.scene.children.at(-1)!.rotation.set(PI / 2, 0, 0)
  // Carpet with the sun of the country and a ring of leaves
  const rug = kit.painted(7.4, 9.4, 1024, (g, w, hh) => {
    g.translate(w / 2, hh / 2)
    g.scale(1, hh / w)
    const ring = (r: number, color: string) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(0, 0, (w / 2) * r, 0, 7)
      g.fill()
    }
    ring(1, '#8c6a3a')
    ring(0.985, '#efe3c6')
    ring(0.9, '#1d5a63')
    ring(0.87, '#efe3c6')
    for (let i = 0; i < 48; i++) {
      g.save()
      g.rotate((i * PI) / 24)
      g.translate((w / 2) * 0.935, 0)
      g.rotate(0.6)
      g.fillStyle = i % 2 ? '#c49a4c' : '#2c7a7f'
      g.beginPath()
      g.ellipse(0, 0, w * 0.018, w * 0.007, 0, 0, 7)
      g.fill()
      g.restore()
    }
    for (let i = 0; i < 32; i++) {
      g.save()
      g.rotate((i * PI) / 16)
      g.fillStyle = '#e4cf9d'
      g.beginPath()
      g.moveTo(w * 0.16, -w * 0.006)
      g.lineTo(w * (i % 2 ? 0.27 : 0.34), 0)
      g.lineTo(w * 0.16, w * 0.006)
      g.fill()
      g.restore()
    }
    ring(0.3, '#b98a35')
    ring(0.28, '#1f7f86')
    g.fillStyle = '#f0b32e'
    g.beginPath()
    g.arc(0, w * 0.03, w * 0.075, PI, 0)
    g.fill()
    g.fillRect(-w * 0.1, w * 0.04, w * 0.2, w * 0.008)
  })
  rug.mesh.rotation.x = -PI / 2
  rug.mesh.position.y = 0.012
  ;(rug.mesh.material as THREE.MeshStandardMaterial).alphaTest = 0.5
  rug.mesh.receiveShadow = true

  for (const x of [-2.35, 0, 2.35]) {
    const g = Math.asin(x / a)
    curtain(kit, x, 0.55, -Math.cos(g) * b + 0.12, -g * 0.8, [0.68, 1.17, 0.7], 1.35, 3)
  }
  kit.put('desk_b', 0, 0, -3.9, 0, { scale: 1.02 })
  kit.put('judgechair', 0, 0, -4.9, 0, { scale: 1.02 })
  kit.put('phone', -0.72, 0.815, -3.8, 0.4)
  kit.put('banklamp', 0.78, 0.815, -4, 0)
  kit.put('mantel_clock_01', 0.1, 0.815, -3.65, 0, { scale: 0.6 })
  kit.surface({ color: '#f4efe2', rough: 0.9 }, board(0.3, 0.012, 0.21, -0.12, 0.822, -4.05, 0.1), board(0.3, 0.02, 0.21, 0.3, 0.825, -4.1, -0.15))
  flag(kit, -1.75, 0, -4.9, 0.2)
  flag(kit, 1.75, 0, -4.9, PI - 0.2)
  for (const s of [-1, 1]) {
    kit.put('Sofa_01', s * 1.75, 0, 0.7, -s * PI / 2, { scale: 1.22 })
    kit.put('ArmChair_01', s * 1.05, 0, -2.2, -s * 0.5, { scale: 0.98 })
  }
  kit.put('CoffeeTable_01', 0, 0, 0.7, PI / 2, { scale: [1, 0.92, 0.95], cover: { map: 'cherry', color: '#c08a5c', metres: 1, rough: 0.35 } })
  kit.put('brass_vase_01', 0, 0.48, 0.7, 0, { scale: 0.55 })
  const around = (degrees: number, model: string, inward: number, put = {}, y = 0) => {
    const g = (degrees * PI) / 180
    const [x, z] = [Math.cos(g) * a, Math.sin(g) * b]
    const l = Math.hypot(x / a ** 2, z / b ** 2)
    const [nx, nz] = [x / a ** 2 / l, z / b ** 2 / l]
    kit.put(model, x - nx * inward, y, z - nz * inward, Math.atan2(-nx, -nz), put)
  }
  for (const g of [-28, 208]) around(g, 'wooden_bookshelf_worn', 0.42)
  for (const [g, y] of [[-28, 0.72], [-28, 1.12], [208, 0.72], [208, 1.12], [208, 1.52]]) around(g, 'book_encyclopedia_set_01', 0.5, { scale: 1.3 }, y)
  around(-2, 'ClassicConsole_01', 0.4)
  around(-2, 'horse_statue_01', 0.42, { scale: 0.9 }, 0.95)
  around(182, 'ClassicConsole_01', 0.4)
  around(182, 'marble_bust_01', 0.42, { scale: 0.85 }, 0.95)
  around(-2, 'fancy_picture_frame_01', 0.1, {}, 2.2)
  around(182, 'fancy_picture_frame_02', 0.12, {}, 2)
  around(24, 'vintage_grandfather_clock_01', 0.3)
  around(156, 'globe_b', 0.95)
  kit.put('Chandelier_01', 0, h + 0.7, 0.4, 0, { scale: 1.1 })
  void facts
  return {
    soft: 1.5,
    spots: [
      { name: 'From the door', at: [0.9, 1.75, 5.2], look: [-0.2, 1.35, -4] },
      { name: 'Behind the desk', at: [0, 1.75, -5.2], look: [0, 1, 3] },
      { name: 'By the sofas', at: [-3.4, 1.6, 3.4], look: [2, 1.1, -3] },
    ],
    lamps: [{ at: [0, 4.6, 0.3], power: 60, shadow: true, color: '#fff1d8' }, { at: [0, 2.6, -5.4], power: 26, color: '#dff0ff' }],
  }
}

/** A marble hall with pillars, desks for customers, and the vault. */
function bank(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const marble: Cover = { map: 'marble', color: '#f1ead9', metres: 3, rough: 0.25, bump: 0.2 }
  const wood: Cover = { map: 'cherry', color: '#a56f45', metres: 1.4, rough: 0.35 }
  const cream: Cover = { map: 'plaster', color: '#efe5cf', metres: 3, rough: 0.9, bump: 0.2 }
  const [w, d, h] = [19, 26, 8.6]
  const way = square(w, d)
  kit.surface({ map: 'marble', color: '#cfc4ae', metres: 5, rough: 0.14, bump: 0.12 }, sheet(w, d))
  wall(kit, way, h, marble, cream, { ...marble, color: '#d9cdb4' }, { rail: 5.4 })
  panels(kit, { ...marble, color: '#d6c39c' }, way, 2.6, 2, 3.6, 2.8, true, 0.08)
  coffers(kit, w, d, h, 0, 5, 7, cream, { ...cream, color: '#d9c08a' }, [4, 17])
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) kit.put('column_a', s * 5, 0, -10 + k * 4, 0, { scale: [1.15, 1.72, 1.15], cover: marble })
    // The counter with green lamps
    const line: Point[] = s > 0 ? [[6.5, -8.5], [6.5, 9]] : [[-6.5, 9], [-6.5, -8.5]]
    kit.surface(wood, sweep([[0, 0], [0, 0.14], [0.05, 0.18], [0.05, 1.0], [0, 1.06]], line), sweep([[0.7, 0], [0.7, 1.06]], line))
    kit.surface(marble, sweep([[-0.08, 1.06], [-0.1, 1.09], [-0.08, 1.12], [0.78, 1.12], [0.78, 1.06], [-0.08, 1.06]], line, { caps: true }))
    panels(kit, GOLD, line.map(([x, z]): Point => [x + s * 0.05, z]), 1.6, 1.2, 0.55, 0.6, false, 0.025)
    for (let z = -7.5; z < 9; z += 2.5) {
      kit.put('banklamp', s * 6.8, 1.12, z, -s * PI / 2)
      kit.put(`member${1 + ((Math.round(z + 8) + (s > 0 ? 2 : 0)) % 5)}`, s * 7.8, 0.24, z + 0.4, -s * PI / 2, { scale: 1.02 })
      kit.put('judgechair', s * 7.85, 0.05, z + 0.4, -s * PI / 2, { scale: 0.95 })
      kit.surface(GOLD, board(0.03, 0.75, 1.5, s * 6.95, 1.9, z + 1.2).scale(1, 0.02, 1).translate(0, 1.95, 0))
    }
  }
  kit.put('vault', 0, 0.02, -d / 2 + 2.1, 0, { scale: 1.15 })
  // Gold behind the door
  kit.surface({ color: '#1a1714', rough: 0.9 }, board(4.6, 3.4, 0.1, 0, 1.75, -d / 2 + 0.2))
  kit.surface(marble, board(2.2, 4.4, 1.6, -4.1, 2.2, -d / 2 + 0.75), board(2.2, 4.4, 1.6, 4.1, 2.2, -d / 2 + 0.75), board(10.6, 1, 1.7, 0, 4.7, -d / 2 + 0.8))
  sign(kit, 6, 1.1, 0, 5.9, -d / 2 + 0.3, 0, 'CENTRAL BANK', facts.lines.slice(0, 1))
  emblem(kit, 0.8, 0, 7.4, -d / 2 + 0.2, 0, facts.country)
  for (const z of [-3.5, 4]) {
    kit.put('Chandelier_03', 0, h + 0.3, z, 0, { scale: 1.5 })
    kit.put('sofa_02', 0, 0, z + 1.2, 0, { scale: 1.1 })
    kit.put('sofa_02', 0, 0, z, PI, { scale: 1.1 })
  }
  kit.put('carpet_a', 0, 0.01, 8.6, 0, { scale: 1.3 })
  for (const x of [-3.4, 3.4]) kit.put('marble_bust_01', x, 1.12, -8.4, 0, { scale: 1.2 })
  for (const x of [-3.4, 3.4]) kit.surface(marble, sweep([[0, 0], [0, 0.12], [-0.05, 0.16], [-0.05, 1], [0, 1.06], [0, 1.12], [-0.3, 1.12]], square(0.62, 0.62).map(([p, q]): Point => [p + x, q - 8.4]), { closed: true, smooth: false }))
  return {
    soft: 1.35,
    spots: [
      { name: 'From the door', at: [1.2, 2.1, 11.8], look: [0, 2.4, -10] },
      { name: 'At the vault', at: [2.6, 1.8, -5.6], look: [-0.6, 1.7, -12] },
      { name: 'Behind the counter', at: [8.6, 2, 8.6], look: [0, 1.6, -4] },
    ],
    lamps: [{ at: [0, 7.6, 0], power: 220, shadow: true, color: '#fff3df' }, { at: [0, 5, -8.6], power: 60, color: '#ffe3b0' }, { at: [0, 6, 9], power: 60, color: '#ffe9c8' }],
  }
}

/** Rows of desks where the tax is counted. */
function revenue(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const green: Cover = { map: 'plaster', color: '#b9c7ac', metres: 2.4, rough: 0.9, bump: 0.3 }
  const wood: Cover = { map: 'teak', color: '#9b6b42', metres: 1.3, rough: 0.5 }
  const [w, d, h] = [15, 19, 4.6]
  const way = square(w, d)
  kit.surface({ map: 'parquet', color: '#c89c70', metres: 2.2, rough: 0.45, bump: 0.4 }, sheet(w, d))
  wall(kit, way, h, wood, green, { ...wood, color: '#7b5230' }, { rail: 1.3 })
  panels(kit, { ...wood, color: '#7b5230' }, way, 1.1, 0.85, 0.75, 0.72)
  kit.surface({ map: 'plaster', color: '#efeada', metres: 3, rough: 1, bump: 0.2 }, sheet(w, d, 0, h))
  for (let z = -6; z <= 6.1; z += 3) kit.surface(wood, board(w, 0.32, 0.26, 0, h - 0.16, z + 1.5))
  let n = 0
  for (const x of [-4.4, -1.5, 1.5, 4.4]) {
    for (let z = -4.6; z <= 6.5; z += 2.7) {
      n++
      kit.put('metal_office_desk', x, 0, z, 0, { scale: 0.92 })
      kit.put('judgechair', x, 0, z - 0.85, 0, { scale: 0.86 })
      if (n % 5) kit.put(`member${1 + (n % 5)}`, x, 0.03, z - 0.78, 0, { scale: 0.98 })
      kit.put(n % 3 ? 'typewriter' : 'classic_laptop', x + 0.05, 0.73, z - 0.05, PI, { scale: n % 3 ? 1.1 : 0.62 })
      kit.put('banklamp', x - 0.66, 0.73, z + 0.12, 0, { scale: 0.95 })
      if (n % 2) kit.put('phone', x + 0.66, 0.73, z + 0.05, PI + 0.3, { scale: 0.8 })
      kit.surface({ color: '#f3eedd', rough: 1 }, board(0.24, 0.03 + (n % 4) * 0.035, 0.32, x + 0.42, 0.745 + (n % 4) * 0.018, z - 0.18, n))
    }
  }
  for (let z = -8; z <= 8; z += 1.12) {
    kit.put('cabinet', -w / 2 + 0.42, 0, z, PI / 2)
    if (Math.abs(z) > 2) kit.put('cabinet', w / 2 - 0.42, 0, z, -PI / 2)
  }
  for (const x of [-5, -2.6]) kit.put('vintage_wooden_drawer_01', x, 0, -d / 2 + 0.6, 0, { scale: 1.1 })
  kit.put('vintage_grandfather_clock_01', 6.2, 0, -d / 2 + 0.35)
  for (const x of [-3, 0, 3]) for (const z of [-4.5, 0, 4.5]) kit.put('modern_ceiling_lamp_01', x, h, z)
  sign(kit, 4.4, 1.5, 1.4, 3, -d / 2 + 0.12, 0, 'REVENUE OFFICE', facts.lines.slice(0, 2))
  flag(kit, 4.6, 0, -d / 2 + 0.6, 0)
  for (const z of [-1.1, 1.1]) curtain(kit, w / 2 - 0.12, 1.5, z, -PI / 2, [0.55, 0.85, 0.5], 1.4, 2.1)
  return {
    soft: 1.45,
    spots: [
      { name: 'From the door', at: [0.2, 2.2, 8.9], look: [0.3, 1.5, -8] },
      { name: 'Between the desks', at: [-6, 1.8, -7.4], look: [3, 0.9, 4] },
    ],
    lamps: [{ at: [0, 4, 0], power: 80, shadow: true, color: '#fff3d8' }, { at: [0, 3.4, -6], power: 26, color: '#ffe8c0' }, { at: [0, 3.4, 6.5], power: 26, color: '#ffe8c0' }],
  }
}

/** The long table where the budget is made. */
function finance(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const wood: Cover = { map: 'walnut', color: '#c08a5e', metres: 1.6, rough: 0.4 }
  const dark: Cover = { map: 'walnut', color: '#8a5c3a', metres: 1.4, rough: 0.35 }
  const [w, d, h] = [11, 16, 5]
  const way = square(w, d)
  kit.surface({ map: 'parquet', color: '#b07a50', metres: 2.2, rough: 0.3, bump: 0.3 }, sheet(w, d))
  wall(kit, way, h, wood, wood, dark, { rail: 1.1 })
  panels(kit, dark, way, 1.35, 1, 2.3, 2.7)
  panels(kit, dark, way, 1.35, 1, 0.6, 0.65)
  coffers(kit, w, d, h, 0, 4, 6, { ...dark, color: '#9a6a45' }, { map: 'plaster', color: '#eadfc4', metres: 3, rough: 1 })
  kit.put('carpet_a', 0, 0.01, 0, PI / 2, { scale: [2.6, 1, 1.7] })
  kit.put('table6', 0, 0, -0.2, PI / 2, { scale: [1.45, 0.79, 1.05] })
  let n = 0
  for (const s of [-1, 1]) {
    for (let k = -3; k <= 3; k++) {
      n++
      kit.put('judgechair', s * 1.55, 0, -0.2 + k * 1.15, -s * PI / 2, { scale: 0.98 })
      if (n % 4) kit.put(`member${1 + (n % 5)}`, s * 1.45, 0.06, -0.2 + k * 1.15, -s * PI / 2)
      kit.surface({ color: '#f4efe0', rough: 1 }, board(0.24, 0.02, 0.32, s * 0.72, 0.805, -0.2 + k * 1.15, PI / 2 + n))
      if (k % 2 === 0) kit.put('classic_laptop', s * 0.5, 0.79, 0.25 + k * 1.15, s * PI / 2, { scale: 0.55 })
    }
  }
  kit.put('judgechair', 0, 0, -5.3, 0, { scale: 1.12 })
  for (const z of [-2.4, 0, 2.2]) kit.put('banklamp', 0, 0.79, z, PI / 2)
  for (const z of [-2.8, 2.6]) kit.put('Chandelier_01', 0, h + 0.3, z, 0, { scale: 1.15 })
  for (const x of [-4.2, 4.2]) kit.put('wooden_bookshelf_worn', x, 0, -d / 2 + 0.45)
  for (const x of [-4.2, 4.2]) for (const y of [0.35, 0.72, 1.12, 1.52]) kit.put('book_encyclopedia_set_01', x + 0.1, y, -d / 2 + 0.5, 0, { scale: 1.35 })
  for (const z of [-4.2, 0, 4.2]) curtain(kit, -w / 2 + 0.12, 0.6, z, PI / 2, [0.75, 1.15, 0.6], 1.6, 3.1)
  sign(kit, 4.6, 2.2, 0, 2.7, -d / 2 + 0.14, 0, 'THE BUDGET', facts.lines.slice(0, 4))
  for (const z of [-3.4, 3.4]) kit.put('vintage_cabinet_01', w / 2 - 0.4, 0, z, -PI / 2)
  kit.put('fancy_picture_frame_01', w / 2 - 0.1, 2, 0, -PI / 2, { scale: 1.15 })
  kit.put('leather', w / 2 - 1.5, 0, 0, -PI / 2, { scale: 0.62 })
  flag(kit, -2.8, 0, -d / 2 + 0.6, 0)
  flag(kit, 2.9, 0, -d / 2 + 0.6, PI)
  return {
    soft: 1.3,
    spots: [
      { name: 'From the door', at: [1.7, 2.1, 7.4], look: [-0.2, 1.3, -7] },
      { name: 'Your chair', at: [0, 1.6, -5.5], look: [0, 0.9, 4] },
    ],
    lamps: [{ at: [0, 4.3, -0.5], power: 85, shadow: true, color: '#ffeccc' }, { at: [0, 3.6, -6], power: 26, color: '#ffe0b0' }, { at: [-4, 2.4, 0], power: 22, color: '#e2f0ff' }],
  }
}

/** Like the Supreme Court in Washington. */
function court(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const marble: Cover = { map: 'marble', color: '#efe7d6', metres: 3, rough: 0.28, bump: 0.2 }
  const wood: Cover = { map: 'cherry', color: '#9a5b34', metres: 1.4, rough: 0.35 }
  const velvet: Cover = { map: 'velvet', color: '#a01f2a', metres: 1.2, rough: 1 }
  const [w, d, h] = [21, 26, 10]
  const way = square(w, d)
  kit.surface({ map: 'velvet', color: '#8a2029', metres: 1.6, rough: 1 }, sheet(w, d))
  wall(kit, way, h, marble, marble, { ...marble, color: '#d8c9a6' }, { rail: 1.4 })
  panels(kit, { ...marble, color: '#d9c79d' }, way, 2.6, 1.9, 1.5, 8.2, true, 0.09)
  coffers(kit, w, d, h, 0, 7, 9, { map: 'plaster', color: '#e7d8b0', metres: 3, rough: 0.9 }, { color: '#8f2a30', rough: 0.9 })
  const back = -d / 2
  // Red cloth between white pillars
  for (const [from, to] of [[-8.6, -4.3], [-4.3, 0], [0, 4.3], [4.3, 8.6]]) {
    const folds = Array.from({ length: 121 }, (_, i): Point => [from + ((to - from) * i) / 120, back + 1 + Math.sin(i * 0.9) * 0.11 + Math.sin(i * 0.31) * 0.05])
    kit.surface(velvet, sweep([[0, 0], [0, 7]], folds))
  }
  for (const x of [-8.6, -4.3, 0, 4.3, 8.6]) if (x) kit.put('column_a', x, 0, back + 1.7, 0, { scale: [1.2, 1.5, 1.2], cover: marble })
  kit.surface(marble, sweep([[0, 7], [0, 7.05], [-0.7, 7.05], [-0.7, 7.35], [-0.78, 7.4], [-0.78, 7.6], [-0.95, 7.75], [0, 7.75]], [[-w / 2, back + 1], [w / 2, back + 1]].map(([x, z]): Point => [-x, z]).reverse() as Point[], { smooth: false }))
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) kit.put('column_a', s * (w / 2 - 1.2), 0, -6.5 + k * 4.4, 0, { scale: [1.15, 1.92, 1.15], cover: marble })
  // The bench of the judges
  kit.surface(wood, board(17, 0.75, 4, 0, 0.375, back + 3.6))
  const bench: Point[] = [[7.6, back + 4.2], [3.6, back + 5.3], [-3.6, back + 5.3], [-7.6, back + 4.2]].map(([x, z]): Point => [x, z])
  const front: Point[] = [...bench].reverse()
  const o = { smooth: false }
  kit.surface(wood, sweep([[-0.02, 0], [-0.02, 0.2], [0.02, 0.24], [0.02, 1.65], [-0.05, 1.7], [-0.08, 1.8]], front.map(([x, z]): Point => [x, z]), o), sweep([[0.75, 0.7], [0.75, 1.74]], front, o))
  kit.surface({ ...wood, color: '#7c4526' }, sweep([[-0.14, 1.78], [-0.16, 1.83], [-0.14, 1.88], [0.85, 1.88], [0.85, 1.78], [-0.14, 1.78]], front, { ...o, caps: true }))
  panels(kit, { ...wood, color: '#7c4526' }, front.map(([x, z]): Point => [x, z + 0.02]), 1.35, 1.05, 1.1, 0.95, false, 0.06)
  for (let i = -4; i <= 4; i++) {
    const x = i * 1.62
    const z = back + 3.6 - Math.max(0, Math.abs(x) - 3.6) * 0.27
    kit.put('judgechair', x, 0.98, z, -x * 0.03, { scale: [1.05, 1.28, 1.05] })
    if (i % 4 !== 3) kit.put(`member${1 + ((i + 4) % 5)}`, x, 1.24, z + 0.12, -x * 0.03, { scale: 1.02 })
    kit.surface({ color: '#f5efe0', rough: 1 }, board(0.3, 0.03, 0.22, x + 0.2, 1.9, z + 1.05))
  }
  kit.put('gavel', -0.35, 1.88, back + 4.8, 0.4, { scale: 1.2 })
  emblem(kit, 0.9, 0, 5.5, back + 1.35, 0, facts.country)
  flag(kit, -6.6, 0, back + 6.6, 0, 3)
  flag(kit, 6.6, 0, back + 6.6, PI, 3)
  // Tables for both sides, the place to speak, the rail and the public
  for (const s of [-1, 1]) {
    kit.put('desk_a', s * 2.9, 0, -3.4, PI, { scale: 1.1 })
    for (const x of [-0.5, 0.5]) {
      kit.put('judgechair', s * 2.9 + x, 0, -2.4, PI, { scale: 0.92 })
      kit.put(`member${x > 0 ? (s > 0 ? 4 : 1) : s > 0 ? 3 : 5}`, s * 2.9 + x, 0.04, -2.5, PI)
    }
    kit.put('book_encyclopedia_set_01', s * 2.4, 1.07, -3.5, PI)
  }
  kit.put('lectern', 0, 0, -4.4, 0, { scale: 0.0138, cover: { map: 'cherry', color: '#9a5b34', metres: 1, rough: 0.35 } })
  const bars: Point[] = [[-9, -0.4], [9, -0.4]]
  kit.surface(GOLD, sweep([[-0.03, 0.95], [-0.05, 1], [0, 1.04], [0.05, 1], [0.03, 0.95], [-0.03, 0.95]], bars), sweep([[-0.03, 0.1], [-0.03, 0.15], [0.03, 0.15], [0.03, 0.1], [-0.03, 0.1]], bars))
  for (let x = -9; x <= 9; x += 0.18) if (Math.abs(x) > 0.8) kit.surface(GOLD, new THREE.LatheGeometry([[0.022, 0.12], [0.012, 0.35], [0.03, 0.5], [0.012, 0.65], [0.022, 0.96]].map(([a, b]) => new THREE.Vector2(a, b)), 6).translate(x, 0, -0.4))
  let n = 0
  for (const x of [-5.6, -3.5, -1.4 - 0.4, 1.8, 3.5 + 0.2, 5.7]) {
    for (let z = 1.2; z < 11; z += 1.35) {
      kit.put('pew', x, 0, z, PI)
      n++
      if (n % 3) kit.put(`member${1 + (n % 5)}`, x + (n % 2 ? 0.4 : -0.45), 0.08, z - 0.06, PI)
    }
  }
  return {
    soft: 1.2,
    spots: [
      { name: 'From the benches', at: [0.2, 2.3, 7.2], look: [0, 2.6, -12] },
      { name: 'Judge', at: [0, 3, back + 3.2], look: [0, 1.4, 4] },
      { name: 'Beside the pillars', at: [-8, 2.4, 3], look: [3, 2, -11] },
    ],
    lamps: [{ at: [0, 9, -1], power: 260, shadow: true, color: '#fff2dd' }, { at: [-5, 5.5, -7], power: 60, color: '#ffe2b8' }, { at: [5, 5.5, -7], power: 60, color: '#ffe2b8' }],
  }
}

/** The war room. */
function defence(kit: RoomKit, facts: RoomFacts): RoomPlan {
  const concrete: Cover = { map: 'concrete', color: '#77827a', metres: 3, rough: 0.95 }
  const steel: Cover = { color: '#39423d', rough: 0.5, metal: 0.5 }
  const [w, d, h] = [16, 17, 4.6]
  const way = square(w, d)
  kit.surface({ map: 'concrete', color: '#59615c', metres: 4, rough: 0.45, bump: 0.3 }, sheet(w, d))
  wall(kit, way, h, { map: 'panel', color: '#8a8f7c', metres: 2, rough: 0.7 }, concrete, steel, { rail: 1.2 })
  kit.surface({ ...concrete, color: '#4a534d' }, sheet(w, d, 0, h))
  for (let x = -6; x <= 6; x += 3) kit.surface(steel, sweep([[-0.13, h - 0.36], [-0.13, h - 0.32], [-0.02, h - 0.3], [-0.02, h - 0.05], [-0.13, h], [0.13, h], [0.02, h - 0.05], [0.02, h - 0.3], [0.13, h - 0.32], [0.13, h - 0.36], [-0.13, h - 0.36]], [[x, -d / 2], [x, d / 2]]))
  // The big map on the wall and on the table
  const screen = kit.painted(8.6, 3.1, 1536, (g, a, b) => paintWorld(g, a, b, facts.country, true), 1.15)
  screen.mesh.position.set(0, 2.85, -d / 2 + 0.16)
  kit.surface(steel, frame(8.6, 3.1, 0.16, 0.14).translate(0, 2.85, -d / 2 + 0.08))
  kit.put('table6', 0, 0, 0.3, 0, { scale: [0.92, 0.92, 1.45] })
  const table = kit.painted(4.9, 2.5, 1024, (g, a, b) => paintWorld(g, a, b, facts.country), 0.12)
  table.mesh.rotation.x = -PI / 2
  table.mesh.position.set(0, 0.935, 0.3)
  for (let i = 0; i < 9; i++) kit.put('horse_statue_01', -1.9 + hash(i, 1) * 3.8, 0.935, -0.6 + hash(i, 2) * 1.8, hash(i, 3) * 6, { scale: 0.26, cover: { color: i % 2 ? '#a83a2c' : '#1f7f86', rough: 0.4 } })
  let n = 0
  for (const s of [-1, 1]) {
    for (let z = -5; z <= 5.1; z += 2.5) {
      n++
      kit.put('metal_office_desk', s * 6.4, 0, z, -s * PI / 2, { scale: 0.95 })
      kit.put('television_02', s * 6.65, 0.75, z - 0.45, -s * PI / 2, { scale: 0.95 })
      kit.put(n % 2 ? 'radio' : 'classic_laptop', s * 6.3, 0.75, z + 0.35, -s * PI / 2, { scale: n % 2 ? 1 : 0.62 })
      kit.put('judgechair', s * 5.35, 0, z, s * PI / 2, { scale: 0.9 })
      if (n % 3) kit.put(`member${[1, 3, 1, 5, 3][n % 5]}`, s * 5.4, 0.04, z, s * PI / 2)
    }
  }
  for (const x of [-1.6, 0, 1.6]) kit.put('speaker', x, 0, 2.6 - Math.abs(x) * 0.15, PI - x * 0.2, { scale: 1.04 })
  kit.put('speaker', -3.3, 0, 0.4, PI / 2, { scale: 1.04 })
  kit.put('vintage_radio_transceiver', -5.8, 0.75, -7.4, 0.3, { scale: 0.9 })
  kit.put('metal_office_desk', -5.8, 0, -7.5, 0)
  kit.put('metal_office_desk', 5.8, 0, -7.5, 0)
  kit.put('redphone', 5.6, 0.79, -7.3, 0, { scale: 1.5 })
  kit.put('banklamp', 6.4, 0.79, -7.4, 0)
  for (const x of [-5, -3.8, 3.8, 5]) kit.put('cabinet', x, 0, d / 2 - 0.45, PI)
  for (const x of [-2.6, 0, 2.6]) for (const z of [-3.4, 0.4, 4.2]) kit.put('modern_ceiling_lamp_01', x, h - 0.3, z, 0, { scale: 0.9 })
  flag(kit, -4.9, 0, -d / 2 + 0.6, 0)
  flag(kit, 4.9, 0, -d / 2 + 0.6, PI)
  sign(kit, 3.2, 1.3, -w / 2 + 0.12, 3.3, 0, PI / 2, 'DEFENCE', facts.lines.slice(0, 2), 0.6)
  emblem(kit, 0.75, w / 2 - 0.1, 3.3, 0, -PI / 2, facts.country)
  return {
    soft: 0.85,
    sky: '#0c1412',
    spots: [
      { name: 'From the door', at: [0.6, 2.2, 7.6], look: [0, 1.7, -7] },
      { name: 'At the map', at: [-1.9, 2.5, 2.9], look: [0.6, 0.7, -0.4] },
      { name: 'Radio desk', at: [3.6, 1.9, 5.6], look: [6.6, 1, -4] },
    ],
    lamps: [{ at: [0, 3.9, 0.4], power: 60, shadow: true, color: '#f2f6e4' }, { at: [0, 2.8, -6], power: 18, color: '#8ff0e4' }, { at: [-6, 3.4, 0], power: 16, color: '#cfe8d8' }, { at: [6, 3.4, 0], power: 16, color: '#cfe8d8' }],
  }
}

export function furnish(kit: RoomKit, room: RoomId, style: Style, facts: RoomFacts): RoomPlan {
  switch (room) {
    case 'parliament':
      return { american, indian, british }[style](kit, facts)
    case 'office':
      return office(kit, facts)
    case 'bank':
      return bank(kit, facts)
    case 'revenue':
      return revenue(kit, facts)
    case 'finance':
      return finance(kit, facts)
    case 'court':
      return court(kit, facts)
    case 'defence':
      return defence(kit, facts)
  }
}
