import type { Point, Spot3 } from './roomKit'
import { Builder } from './built'

// The parts of a station that grow with its level, on the other side of its house.
// x runs along the tracks, z goes from the middle of the line away from the house, y is 0 on the paving in front of the house.

const TOP = 0.85
const DEEP = -6
const HALF = 52
const CREAM = '#d9cfbd'
const RAW = '#b3aea4'
const GREEN = '#2f5d50'
const PRIMER = '#a2523b'
const SHEET = '#7e8a8c'
const WARM = '#ffe2ae'

/** Platforms on the other side: from and to. The first level that has them. */
interface Slab {
  from: number
  to: number
  level: number
  /** An island has trains on both sides. */
  island?: boolean
}
/** Middles of the extra tracks for each level. The line itself has the first two. */
export const extraTracks = (level: number) => [17.4, 21.8, 35.7, 40.1].slice(0, [0, 1, 2, 4][level - 1])
const slabsOf = (level: number): Slab[] =>
  [
    [{ from: 6.1, to: 12.3, level: 1 }],
    [{ from: 6.1, to: 15.2, level: 1, island: true }],
    [{ from: 6.1, to: 15.2, level: 1, island: true }, { from: 24, to: 30.4, level: 3 }],
    [{ from: 6.1, to: 15.2, level: 1, island: true }, { from: 24, to: 33.5, level: 3, island: true }, { from: 42.3, to: 49, level: 4 }],
  ][level - 1]
/** The far edge of everything. */
export const farEdge = (level: number) => slabsOf(level).at(-1)!.to

export function stationBody(level: number, next?: number): Builder {
  const b = new Builder()
  const slabs = slabsOf(level)
  // The first platform lies in front of the house.
  b.box('stone', CREAM, [-HALF, DEEP, -9.5], [HALF, 0.32, -6.05])
  b.box('stone', '#e9dfa9', [-HALF, 0.32, -6.5], [HALF, 0.35, -6.1])
  gravel(b, level)
  for (const s of slabs) platform(b, s)
  if (level < 3) canopies(b, level)
  if (level > 1) footbridge(b, slabs)
  if (level === 3) shed(b, GREEN, true)
  if (level === 4) vault(b, GREEN, true)
  if (level > 2) concourse(b, level)
  if (next && next > level) works(b, level, next)
  return b
}

function gravel(b: Builder, level: number) {
  const rows = extraTracks(level)
  if (rows.length) b.box('stone', '#857d72', [-HALF - 1, DEEP, 13], [HALF + 1, 0.02, farEdge(level) + 1])
}

function platform(b: Builder, { from, to, island }: Slab, raw = false) {
  b.box('stone', raw ? RAW : CREAM, [-HALF, DEEP, from], [HALF, TOP, to])
  if (raw) return
  b.box('stone', '#8f7f6d', [-HALF - 0.05, TOP - 0.28, from - 0.12], [HALF + 0.05, TOP + 0.02, to + (island ? 0.12 : 0.02)])
  b.box('stone', '#cdbfa9', [-HALF, TOP + 0.02, from + 0.1], [HALF, TOP + 0.04, to - 0.1])
  for (const z of island ? [from + 0.75, to - 0.75] : [from + 0.75]) b.box('stone', '#e8c65a', [-HALF, TOP + 0.04, z - 0.18], [HALF, TOP + 0.06, z + 0.18])
  // Seats and lamps
  const mid = island ? (from + to) / 2 : to - 1.1
  for (let x = -44; x <= 20; x += 8) b.box('steel', '#39505c', [x - 1.2, TOP + 0.42, mid - 0.3], [x + 1.2, TOP + 0.52, mid + 0.3]).box('steel', '#39505c', [x - 1, TOP, mid - 0.06], [x + 1, TOP + 0.42, mid + 0.06])
  if (!island) b.box('steel', '#6f7f84', [-HALF, TOP, to - 0.12], [HALF, TOP + 1.1, to - 0.04])
  for (let x = -48; x <= 50; x += 14) {
    b.pipe('steel', GREEN, [x, TOP, mid + 1.4 * (island ? 0 : -1)], [x, TOP + 4.1, mid + 1.4 * (island ? 0 : -1)], 0.08, 0.06, 6)
    b.box('lamp', WARM, [x - 0.5, TOP + 4.05, mid - (island ? 0.15 : 1.55)], [x + 0.5, TOP + 4.17, mid + (island ? 0.15 : -1.25)])
  }
}

