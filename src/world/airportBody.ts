import { AIRPORT } from '../game/balance'
import type { Spot3 } from './roomKit'
import { Builder } from './built'

// The parts of an airport that grow with its level, in front of its first terminal.
// x runs along the runway, z goes from the runway to the street, y is 0 on the paving.

const WHITE = '#e6e9e8'
const DARK = '#2b3740'
const STEEL = '#c3cbce'
const STONE = '#cfcabf'
const RAW = '#b3aea4'
const PRIMER = '#a2523b'
const WARM = '#ffe9c4'

/** Metres between two gates, and the middle of the parked planes. */
export const GATE = 44
export const PLANE_Q = 6
/** Where the second runway and the first one lie. */
export const RUNWAYS = [-58, -122]
/** Middles of the gates, from the left. */
export const gatesOf = (level: number) => Array.from({ length: AIRPORT.levels[level - 1].gates }, (_, k) => (level === 1 ? -22 + GATE * k : -66 + GATE * k))
/** Both ends of the hall with the gates. */
export const pierOf = (level: number): [number, number] => ([[-42, 42], [-90, 90], [-90, 266], [-90, 442]] as [number, number][])[level - 1]
/** The second terminal stands between these. */
export const SECOND: [number, number] = [300, 436]

const [BACK, FRONT] = [30, 38]
const DOOR_Z = PLANE_Q + 13.2

export function airportBody(level: number, next?: number): Builder {
  const b = new Builder()
  const [x0, x1] = pierOf(level)
  if (level === 1) lowPier(b, x0, x1)
  else highPier(b, x0, x1, level)
  for (const x of gatesOf(level)) level === 1 ? stairs(b, x) : jetBridge(b, x)
  if (level > 2) wave(b, x0, level > 3 ? 292 : x1)
  if (level > 3) terminal(b)
  if (next && next > level) works(b, level, next)
  return b
}

/** Glass walls with thin bars. side: where the glass stands. */
function glazing(b: Builder, x0: number, x1: number, z: number, y0: number, y1: number, step = 4) {
  b.box('glass', '#ffffff', [x0, y0, z - 0.04], [x1, y1, z + 0.04], 999)
  for (let x = x0; x <= x1 + 0.1; x += step) b.box('steel', DARK, [x - 0.07, y0, z - 0.1], [x + 0.07, y1, z + 0.1])
  b.box('steel', DARK, [x0, y0 - 0.1, z - 0.1], [x1, y0 + 0.1, z + 0.1], 999).box('steel', DARK, [x0, y0 + (y1 - y0) * 0.72, z - 0.07], [x1, y0 + (y1 - y0) * 0.72 + 0.09, z + 0.07], 999)
}

function endGlass(b: Builder, x: number, y0: number, y1: number, z0 = BACK, z1 = FRONT) {
  b.box('glass', '#ffffff', [x - 0.04, y0, z0], [x + 0.04, y1, z1])
  for (let z = z0; z <= z1 + 0.1; z += (z1 - z0) / Math.round((z1 - z0) / 3)) b.box('steel', DARK, [x - 0.1, y0, z - 0.07], [x + 0.1, y1, z + 0.07])
}

/** Level 1: one floor with two doors to the planes. */
function lowPier(b: Builder, x0: number, x1: number) {
  b.box('stone', STONE, [x0, -1, BACK], [x1, 0.3, FRONT + 1])
  glazing(b, x0, x1, BACK, 0.3, 4.4)
  for (const x of [x0, x1]) endGlass(b, x, 0.3, 4.4)
  b.box('steel', WHITE, [x0 - 1.4, 4.4, BACK - 2.6], [x1 + 1.4, 4.95, FRONT + 1], 999)
  b.box('steel', DARK, [x0 - 1.4, 4.4, BACK - 2.62], [x1 + 1.4, 4.62, BACK - 2.55], 999)
  for (let x = x0 + 4; x < x1; x += 8) b.box('lamp', WARM, [x - 1.6, 4.28, 33.8], [x + 1.6, 4.36, 34.1]).box('steel', '#40606e', [x - 1.8, 0.3, 34.4], [x + 1.8, 1.1, 35.6])
}

