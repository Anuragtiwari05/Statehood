import { noise } from './noise'

export interface Country {
  id: string
  name: string
  leader: string
  /** Middle of the country. Borders run halfway between middles. */
  x: number
  z: number
  /** Where the name sits on the map, clear of the cities. */
  label: [number, number]
}

/** All made up. The first one is the player's. */
export const COUNTRIES: Country[] = [
  { id: 'home', name: 'Your country', leader: 'You', x: 0, z: 2, label: [-9, -10] },
  { id: 'varko', name: 'Drovnia', leader: 'General Varko', x: -6, z: -43, label: [1, -53] },
  { id: 'ilsa', name: 'Maravel', leader: 'Queen Ilsa', x: 47, z: -8, label: [57, -13] },
  { id: 'tomas', name: 'Tolmere', leader: 'President Tomas', x: -53, z: 4, label: [-57, -9] },
  { id: 'zeyra', name: 'Zahrin', leader: 'Madam Zeyra', x: -10, z: 49, label: [9, 48] },
]

/** Which country a point belongs to, and how far it is from the closest border. */
export function countryAt(x: number, z: number) {
  // A small wobble keeps the ruler-straight borders from looking printed.
  const wx = x + (noise(x * 0.11 + 50, z * 0.11) - 0.5) * 3
  const wz = z + (noise(x * 0.11, z * 0.11 + 50) - 0.5) * 3
  let first = 0
  let d1 = Infinity
  let d2 = Infinity
  let second = 0
  COUNTRIES.forEach((c, i) => {
    const d = (wx - c.x) ** 2 + (wz - c.z) ** 2
    if (d < d1) {
      d2 = d1
      second = first
      d1 = d
      first = i
    } else if (d < d2) {
      d2 = d
      second = i
    }
  })
  const a = COUNTRIES[first]
  const b = COUNTRIES[second]
  const border = (d2 - d1) / (2 * Math.hypot(a.x - b.x, a.z - b.z))
  return { index: first, border }
}