/** Sloping roofs on slim columns. */
function canopy(b: Builder, x0: number, x1: number, back: Point, front: Point, col: string, sheet = true) {
  const deep = 0.14
  const joints = Math.max(1, Math.round((x1 - x0) / 8))
  const row = ([z, y]: Point) => Array.from({ length: joints + 1 }, (_, i): Spot3 => [x0 + ((x1 - x0) * i) / joints, y, z])
  if (sheet) {
    b.skin('steel', SHEET, [row(back), row(front)])
    b.box('steel', '#efe6d2', [x0, front[1] - 0.42, front[0] - 0.05], [x1, front[1] + 0.05, front[0] + 0.05])
  }
  for (let i = 0; i <= joints; i++) b.beam('steel', col, [x0 + ((x1 - x0) * i) / joints, back[1] - deep, back[0]], [x0 + ((x1 - x0) * i) / joints, front[1] - deep, front[0]], 0.14, 0.24)
}

function canopies(b: Builder, level: number) {
  if (level === 1) {
    // Short and simple, over the middle of the platform.
    canopy(b, -22, 22, [12.1, 5.6], [6.7, 4.6], GREEN)
    for (let x = -20; x <= 20.1; x += 8) b.pipe('steel', GREEN, [x, TOP, 10.6], [x, 5.2, 10.6], 0.16, 0.12)
    return
  }
  const mid = (6.1 + 15.2) / 2
  for (const s of [-1, 1]) canopy(b, -50, 38, [mid, 5.9], [mid + s * 4.5, 4.8], GREEN)
  for (let x = -47; x <= 37; x += 8.4) {
    b.pipe('steel', GREEN, [x, TOP, mid], [x, 5.8, mid], 0.17, 0.13)
    for (const s of [-1, 1]) b.beam('steel', GREEN, [x, 4.2, mid], [x, 5.1, mid + s * 2.2], 0.1)
  }
  b.box('lamp', WARM, [-46, 5.45, mid - 0.12], [34, 5.52, mid + 0.12])
}

const BRIDGE = 47.4
function footbridge(b: Builder, slabs: Slab[]) {
  const y = 7.2
  const [from, to] = [-9, slabs.at(-1)!.to - 2]
  const [x0, x1] = [BRIDGE - 1.7, BRIDGE + 1.7]
  b.box('stone', '#cfc5b4', [x0, y - 0.3, from], [x1, y, to])
  b.box('steel', SHEET, [x0 - 0.3, y + 2.7, from - 0.4], [x1 + 0.3, y + 2.82, to + 0.4])
  const parts = Math.round((to - from) / 2.6)
  for (const x of [x0, x1]) {
    b.box('steel', GREEN, [x - 0.12, y - 0.55, from], [x + 0.12, y - 0.1, to]).box('steel', GREEN, [x - 0.08, y + 2.5, from], [x + 0.08, y + 2.7, to]).box('steel', GREEN, [x - 0.05, y + 1.1, from], [x + 0.05, y + 1.2, to])
    for (let i = 0; i <= parts; i++) {
      const z = from + ((to - from) * i) / parts
      b.box('steel', GREEN, [x - 0.07, y, z - 0.07], [x + 0.07, y + 2.6, z + 0.07])
      if (i) b.beam('steel', GREEN, [x, y, z], [x, y + 1.15, z - (to - from) / parts], 0.06)
    }
  }
  b.box('lamp', WARM, [BRIDGE - 0.1, y + 2.6, from + 1], [BRIDGE + 0.1, y + 2.68, to - 1])
  // Stairs down to each platform, and legs under the bridge
  for (const { from: a, to: c } of [{ from: -9.5, to: -6.5 }, ...slabs]) {
    const z = (a + c) / 2
    const foot = a < 0 ? 0.32 : TOP
    b.beam('stone', '#c9bfae', [x0, y - 0.2, z], [x0 - 11, foot, z], 2, 0.34)
    for (const s of [-1, 1]) b.beam('steel', GREEN, [x0, y + 1, z + s], [x0 - 11, foot + 1, z + s], 0.07, 0.1).beam('steel', GREEN, [x0, y + 0.5, z + s], [x0 - 11, foot + 0.5, z + s], 0.05)
    for (const x of [x0, x1]) b.box('steel', GREEN, [x - 0.14, foot, z - 0.14], [x + 0.14, y - 0.4, z + 0.14])
    b.box('steel', GREEN, [x0 - 5.6, foot, z - 0.6], [x0 - 5.3, y / 2 + 0.2, z + 0.6])
  }
}

