import { LAND } from './balance'

export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export function smoothstep(a: number, b: number, v: number) {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Repeatable random number from two whole numbers. */
export function hash(x: number, y: number, seed = LAND.seed) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Repeatable stream of random numbers. */
export function makeRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Smooth noise from 0 to 1. */
export function noise(x: number, y: number, seed = LAND.seed) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const u = smoothstep(0, 1, x - xi)
  const v = smoothstep(0, 1, y - yi)
  return lerp(
    lerp(hash(xi, yi, seed), hash(xi + 1, yi, seed), u),
    lerp(hash(xi, yi + 1, seed), hash(xi + 1, yi + 1, seed), u),
    v,
  )
}

/** Layered noise from 0 to 1. */
export function fbm(x: number, y: number, octaves = 4, seed = LAND.seed) {
  let sum = 0
  let amp = 0.5
  let total = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, seed + i * 17) * amp
    total += amp
    amp *= 0.5
    x *= 2.03
    y *= 2.03
  }
  return sum / total
}
