import { fbm, noise, smoothstep } from '../game/noise'
import { CITY, PORT, TOWNS } from '../game/terrain'

/** 0 for open land, 1 for thick forest. */
export function forest(x: number, z: number, height: number) {
  if (height < 0.55 || height > 4.6) return 0
  const patches = smoothstep(0.53, 0.63, fbm(x * 0.085 + 70, z * 0.085 + 11, 3))
  const foothills = smoothstep(1.1, 1.8, height) * smoothstep(4.6, 3.4, height)
  let f = Math.max(patches, foothills * 0.9)
  f *= smoothstep(CITY.radius + 0.8, CITY.radius + 2.6, Math.hypot(x - CITY.x, z - CITY.z))
  f *= smoothstep(4.2, 5.4, Math.hypot(x - PORT.x + 1.5, z - PORT.z))
  for (const t of TOWNS) f *= smoothstep(3, 4.8, Math.hypot(x - t.x, z - t.z))
  return f
}

/** Farm fields round each place: 0 is none, otherwise a number for the crop. */
export function field(x: number, z: number, height: number) {
  if (height < 0.6 || height > 0.95) return 0
  for (const t of [CITY, ...TOWNS]) {
    const inner = 'radius' in t ? t.radius + 0.9 : t.capital ? 3 : 2.1
    const d = Math.hypot(x - t.x, z - t.z)
    if (d < inner || d > inner + 4.2) continue
    const turn = t.x * 0.37
    const u = (x * Math.cos(turn) - z * Math.sin(turn)) / 1.7
    const v = (x * Math.sin(turn) + z * Math.cos(turn)) / 1.15
    const roll = noise(Math.floor(u) * 7.3 + 100, Math.floor(v) * 5.1 + 100)
    return roll > 0.45 ? roll : 0
  }
  return 0
}