const ROOF: Point = [-52, 22]
/** One roof over all tracks, on steel frames, with glass along the top. */
function shed(b: Builder, col: string, done: boolean) {
  const [x0, x1] = ROOF
  const [a, e, mid, left, right, top] = [-8.4, 31.2, 11, 12.5, 9.5, 17.8]
  const slope = (z: number) => (z < mid ? left + ((z - a) / (mid - a)) * (top - left) : right + ((e - z) / (e - mid)) * (top - right))
  const row = (z: number) => Array.from({ length: 11 }, (_, i): Spot3 => [x0 + ((x1 - x0) * i) / 10, slope(z) + 0.16, z])
  if (done) {
    b.skin('steel', SHEET, [row(a - 0.4), row(2)]).skin('steel', SHEET, [row(20), row(e + 0.4)])
    b.skin('glass', '#ffffff', [row(2), row(mid), row(20)])
    for (const x of [x0, x1]) b.skin('glass', '#ffffff', [[[x, 9, a], [x, 9, mid], [x, 9, e]], [[x, left, a], [x, top, mid], [x, right, e]]]).box('steel', col, [x - 0.15, 8.8, a], [x + 0.15, 9.2, e])
    for (let x = x0 + 8; x < x1; x += 12) b.box('lamp', WARM, [x - 1.4, 9.9, mid + 1.4], [x + 1.4, 10, mid + 1.8]).box('lamp', WARM, [x - 1.4, 9.9, 25.6], [x + 1.4, 10, 26])
  }
  const step = done ? 9.25 : 18.5
  for (let x = x0; x <= x1 + 0.1; x += step) {
    b.beam('steel', col, [x, left, a], [x, top, mid], 0.26, 0.42).beam('steel', col, [x, top, mid], [x, right, e], 0.26, 0.42)
    const stops = [a, -2, 4.5, mid, 17.5, 24.5, e]
    const low = (z: number) => Math.min(slope(z) - 0.3, 10.8 + 1.4 * (1 - Math.abs(z - mid) / (e - mid)))
    stops.slice(1).forEach((z, i) => {
      const p = stops[i]
      b.beam('steel', col, [x, low(p), p], [x, low(z), z], 0.14)
      if (done) b.beam('steel', col, i % 2 ? [x, low(p), p] : [x, slope(p), p], i % 2 ? [x, slope(z), z] : [x, low(z), z], 0.09)
    })
    for (const z of [a + 0.3, 10.65, e - 1]) b.pipe('steel', col, [x, z < 0 ? 0 : TOP, z], [x, z < 0 ? left : low(z), z], 0.24, 0.18)
  }
  for (const z of [-3, 2, 6.5, mid, 15.5, 20, 26]) b.box('steel', col, [x0, slope(z) + 0.02, z - 0.07], [x1, slope(z) + 0.14, z + 0.07])
}

