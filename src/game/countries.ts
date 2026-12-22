import { noise } from './noise'

export interface Region {
  name: string
  /** Middle of the region. Borders run halfway between middles. */
  x: number
  z: number
}

export interface Country extends Region {
  id: string
  leader: string
}

/** All made up. The first one is the player's. */
export const COUNTRIES: Country[] = [
  { id: 'home', name: 'Your country', leader: 'You', x: 0, z: 2 },
  { id: 'varko', name: 'Drovnia', leader: 'General Varko', x: -6, z: -43 },
  { id: 'ilsa', name: 'Maravel', leader: 'Queen Ilsa', x: 47, z: -8 },
  { id: 'tomas', name: 'Tolmere', leader: 'President Tomas', x: -53, z: 4 },
  { id: 'zeyra', name: 'Zahrin', leader: 'Madam Zeyra', x: -10, z: 49 },
]

/** States of the player's country. */
export const STATES: Region[] = [
  { name: 'Norhal', x: 0, z: -13 },
  { name: 'Westmark', x: -17, z: 3 },
  { name: 'Corran', x: 10, z: 0 },
  { name: 'Sella Coast', x: 7, z: 19 },
]

/** A small wobble keeps the ruler-straight borders from looking printed. */
function wobble(x: number, z: number, size: number) {
  return [
    x + (noise(x * 0.11 + 50, z * 0.11) - 0.5) * size,
    z + (noise(x * 0.11, z * 0.11 + 50) - 0.5) * size,
  ]
}

/** How far a point is inside one region. Below 0 it belongs to another. */
export function insideRegion(regions: Region[], index: number, x: number, z: number, size = 3) {
  const [wx, wz] = wobble(x, z, size)
  return inside(regions, index, wx, wz)
}

/** The same for every region at once. */
export function insideAll(regions: Region[], x: number, z: number, size = 3) {
  const [wx, wz] = wobble(x, z, size)
  return regions.map((_, i) => inside(regions, i, wx, wz))
}

function inside(regions: Region[], index: number, wx: number, wz: number) {
  const own = regions[index]
  const d = (wx - own.x) ** 2 + (wz - own.z) ** 2
  let best = Infinity
  regions.forEach((r, i) => {
    if (i === index) return
    const other = (wx - r.x) ** 2 + (wz - r.z) ** 2
    best = Math.min(best, (other - d) / (2 * Math.hypot(r.x - own.x, r.z - own.z)))
  })
  return best
}

/** Which region a point belongs to. */
export function regionAt(regions: Region[], x: number, z: number, size = 3) {
  const [wx, wz] = wobble(x, z, size)
  let index = 0
  let best = Infinity
  regions.forEach((r, i) => {
    const d = (wx - r.x) ** 2 + (wz - r.z) ** 2
    if (d < best) {
      best = d
      index = i
    }
  })
  return index
}
