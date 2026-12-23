import { CITY_VIEW as V } from './balance'
import type { Relief } from './cityLand'
import { COUNTRIES, insideRegion } from './countries'
import type { City } from './game'
import { hash, noise } from './noise'

/** The streets of a city are planned on straight lines (u, v) that are then bent a little. */
export interface Lines {
  angle: number
  /** From plan lines to metres. */
  at: (u: number, v: number) => [number, number]
  /** From metres to plan lines. */
  from: (x: number, z: number) => [number, number]
  /** Direction of the u lines at a place. */
  turnAt: (u: number, v: number) => number
}

/** Half the width of the ground that a railway line takes. */
export const RAIL_HALF = 15
/** Half the distance between the middles of its two tracks. */
export const TRACK_OFF = 4
/** Metres from the middle of the tracks to the ground of a station. */
export const STATION_OFF = 8.5
/** Every so many lines there is a main road. */
export const MAIN_U = 3
export const MAIN_V = 4

export function cityLines(city: Pick<City, 'seed'>): Lines {
  const seed = city.seed % 9973
  const angle = (hash(seed, 1) - 0.5) * 0.7
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const bend = (u: number, v: number, k: number) => (noise(u / 420 + seed + k, v / 420 + k * 3) - 0.5) * 46
  // The middle crossing stays exactly in the middle.
  const [b0, b1] = [bend(0, 0, 0), bend(0, 0, 7)]
  const at = (u: number, v: number): [number, number] => {
    const p = u + bend(u, v, 0) - b0
    const q = v + bend(u, v, 7) - b1
    return [p * cos - q * sin, p * sin + q * cos]
  }
  const from = (x: number, z: number): [number, number] => {
    const [p, q] = [x * cos + z * sin, z * cos - x * sin]
    let [u, v] = [p, q]
    for (let n = 0; n < 4; n++) [u, v] = [p - bend(u, v, 0) + b0, q - bend(u, v, 7) + b1]
    return [u, v]
  }
  const turnAt = (u: number, v: number) => {
    const [x0, z0] = at(u - 4, v)
    const [x1, z1] = at(u + 4, v)
    return -Math.atan2(z1 - z0, x1 - x0)
  }
  return { angle, at, from, turnAt }
}

/** Is this place in the player's own country, and not right at the border? */
export const isHome = (city: Pick<City, 'x' | 'z'>, x: number, z: number) => insideRegion(COUNTRIES, 0, city.x + x / V.metresPerUnit, city.z + z / V.metresPerUnit) > 0.03

/** A line of the plan: "v2" runs along the streets, "u-1" across them. */
export function readLine(line: string) {
  return { along: line[0] === 'v', n: Number(line.slice(1)) }
}

/** Lines where a railway may run. Main roads keep their own. */
export function railLines(radius: number) {
  const lines: string[] = []
  const most = radius * 0.95
  for (let n = -8; n <= 8; n++) {
    if (n % MAIN_V && Math.abs(n) * V.blockShort < most) lines.push(`v${n}`)
    if (n % MAIN_U && Math.abs(n) * V.blockLong < most) lines.push(`u${n}`)
  }
  return lines
}

export interface RailPath {
  line: string
  along: boolean
  n: number
  points: [number, number][]
  /** Height of the ground under each point, without sudden steps. */
  heights: number[]
  length: number
  /** True when it leaves the city on at least one side. */
  leaves: boolean
  /** Places where the line meets the river. */
  gaps: RailGap[]
}

/** A place where a railway bridge can stand, or stands already. */
export interface RailGap {
  id: string
  a: [number, number]
  b: [number, number]
  middle: [number, number]
  length: number
  built: boolean
  /** The way over the water, for the pieces of the bridge. */
  way: [number, number][]
}

const STEP = 10
/** Height of the tracks on a bridge, and the longest one in metres. */
export const RAIL_BRIDGE = 6.4
const LONGEST = 330
/** Before and after a bridge the tracks rise this many steps. */
const RISE = 7