/** From level 2: doors for the bags below, and the gates behind glass above. */
function highPier(b: Builder, x0: number, x1: number, level: number) {
  b.box('stone', '#a9a8a3', [x0, -1, BACK + 0.8], [x1, 4.7, FRONT], 22)
  b.box('stone', STONE, [x0 - 0.5, 4.7, BACK - 0.6], [x1 + 0.5, 5.25, FRONT + 0.6], 22)
  for (let x = x0 + 5; x < x1 - 4; x += 11) {
    b.box('steel', '#59666c', [x - 2, 0, BACK + 0.7], [x + 2, 3.4, BACK + 0.84])
    b.box('lamp', WARM, [x - 0.4, 3.7, BACK + 0.62], [x + 0.4, 3.86, BACK + 0.8])
  }
  glazing(b, x0, x1, BACK, 5.25, 9.3)
  // Beside the first terminal the other side is glass too.
  for (const [a, e] of [[x0, -46], [46, Math.min(x1, level > 3 ? SECOND[0] - 2 : x1)]]) if (e - a > 4) glazing(b, a, e, FRONT, 5.25, 9.3)
  for (const x of [x0, x1]) endGlass(b, x, 5.25, 9.3)
  b.box('steel', WHITE, [x0 - 1.2, 9.3, BACK - 1.6], [x1 + 1.2, 9.85, FRONT + 1.4], 22)
  b.box('steel', DARK, [x0 - 1.2, 9.3, BACK - 1.63], [x1 + 1.2, 9.5, BACK - 1.55], 999)
  for (let x = x0 + 5.5; x < x1; x += 11) {
    b.box('lamp', WARM, [x - 2.4, 9.16, 33.8], [x + 2.4, 9.25, 34.1])
    // Rows of seats, seen through the glass
    b.box('steel', '#40606e', [x - 3, 5.25, 32.1], [x + 3, 6.1, 32.9]).box('steel', '#40606e', [x - 3, 5.25, 35.4], [x + 3, 6.1, 36.2])
  }
}

export function jetBridge(b: Builder, x: number) {
  const root: Spot3 = [x + 10, 6.8, 26.6]
  b.pipe('steel', '#8f9a9f', [x + 10, 0, 26.6], [x + 10, 5, 26.6], 0.5, 0.5, 9)
  b.pipe('steel', WHITE, [x + 10, 5.2, 26.6], [x + 10, 8.5, 26.6], 2.1, 2.1, 12).pipe('steel', STEEL, [x + 10, 8.5, 26.6], [x + 10, 8.9, 26.6], 2.3, 0.6, 12)
  b.box('steel', WHITE, [x + 8.7, 5.4, 27.4], [x + 11.3, 8.3, BACK + 0.2])
  const door: Spot3 = [x + 4.2, 4.5, DOOR_Z]
  b.beam('steel', STEEL, root, door, 2.7, 2.7)
  // A band of windows along the bridge
  b.beam('steel', DARK, [root[0], root[1] + 0.35, root[2]], [door[0], door[1] + 0.35, door[2]], 2.76, 0.75)
  b.box('steel', WHITE, [x + 2.2, 2.9, DOOR_Z - 1.6], [x + 5.6, 6, DOOR_Z + 1.7]).box('steel', DARK, [x + 1.95, 3, DOOR_Z - 1.3], [x + 2.25, 5.7, DOOR_Z + 1.3])
  const leg: Spot3 = [x + 6.4, 0, DOOR_Z + 2.8]
  for (const s of [-1.1, 1.1]) b.pipe('steel', '#8f9a9f', [leg[0] + s, 0.8, leg[2]], [leg[0] + s, 4, leg[2]], 0.17)
  b.box('steel', DARK, [leg[0] - 1.6, 0, leg[2] - 0.5], [leg[0] - 0.7, 1, leg[2] + 0.5]).box('steel', DARK, [leg[0] + 0.7, 0, leg[2] - 0.5], [leg[0] + 1.6, 1, leg[2] + 0.5])
}

/** Level 1: people walk to the plane and climb the steps. */
export function stairs(b: Builder, x: number) {
  const z = DOOR_Z
  b.box('steel', WHITE, [x + 2.2, 2.55, z - 1.1], [x + 4.2, 2.8, z + 1.1])
  b.beam('steel', '#9aa5aa', [x + 4.1, 2.6, z], [x + 9, 0.5, z], 1.9, 0.3)
  for (const s of [-1, 1]) b.beam('steel', '#3f7f97', [x + 4.1, 3.6, z + s], [x + 9, 1.5, z + s], 0.09, 0.14).box('steel', '#3f7f97', [x + 2.2, 3.5, z + s - 0.05], [x + 4.2, 3.64, z + s + 0.05])
  for (const p of [3.4, 7.6]) for (const s of [-0.9, 0.9]) b.pipe('steel', '#8f9a9f', [x + p, 0.2, z + s], [x + p, p < 5 ? 2.5 : 0.9, z + s], 0.1)
}