/** A great bow of glass over all platforms. */
function vault(b: Builder, col: string, done: boolean) {
  const [x0, x1] = ROOF
  const e = 50.4
  const mid = 21
  const [r, base, rise] = [e - mid, 7.5, 19.5]
  const start = Math.acos((mid + 8.4) / r - 0.0001)
  const bow = Array.from({ length: 25 }, (_, i): Point => {
    const t = start + ((Math.PI - start) * i) / 24
    return [mid - Math.cos(t) * r, base + Math.sin(t) * rise]
  })
  const row = ([z, y]: Point) => Array.from({ length: 11 }, (_, i): Spot3 => [x0 + ((x1 - x0) * i) / 10, y + 0.3, z])
  if (done) {
    b.skin('glass', '#ffffff', bow.map(row))
    for (const x of [x0, x1]) {
      const over = bow.filter(([, y]) => y > 9)
      b.skin('glass', '#ffffff', [over.map(([z]): Spot3 => [x, 9, z]), over.map(([z, y]): Spot3 => [x, y, z])])
      b.box('steel', col, [x - 0.18, 8.7, over[0][0]], [x + 0.18, 9.2, over.at(-1)![0]])
      over.forEach(([z, y], i) => i % 2 || b.box('steel', col, [x - 0.08, 9, z - 0.09], [x + 0.08, y, z + 0.09]))
    }
    for (let x = x0 + 8; x < x1; x += 12) for (const z of [3, 19.5, 37.9]) b.box('lamp', WARM, [x - 1.4, 10.2, z - 0.2], [x + 1.4, 10.3, z + 0.2])
    for (let i = 2; i < 24; i += 2) b.box('steel', '#dfe6e4', [x0, bow[i][1] + 0.1, bow[i][0] - 0.07], [x1, bow[i][1] + 0.26, bow[i][0] + 0.07])
    b.box('steel', '#e9e2cf', [x0, bow[12][1] + 0.3, mid - 1.6], [x1, bow[12][1] + 1.3, mid + 1.6])
  }
  const step = done ? 7.4 : 18.5
  for (let x = x0; x <= x1 + 0.1; x += step) {
    bow.slice(1).forEach(([z, y], i) => {
      const o = bow[i]
      if (!done && Math.abs(i - 11) < 6) return
      b.beam('steel', col, [x, o[1], o[0]], [x, y, z], 0.34, 0.55)
      if (!done) return
      const inner = ([p, q]: Point): Spot3 => [x, q - 1.3, p + (mid - p) * 0.04]
      b.beam('steel', col, inner(o), inner([z, y]), 0.14)
      if (i % 2) b.beam('steel', col, [x, o[1], o[0]], inner([z, y]), 0.09)
    })
    for (const z of [bow[0][0], e]) b.box('stone', CREAM, [x - 0.55, 0, z - 0.7], [x + 0.55, 1.6, z + 0.7]).box('steel', col, [x - 0.2, 1.6, z - 0.35], [x + 0.2, base + 0.2, z + 0.35])
  }
}

/** A hall of glass over the tracks: the upper floors with the waiting hall, the food court and the lounge. */
function concourse(b: Builder, level: number) {
  const [x0, x1] = [24.5, 43.5]
  const [z0, z1] = [-12, farEdge(level) - 0.6]
  const floors = level === 3 ? [7] : [7, 12]
  const high = 4.6
  for (const y of floors) {
    b.box('stone', '#d5ccbb', [x0 - 0.6, y - 0.7, z0], [x1 + 0.6, y, z1 + 0.6])
    b.box('steel', '#eee7d6', [x0 - 0.7, y - 0.55, z1 + 0.55], [x1 + 0.7, y - 0.1, z1 + 0.75])
    for (const [ax, az, bx, bz] of [[x0, z0, x0, z1], [x1, z0, x1, z1], [x0, z1, x1, z1]]) {
      const long = Math.hypot(bx - ax, bz - az)
      const parts = Math.round(long / 3.2)
      b.skin('glass', '#ffffff', [[[ax, y, az], [bx, y, bz]], [[ax, y + high, az], [bx, y + high, bz]]])
      for (let i = 0; i <= parts; i++) {
        const [x, z] = [ax + ((bx - ax) * i) / parts, az + ((bz - az) * i) / parts]
        b.box('steel', GREEN, [x - 0.09, y, z - 0.09], [x + 0.09, y + high, z + 0.09])
      }
      b.beam('steel', GREEN, [ax, y + 1.1, az], [bx, y + 1.1, bz], 0.09).beam('steel', GREEN, [ax, y + 3.2, az], [bx, y + 3.2, bz], 0.09)
    }
    for (let z = z0 + 5; z < z1; z += 6) b.box('lamp', WARM, [x0 + 3, y + high - 0.14, z - 0.2], [x1 - 3, y + high - 0.05, z + 0.2])
    // Tables and seats behind the glass
    for (let z = z0 + 6; z < z1 - 2; z += 5) for (const x of [x0 + 3, x0 + 7.5, x1 - 7.5, x1 - 3]) b.box('steel', (z + x) % 2 > 1 ? '#7a4a34' : '#3d6470', [x - 1, y, z - 0.6], [x + 1, y + 0.7, z + 0.6])
  }
  const roof = floors.at(-1)! + high
  b.box('steel', '#e6dfcd', [x0 - 1.8, roof, z0], [x1 + 1.8, roof + 0.55, z1 + 1.9])
  b.box('glass', '#ffffff', [x0 + 5, roof + 0.55, z0 + 6], [x1 - 5, roof + 1.7, z1 - 5]).box('steel', GREEN, [x0 + 4.8, roof + 0.5, z0 + 5.8], [x1 - 4.8, roof + 0.8, z1 - 4.8])
  for (const z of [-7.4, 10.6, 27.2, ...(level > 3 ? [30.4, 45.6] : [])]) for (const x of [x0 + 1, (x0 + x1) / 2, x1 - 1]) b.pipe('stone', '#cbbfa9', [x, 0, z], [x, floors[0] - 0.6, z], 0.5, 0.5, 10)
  // Escalators in glass, down to the platforms
  for (const z of [10.6, level > 3 ? 28.7 : 27.2, ...(level > 3 ? [45.6] : [])]) {
    b.beam('steel', '#5c6a6e', [x0, floors[0] - 0.4, z], [x0 - 12, TOP, z], 2.6, 0.5)
    b.beam('glass', '#ffffff', [x0, floors[0] + 1.1, z], [x0 - 12, TOP + 1.4, z], 2.6, 2.3)
  }
}

