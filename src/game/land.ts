import { LAND } from './balance'
import { clamp, fbm, lerp, noise, smoothstep } from './noise'
import { makePath, nearestWithin, type Path } from './path'

export interface Town {
  x: number
  z: number
  name: string
  /** Index in COUNTRIES. */
  country: number
  population: number
  capital?: boolean
}

/** Cities of the neighbours. The player's country starts with none. */
export const NEIGHBOUR_TOWNS: Town[] = [
  { x: -14, z: -44, name: 'Qila Sang', country: 1, population: 640_000, capital: true },
  { x: 12, z: -36, name: 'Barfgarh', country: 1, population: 58_000 },
  { x: 46, z: -4, name: 'Moti Bandar', country: 2, population: 910_000, capital: true },
  { x: 40, z: -24, name: 'Mehakpur', country: 2, population: 84_000 },
  { x: -48, z: 2, name: 'Naya Shehar', country: 3, population: 320_000, capital: true },
  { x: -42, z: 22, name: 'Chashmapur', country: 3, population: 41_000 },
  { x: -14, z: 40, name: 'Zarnagar', country: 4, population: 480_000, capital: true },
  { x: 6, z: 32, name: 'Anarpur', country: 4, population: 36_000 },
]

/** Rivers run from the mountains to the sea. The first crosses a border. */
export const RIVERS: Path[] = [
  makePath([[-6, -9], [-5, -4], [-7.5, 1], [-6, 6], [-7.5, 11], [-4, 18], [-5, 26], [-1, 36], [-4, 46], [0, 58], [-2, 76]], false, 0.4),
  makePath([[-30, -20], [-34, -10], [-33, 2], [-37, 12], [-54, 15], [-66, 12], [-86, 16]], false, 0.4),
  makePath([[30, -36], [33, -26], [32, -14], [37, -6], [36, 6], [38, 17], [36, 24], [33, 29]], false, 0.4),
  makePath([[-3, -21], [-5, -30], [-2, -40], [-6, -50], [-2, -60], [-5, -80]], false, 0.4),
  // Snow water from Sangistan runs through a gap in the mountains into the lake of the first river.
  makePath([[-27, -25.5], [-20, -25.6], [-14.5, -24.4], [-11, -21.5], [-9, -18], [-8.2, -14], [-6.4, -10.8]], false, 0.4),
]
export const LAKE = { x: -6, z: -9.4, radius: 1.7 }

const RANGES: { path: Path; width: number; height: number }[] = [
  { path: makePath([[-46, -16], [-34, -21], [-20, -18], [-7, -17], [6, -20], [20, -23], [28, -31]], false, 1), width: 6.2, height: 1 },
  { path: makePath([[-30, -56], [-20, -62], [-2, -58], [10, -50]], false, 1), width: 5.4, height: 0.8 },
  { path: makePath([[58, -30], [62, -16], [60, 0]], false, 1), width: 4, height: 0.75 },
  { path: makePath([[-34, 36], [-28, 47], [-30, 58]], false, 1), width: 4, height: 0.7 },
]

const GULF = makePath([[25.5, 11], [31, 20], [36, 34], [44, 52], [56, 80]], false, 1)

/** Distance to the closest river or lake, up to about 7. */
export function riverDistance(x: number, z: number) {
  let best = Math.max(0, Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.radius)
  for (const river of RIVERS) {
    const near = nearestWithin(river, x, z, 7)
    best = Math.min(best, near.distance)
    // Measure to the line between the points, or the river would be a row of ponds.
    if (near.distance > 2) continue
    for (const i of [near.index, near.index + 1]) {
      const [a, b] = [river.points[i - 1], river.points[i]]
      if (!a || !b) continue
      const [dx, dz] = [b.x - a.x, b.z - a.z]
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))
      best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t))
    }
  }
  return best
}

/** Rough distance to the coast. Above 0 is land, below 0 is sea. */
export function coastDistance(x: number, z: number) {
  const warp = (fbm(x * 0.035 + 9, z * 0.035 + 3, 4) - 0.5) * 0.62 + (fbm(x * 0.12 + 20, z * 0.12, 3) - 0.5) * 0.12
  const d = Math.hypot(x / 80, z / 72) + warp
  // The gulf brings the sea to the player's border and widens to the south.
  const g = nearestWithin(GULF, x, z, 48)
  const width = 5.6 + (g.index / GULF.points.length) * 13 + (fbm(x * 0.14, z * 0.14 + 9, 3) - 0.5) * 6.5
  const edge = LAND.halfSize - 5 - (x ** 4 + z ** 4) ** 0.25 - noise(x * 0.09 + 3, z * 0.09 + 60) * 11
  return Math.min((1 - d) * 26, g.distance - width, edge) + 1.6
}

/** Height of the land without its rivers. Below 0 is sea. */
export function landHeight(x: number, z: number, coast = coastDistance(x, z)) {
  if (coast < -1.6) return -1.9
  let h = lerp(-1.9, LAND.plainHeight, smoothstep(-1.6, 0.835, coast))
  const inland = smoothstep(0.8, 5.5, coast)
  if (inland <= 0) return h
  h += inland * Math.max(0, fbm(x * 0.11, z * 0.11 + 40, 3) - 0.53) * 4.6
  for (const range of RANGES) {
    const along = nearestWithin(range.path, x, z, range.width * 2.3)
    const near = Math.exp(-((along.distance / range.width) ** 2))
    if (near < 0.01) continue
    const ridge = 1 - Math.abs(noise(x * 0.23 + 5, z * 0.23) * 2 - 1)
    h += inland * near * range.height * (2.4 + ridge * 5.6 + fbm(x * 0.48, z * 0.48, 3) * 3.4)
  }
  for (const t of NEIGHBOUR_TOWNS) {
    const r = Math.hypot(x - t.x, z - t.z)
    if (r < 5.2) h = lerp(LAND.plainHeight, h, smoothstep(2.6, 5.2, r))
  }
  return h
}

/** 0 for open land, up to 1 for thick forest. */
export function forest(x: number, z: number, height: number) {
  if (height < 0.5 || height > 3.4) return 0
  const patches = smoothstep(0.52, 0.63, fbm(x * 0.085 + 70, z * 0.085 + 11, 3))
  const foothills = smoothstep(1.2, 1.8, height) * smoothstep(3.4, 2.5, height) * 0.8
  return clamp(Math.max(patches, foothills))
}