/** One long wave of steel over the gates. */
function wave(b: Builder, x0: number, x1: number, raw = false) {
  const parts = Math.round((x1 - x0) / 5.5)
  const y = (x: number) => 13 + 1.5 * Math.cos((x / GATE) * Math.PI * 2)
  const at = (i: number) => x0 + ((x1 - x0) * i) / parts
  const row = (z: number, up = 0) => Array.from({ length: parts + 1 }, (_, i): Spot3 => [at(i), y(at(i)) + up, z])
  if (!raw) {
    b.skin('steel', '#dfe5e4', [row(24.5), row(31.4)]).skin('steel', '#dfe5e4', [row(35.2), row(43)])
    b.skin('glass', '#ffffff', [row(31.4), row(35.2)])
    for (const z of [24.5, 43]) b.skin('steel', '#f4f3ee', [row(z, 0.18), row(z, -0.42)])
  }
  for (let i = 0; i <= parts; i += raw ? 2 : 1) b.beam('steel', raw ? PRIMER : STEEL, [at(i), y(at(i)) - 0.3, 24.7], [at(i), y(at(i)) - 0.3, 42.8], 0.16, 0.36)
  for (let x = x0 + 11; x < x1; x += 22) for (const [z, to] of [[31, 26.4], [37.4, 41.6]]) for (const s of [-3.4, 3.4]) b.pipe('steel', raw ? PRIMER : WHITE, [x, 9.8, z], [x + s, y(x + s) - 0.4, to], 0.2, 0.13)
}

/** The second terminal: a hall of glass under a great wave, held by steel trees. */
function terminal(b: Builder) {
  const [x0, x1] = SECOND
  const [z0, z1] = [FRONT, 76]
  b.box('stone', STONE, [x0 - 6, -1, z0], [x1 + 4, 0.25, z1 + 8.5], 20)
  shell(b, x0, x1, z0, z1, false)
  // The upper floor for departures
  b.box('stone', '#dcd7cb', [x0 + 1, 5, z0 + 1], [x1 - 1, 5.6, z0 + 20], 20)
  for (let x = x0 + 8; x < x1 - 4; x += 8) {
    b.box('steel', '#35606f', [x - 2.4, 0.25, z1 - 14], [x + 2.4, 1.4, z1 - 12.4]).box('lamp', '#9fd6e6', [x - 2.4, 2.8, z1 - 14.2], [x + 2.4, 3.5, z1 - 14.05])
    b.box('steel', '#6d4b3a', [x - 2, 5.6, z0 + 14], [x + 2, 6.4, z0 + 15])
    b.box('lamp', WARM, [x - 1.6, 10.6, z0 + 9], [x + 1.6, 10.72, z0 + 9.4]).box('lamp', WARM, [x - 1.6, 10.6, z1 - 10], [x + 1.6, 10.72, z1 - 9.6])
  }
  // Doors to the street, and the number of the terminal
  for (let x = x0 + 20; x < x1; x += 32) b.box('steel', '#1f2a31', [x - 4, 0.25, z1 - 0.1], [x + 4, 3.6, z1 + 1.4]).box('lamp', '#8fd0e4', [x - 4, 3.6, z1 + 1.3], [x + 4, 4.3, z1 + 1.5])
  const [mx, my, mz] = [(x0 + x1) / 2, 13.2, z1 + 0.4]
  const stroke = (a: number, c: number, e: number, f: number) => b.box('lamp', '#f6fbff', [mx + a, my + c, mz], [mx + e, my + f, mz + 0.35])
  stroke(-1.7, 0, 1.7, 0.7)
  stroke(-1.7, 0.7, -1, 2.4)
  stroke(-1.7, 2.4, 1.7, 3.1)
  stroke(1, 3.1, 1.7, 4.7)
  stroke(-1.7, 4.7, 1.7, 5.4)
}