/** Raw floors, red frames, scaffolding and piles of material, before the next level opens. */
function works(b: Builder, level: number, next: number) {
  const now = slabsOf(level)
  const edge = farEdge(next)
  if (extraTracks(next).length > extraTracks(level).length) b.box('stone', '#8a7a63', [-HALF - 1, DEEP, 13], [HALF + 1, 0.04, edge + 1])
  for (const s of slabsOf(next)) {
    const old = now.find((o) => o.from === s.from)
    const from = old ? old.to : s.from
    if (s.to - from > 0.5) platform(b, { ...s, from }, true)
  }
  if (next === 2) for (let x = -47; x <= 37; x += 8.4) b.pipe('steel', PRIMER, [x, TOP, 14.4], [x, 5.4, 14.4], 0.15)
  if (next === 3) shed(b, PRIMER, false)
  if (next === 4) vault(b, PRIMER, false)
  // Scaffolding
  const scaffold = (x0: number, x1: number, z: number, high: number) => {
    for (let x = x0; x <= x1 + 0.1; x += 2.5) for (const s of [0, 1.3]) b.pipe('steel', '#c3a24a', [x, 0, z + s], [x, high + 1, z + s], 0.05, 0.05, 5)
    for (let y = 2; y <= high; y += 2) {
      b.box('stone', '#a98a5c', [x0, y, z], [x1, y + 0.07, z + 1.3])
      for (const s of [0, 1.3]) b.box('steel', '#c3a24a', [x0, y + 0.95, z + s - 0.03], [x1, y + 1.01, z + s + 0.03])
    }
    for (let x = x0; x < x1 - 2; x += 5) b.beam('steel', '#c3a24a', [x, 0, z], [x + 5, high, z], 0.05)
  }
  if (next === 2) scaffold(-20, 10, 16, 4)
  else {
    scaffold(-46, -16, edge + 0.4, next === 3 ? 8 : 6)
    scaffold(-6, 18, edge + 0.4, next === 3 ? 6 : 10)
    for (const [x, z] of [[26, edge - 6], [34, edge - 6], [42, edge - 6], [26, edge - 1], [34, edge - 1], [42, edge - 1]]) b.box('stone', RAW, [x - 0.5, TOP, z - 0.5], [x + 0.5, 7, z + 0.5])
  }
  // Piles of material, and a fence in orange and white
  for (let i = 0; i < 7; i++) {
    const x = -48 + i * 14.5
    const z = edge - 2.4
    b.box('stone', ['#9a5a3f', '#8b8f92', '#b08d5b'][i % 3], [x - 1.6, TOP, z - 0.9], [x + 1.6, TOP + 0.7 + (i % 3) * 0.4, z + 0.9], 99)
  }
  for (let x = -HALF; x < HALF - 1; x += 3) b.box('steel', Math.round(x / 3) % 2 ? '#e07a2c' : '#f1ede4', [x, 0, edge + 2], [x + 2.8, 1.1, edge + 2.12])
}
