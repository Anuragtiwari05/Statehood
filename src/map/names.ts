export interface Name {
  text: string
  x: number
  z: number
  /** Height of the letters in map units, and the space between them. */
  size: number
  space: number
  turn?: number
  /** Tallest letters in pixels, so close views are not filled by one word. */
  most?: number
  /** Above 0 the word curves like a hill, below 0 like a bowl. */
  bend?: number
}

export const COUNTRY_NAMES: Name[] = [
  { text: 'Sangistan', x: 13, z: -47, size: 4, space: 0.35, bend: 0.25, turn: 0.06 },
  { text: 'Gulzameen', x: 53, z: 10, size: 3.8, space: 0.25, bend: 0.3, turn: 0.35 },
  { text: 'Sabzwadi', x: -52, z: -9, size: 4.4, space: 0.45, bend: 0.3, turn: -0.12 },
  { text: 'Zarkhez', x: -15, z: 53, size: 4.2, space: 0.5, bend: 0.2 },
]
export const STATE_NAMES: Name[] = [
  { text: 'Kohsar', x: 3, z: -11.4, size: 1.75, space: 0.5, bend: 0.2, most: 30 },
  { text: 'Sunehra', x: -17.3, z: 0.6, size: 1.6, space: 0.22, turn: -0.1, bend: 0.2, most: 30 },
  { text: 'Shadab', x: 11.2, z: -0.6, size: 1.9, space: 0.5, bend: 0.2, most: 30 },
  { text: 'Sahil', x: 7.4, z: 16.4, size: 1.9, space: 0.6, turn: 0.18, bend: 0.15, most: 30 },
]
export const WATER_NAMES: Name[] = [
  { text: 'Khaleej-e-Taj', x: 38.6, z: 41, size: 2.5, space: 0.35, turn: 1.18 },
  { text: 'Behr-e-Safed', x: -66, z: -62, size: 4.2, space: 0.7, turn: -0.6, bend: -0.15 },
  { text: 'Behr-e-Chiragh', x: 68, z: 62, size: 4, space: 0.7, turn: -0.5, bend: 0.15 },
  { text: 'Darya-e-Sitara', x: -9.2, z: 8.6, size: 0.95, space: 0.1, turn: 1.6, most: 20 },
  { text: 'Neela Darya', x: -31.4, z: -3, size: 1, space: 0.12, turn: 1.5, most: 20 },
]
export const RANGE_NAMES: Name[] = [{ text: 'Koh-e-Barf', x: 12.5, z: -21.6, size: 1.9, space: 0.35, turn: -0.17, bend: 0.1 }]


/** Is this place under one of the big names? Trees and hills keep clear of them. */
export function underName(names: Name[], x: number, z: number) {
  return names.some((n) => {
    const half = (n.text.length * (n.size * 0.66 + n.space)) / 2
    const cos = Math.cos(n.turn ?? 0)
    const sin = Math.sin(n.turn ?? 0)
    const along = (x - n.x) * cos + (z - n.z) * sin
    if (Math.abs(along) > half + n.size * 0.4) return false
    const curve = (n.bend ?? 0) * half * 0.5 * (along / half) ** 2
    return Math.abs((z - n.z) * cos - (x - n.x) * sin - curve) < n.size * 0.68
  })
}