function shell(b: Builder, x0: number, x1: number, z0: number, z1: number, raw: boolean) {
  const cols = Math.round((x1 - x0) / 6.8)
  const [a, e] = [z0 - 1, z1 + 8]
  const y = (x: number, z: number) => 15.5 + 5 * Math.sin(((z - a) / (e - a)) * Math.PI * 0.8 + 0.25) + 0.9 * Math.cos(((x - x0) / 34) * Math.PI * 2)
  const zs = Array.from({ length: 9 }, (_, i) => a + ((e - a) * i) / 8)
  const xs = Array.from({ length: cols + 1 }, (_, i) => x0 - 4 + ((x1 - x0 + 8) * i) / cols)
  if (!raw) {
    for (let j = 1; j < zs.length; j++) b.skin(j === 3 || j === 6 ? 'glass' : 'steel', '#e3e8e6', [xs.map((x): Spot3 => [x, y(x, zs[j - 1]), zs[j - 1]]), xs.map((x): Spot3 => [x, y(x, zs[j]), zs[j]])])
    for (const z of [a, e]) b.skin('steel', '#f4f3ee', [xs.map((x): Spot3 => [x, y(x, z) + 0.2, z]), xs.map((x): Spot3 => [x, y(x, z) - 0.7, z])])
    for (const x of [xs[0], xs.at(-1)!]) b.skin('steel', '#f4f3ee', [zs.map((z): Spot3 => [x, y(x, z) + 0.2, z]), zs.map((z): Spot3 => [x, y(x, z) - 0.7, z])])
    // Glass walls up to the roof
    const wall = (points: [number, number][]) => {
      b.skin('glass', '#ffffff', [points.map(([x, z]): Spot3 => [x, 0.25, z]), points.map(([x, z]): Spot3 => [x, y(x, z), z])])
      for (const [x, z] of points) b.box('steel', DARK, [x - 0.1, 0.25, z - 0.1], [x + 0.1, y(x, z), z + 0.1])
      const [p, q] = [points[0], points.at(-1)!]
      for (const h of [5.2, 10.2]) b.beam('steel', DARK, [p[0], h, p[1]], [q[0], h, q[1]], 0.16)
    }
    const line = (n: number, f: (t: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
    wall(line(34, (t) => [x0 + (x1 - x0) * t, z1]))
    wall(line(34, (t) => [x0 + (x1 - x0) * t, z0 + 0.4]))
    wall(line(10, (t) => [x0, z0 + (z1 - z0) * t]))
    wall(line(10, (t) => [x1, z0 + (z1 - z0) * t]))
  }
  for (let i = 0; i <= cols; i += raw ? 2 : 1) zs.slice(1).forEach((z, j) => b.beam('steel', raw ? PRIMER : STEEL, [xs[i], y(xs[i], zs[j]) - 0.35, zs[j]], [xs[i], y(xs[i], z) - 0.35, z], 0.2, 0.45))
  for (let x = x0 + 17; x < x1; x += 34) {
    for (const z of [z0 + 12, z1 - 9, z1 + 5]) {
      b.pipe('steel', raw ? PRIMER : WHITE, [x, 0, z], [x, 9.5, z], 0.55, 0.42, 10)
      for (const [p, q] of [[-7, -4], [7, -4], [-7, 3], [7, 3]]) b.pipe('steel', raw ? PRIMER : WHITE, [x, 9.3, z], [x + p, y(x + p, Math.min(e, z + q)) - 0.5, Math.min(e, z + q)], 0.28, 0.16)
    }
  }
}

/** Raw floors, red frames and earth, before the next level opens. */
function works(b: Builder, level: number, next: number) {
  const [a0, a1] = pierOf(level)
  const [n0, n1] = pierOf(next)
  for (const [x0, x1] of [[n0, a0], [a1, n1]] as [number, number][]) {
    if (x1 - x0 < 2) continue
    b.box('stone', RAW, [x0, 4.7, BACK], [x1 - (x1 - x0) * 0.25, 5.2, FRONT], 22).box('stone', RAW, [x0, -0.5, BACK], [x1, 0.3, FRONT], 22)
    for (let x = x0 + 2; x < x1; x += 8) for (const z of [BACK + 0.6, FRONT - 0.6]) b.box('stone', RAW, [x - 0.35, 0, z - 0.35], [x + 0.35, 4.7, z + 0.35]).pipe('steel', PRIMER, [x, 5.2, z], [x, 9.2, z], 0.16)
    b.box('steel', PRIMER, [x0 + 2, 9.1, BACK + 0.5], [x0 + (x1 - x0) * 0.6, 9.4, BACK + 0.8], 22).box('steel', PRIMER, [x0 + 2, 9.1, FRONT - 0.8], [x0 + (x1 - x0) * 0.6, 9.4, FRONT - 0.5], 22)
    for (let i = 0; i < (x1 - x0) / 16; i++) b.box('stone', ['#9a5a3f', '#8b8f92', '#b08d5b'][i % 3], [x0 + 5 + i * 16, 0, 6], [x0 + 9 + i * 16, 1.2 + (i % 3) * 0.6, 8.4])
    for (let x = x0; x < x1 - 1; x += 3) b.box('steel', Math.round(x / 3) % 2 ? '#e07a2c' : '#f1ede4', [x, 0, -15.6], [x + 2.8, 1.1, -15.4])
  }
  if (next === 2) return
  if (next === 3) {
    wave(b, -90, 90, true)
    for (let x = -260; x < 270; x += 6) b.box('steel', Math.round(x / 6) % 2 ? '#e07a2c' : '#f1ede4', [x, 0, -102.6], [x + 4, 1, -102.4])
  } else {
    b.box('stone', RAW, [SECOND[0] - 4, -0.5, FRONT], [SECOND[1] + 2, 0.4, 78], 999)
    shell(b, ...SECOND, FRONT, 76, true)
  }
}
