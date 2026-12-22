import { LAND } from './balance'
import { clamp, fbm, lerp, noise, smoothstep } from './noise'
import { makePath, nearest, nearestWithin, pointAt, type Path } from './path'

/** The capital is the only place built in detail, with a station, trains, ships and cars. */
export const CITY = { x: 4, z: 1.5, radius: 5.6 }
export const PORT = { x: 18, z: 10 }

export interface Town {
  x: number
  z: number
  name: string
  /** Index in COUNTRIES. */
  country: number
  capital?: boolean
}

/** Other places. They are simple on the map and only joined by lines. */
export const TOWNS: Town[] = [
  { x: -18.5, z: 7, name: 'Westmere', country: 0 },
  { x: 11.5, z: -10.2, name: 'Norrick', country: 0 },
  { x: -11, z: 16.5, name: 'Sela', country: 0 },
  { x: -14, z: -44, name: 'Varkograd', country: 1, capital: true },
  { x: 12, z: -36, name: 'Stenn', country: 1 },
  { x: 46, z: -4, name: 'Port Ilsa', country: 2, capital: true },
  { x: 40, z: -24, name: 'Coralis', country: 2 },
  { x: -48, z: 2, name: 'Tomasburg', country: 3, capital: true },
  { x: -42, z: 22, name: 'Fennow', country: 3 },
  { x: -14, z: 40, name: 'Zeyrabad', country: 4, capital: true },
  { x: 6, z: 32, name: 'Orsa', country: 4 },
]

/** Rivers run from the mountains to the sea. The first passes the capital and crosses a border. */
export const RIVERS: Path[] = [
  makePath([[-6, -9], [-5, -4], [-7.5, 1], [-6, 6], [-7.5, 11], [-4, 18], [-5, 26], [-1, 36], [-4, 46], [0, 58], [-2, 76]], false, 0.4),
  makePath([[-30, -20], [-34, -10], [-33, 2], [-37, 12], [-54, 15], [-66, 12], [-86, 16]], false, 0.4),
  makePath([[30, -36], [33, -26], [32, -14], [37, -6], [36, 6], [38, 18]], false, 0.4),
  makePath([[-4, -30], [-2, -40], [-6, -50], [-2, -60], [-5, -80]], false, 0.4),
]
const LAKE = { x: -6, z: -9.4, radius: 2.3 }

const RANGES: { path: Path; width: number; height: number }[] = [
  { path: makePath([[-46, -16], [-34, -21], [-20, -18], [-7, -17], [6, -20], [20, -23], [28, -31]], false, 1), width: 6.2, height: 1 },
  { path: makePath([[-30, -56], [-20, -62], [-2, -58], [10, -50]], false, 1), width: 5.4, height: 0.8 },
  { path: makePath([[58, -30], [62, -16], [60, 0]], false, 1), width: 4, height: 0.75 },
  { path: makePath([[-34, 36], [-28, 47], [-30, 58]], false, 1), width: 4, height: 0.7 },
]

/** One line: Westmere, over the river, the capital, the port, then Norrick. */
export const RAIL = makePath(
  [
    [-16.4, 7.6],
    [-12, 9.4],
    [-7, 9.4],
    [-1.5, 8.6],
    [4, 8.6],
    [9.5, 9.4],
    [13.8, 8.6],
    [16, 4],
    [16.4, -2],
    [14.4, -6.6],
    [12.4, -8.4],
  ],
  false,
)

export const ROADS = [
  makePath([[CITY.x + 5, 3], [11.5, 3.6], [13.6, 6.2], [16.4, 7.6]], false),
  makePath([[4.75, CITY.z - 5], [6, -5.6], [8.6, -7.4], [10.6, -9]], false),
]

const GULF = makePath([[25.5, 11], [31, 20], [36, 34], [44, 52], [56, 80]], false, 1)

/** Ships sail this loop between the port and the open gulf. */
export const SHIP_LANE = makePath([[24.4, 11.6], [25.8, 16.5], [29, 21.5], [32.5, 26], [34.6, 24], [32, 18.5], [28.4, 13], [25.8, 9.8]], true)

export function riverDistance(x: number, z: number) {
  let best = Math.max(0, Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.radius + 0.8)
  for (const river of RIVERS) best = Math.min(best, nearestWithin(river, x, z, 7).distance)
  return best
}