/** Where the tracks run: from the city outwards until water, a steep hill or the border stops them. bridges: names of the gaps that have one. */
export function railPath(city: Pick<City, 'x' | 'z' | 'radius'>, lines: Lines, land: Relief, line: string, bridges: string[] = []): RailPath | null {
  const { along, n } = readLine(line)
  const off = n * (along ? V.blockShort : V.blockLong)
  const place = (s: number) => (along ? lines.at(s, off) : lines.at(off, s))
  const radius = city.radius * V.metresPerUnit
  const good = (s: number, before: number) => {
    const [x, z] = place(s)
    const h = land.height(x, z)
    const [a, b] = along ? [lines.at(s, off - 12), lines.at(s, off + 12)] : [lines.at(off - 12, s), lines.at(off + 12, s)]
    return h > 1.4 && Math.min(land.height(...a), land.height(...b)) > 0.8 && Math.abs(h - before) < STEP * 0.2 && (Math.round(s / STEP) % 6 !== 0 || isHome(city, x, z))
  }
  // Start at the dry place nearest to the middle.
  let start: number | null = null
  for (let k = 0; k * STEP < radius * 0.7 && start === null; k++) {
    for (const s of k ? [k * STEP, -k * STEP] : [0]) if (start === null && good(s, land.height(...place(s)))) start = s
  }
  if (start === null) return null
  const height = (s: number) => land.height(...place(s))
  /** Steps over the river to the next dry ground that goes on for a while, or 0. */
  const over = (s: number, side: number) => {
    let wet = false
    for (let k = 1; k * STEP <= LONGEST; k++) {
      const t = s + side * k * STEP
      const [x, z] = place(t)
      if (land.toCoast(x, z) < 12) return 0
      if (height(t) < 1.4) wet = true
      else if (wet && Array.from({ length: 8 }, (_, n) => t + side * n * STEP).every((p) => good(p + side * STEP, height(p)))) return k
    }
    return 0
  }
  const gaps: RailGap[] = []
  const onBridge = new Set<number>()
  const ends = [-1, 1].map((side) => {
    let s = start!
    for (;;) {
      while (Math.abs(s) < 1720 && good(s + side * STEP, height(s))) s += side * STEP
      const steps = Math.abs(s) < radius + 60 ? over(s, side) : 0
      if (!steps) return s
      const id = `${line}${side < 0 ? '<' : '>'}${gaps.length}`
      const built = bridges.includes(id)
      const way = Array.from({ length: steps + 1 }, (_, k) => place(s + side * k * STEP))
      gaps.push({ id, a: way[0], b: way.at(-1)!, middle: way[steps >> 1], length: steps * STEP, built, way })
      if (!built) return s
      for (let k = 0; k <= steps; k++) onBridge.add(s + side * k * STEP)
      s += side * steps * STEP
    }
  })
  const points: [number, number][] = []
  for (let s = ends[0]; s <= ends[1]; s += STEP) points.push(place(s))
  const raw = points.map(([x, z], i) => {
    const s = ends[0] + i * STEP
    for (let k = 0; onBridge.size && k <= RISE; k++) if (onBridge.has(s + k * STEP) || onBridge.has(s - k * STEP)) return RAIL_BRIDGE
    return land.height(x, z)
  })
  const heights = raw.map((_, i) => {
    let [sum, count] = [0, 0]
    for (let k = Math.max(0, i - 6); k <= Math.min(raw.length - 1, i + 6); k++) (sum += raw[k]), count++
    return sum / count
  })
  return { line, along, n, points, heights, length: ends[1] - ends[0], leaves: ends[0] < -radius - 60 || ends[1] > radius + 60, gaps }
}

// Shapes on the ground

export type Shape = [number, number][]

/** The four corners of a piece of ground. The third and fourth are on its front, +z. */
export function siteShape(x: number, z: number, turn: number, w: number, d: number): Shape {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([p, q]) => [x + p * c + q * s, z - p * s + q * c])
}

/** Do two shapes without dents cover some of the same ground? */
export function overlap(a: Shape, b: Shape) {
  for (const [one, two] of [[a, b], [b, a]]) {
    for (let i = 0; i < one.length; i++) {
      const [p, q] = [one[i], one[(i + 1) % one.length]]
      const [nx, nz] = [q[1] - p[1], p[0] - q[0]]
      const side = (s: Shape) => s.map(([x, z]) => (x - p[0]) * nx + (z - p[1]) * nz)
      const [sa, sb] = [side(one), side(two)]
      if (Math.max(...sa) <= Math.min(...sb) || Math.max(...sb) <= Math.min(...sa)) return false
    }
  }
  return true
}