/** Land before railways and rivers are cut into it. */
function rawGround(x: number, z: number) {
  const warp = (fbm(x * 0.035 + 9, z * 0.035 + 3, 4) - 0.5) * 0.62 + (fbm(x * 0.12 + 20, z * 0.12, 3) - 0.5) * 0.12
  const d = Math.hypot(x / 80, z / 72) + warp
  // The gulf brings the sea to the disputed port and widens to the south.
  const g = nearestWithin(GULF, x, z, 48)
  const width = 5.6 + (g.index / GULF.points.length) * 13 + (noise(x * 0.16, z * 0.16 + 9) - 0.5) * 3
  const edge = LAND.halfSize - 5 - (x ** 4 + z ** 4) ** 0.25 - noise(x * 0.09 + 3, z * 0.09 + 60) * 11
  const coast = Math.min((1 - d) * 26, g.distance - width, edge)
  if (coast < -3.2) return -1.9
  let h = lerp(-1.9, LAND.plainHeight, smoothstep(-3.2, 1.2, coast))

  const landMask = smoothstep(0.6, 4.5, coast)
  h += landMask * Math.max(0, fbm(x * 0.11, z * 0.11 + 40, 3) - 0.53) * 4.6

  if (landMask > 0) {
    for (const range of RANGES) {
      const along = nearestWithin(range.path, x, z, range.width * 2.3)
      const near = Math.exp(-((along.distance / range.width) ** 2))
      if (near < 0.01) continue
      const ridge = 1 - Math.abs(noise(x * 0.23 + 5, z * 0.23) * 2 - 1)
      const detail = fbm(x * 0.48, z * 0.48, 3)
      h += landMask * near * range.height * (2.4 + ridge * 5.6 + detail * 3.4)
    }
  }

  // Flat ground for the settlements.
  const flat = (cx: number, cz: number, r: number) => {
    if (Math.abs(x - cx) > r + 2.6 || Math.abs(z - cz) > r + 2.6) return
    const distance = Math.hypot(x - cx, z - cz)
    if (distance < r + 2.6) h = lerp(LAND.plainHeight, h, smoothstep(r, r + 2.6, distance))
  }
  flat(CITY.x, CITY.z, CITY.radius)
  for (const t of TOWNS) flat(t.x, t.z, t.capital ? 3.2 : 2.6)
  flat(15.4, 9.6, 2.4)
  return h
}

/** Track height above the sea at every point of the railway, smoothed so trains never jump. */
export const RAIL_HEIGHT: number[] = (() => {
  let h = RAIL.points.map((p) => Math.max(rawGround(p.x, p.z), LAND.plainHeight) + 0.12)
  const w = 14
  for (let pass = 0; pass < 2; pass++) {
    h = h.map((_, i) => {
      let sum = 0
      for (let k = -w; k <= w; k++) sum += h[clamp(i + k, 0, h.length - 1)]
      return sum / (2 * w + 1)
    })
  }
  return h
})()

export function railPoint(s: number) {
  const p = pointAt(RAIL, s)
  const next = RAIL_HEIGHT[Math.min(p.index + 1, RAIL_HEIGHT.length - 1)]
  return { ...p, y: lerp(RAIL_HEIGHT[p.index], next, p.t) }
}

/** Final height of the land at any point. Below 0 is under water. */
export function groundHeight(x: number, z: number) {
  let h = rawGround(x, z)
  if (h <= -1.9) return h
  if (Math.abs(x) < 20 && Math.abs(z) < 14) {
    const rail = nearest(RAIL, x, z)
    h = lerp(RAIL_HEIGHT[rail.index] - 0.1, h, smoothstep(0.55, 1.7, rail.distance))
  }
  // High ground opens into a wide valley, so rivers never run between walls.
  const valley = 1.5 + clamp(h - 1, 0, 8) * 0.55
  h = lerp(Math.min(h, -0.75), h, smoothstep(0.35, valley, riverDistance(x, z)))
  // Deep water dug out in front of the quay.
  const dock = Math.max(Math.abs(x - 22.6) - 3.2, Math.abs(z - 11) - 4.4)
  return lerp(Math.min(h, -1.3), h, smoothstep(0, 1.1, dock))
}

/** True where the railway crosses water. */
export const isBridge = (index: number) => {
  const p = RAIL.points[index]
  return riverDistance(p.x, p.z) < 1.35
}

/** Distance along the railway closest to a place. */
export const railDistanceNear = (x: number, z: number) => nearest(RAIL, x, z).index * RAIL.step

export const STATION = { x: 4, z: 8.6, s: railDistanceNear(4, 8.6) }

/** Trains are only shown on this part of the line, around the capital. */
export const VISIBLE_LINE = (() => {
  const near = RAIL.points.map((p) => Math.hypot(p.x - CITY.x, p.z - CITY.z) < 14.6)
  return { start: near.indexOf(true) * RAIL.step, end: near.lastIndexOf(true) * RAIL.step }
})()

/** Length of one full trip: the visible part, then a while out of sight. */
export const TRAIN_LOOP = VISIBLE_LINE.end - VISIBLE_LINE.start + 16
