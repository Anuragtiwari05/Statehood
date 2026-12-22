import { CITY, CITY_VIEW } from './balance'
import { coastDistance, landHeight, riverDistance } from './land'
import { clamp, lerp, noise, smoothstep } from './noise'

const M = CITY_VIEW.metresPerUnit

const ridge = (x: number, z: number) => (1 - Math.abs(2 * noise(x, z) - 1)) ** 2

/** Height of the ground in metres. coast, river and hills come from the map, in metres and in map heights. */
function groundHeight(coast: number, river: number, hills: number, x: number, z: number) {
  let height: number
  if (coast < 0) height = Math.max(-16, coast * 0.11 - 0.3)
  else height = 4.6 * smoothstep(0, 46, coast) - 0.3 * (1 - smoothstep(0, 6, coast)) + Math.max(0, hills - 0.72) * M * 0.09
  // Mountains, where nobody can build, get sharp ridges.
  const peak = Math.max(0, hills - CITY.mountainHeight)
  if (peak > 0) height += peak * (4 + 46 * ridge(x / 1500, z / 1500) + 19 * ridge(x / 560 + 9, z / 560))
  if (river < 76) height = Math.min(height, lerp(-3.6, height, smoothstep(40, 74, river)))
  return height
}

/**
 * The real land around a city, from the same data as the drawn map, as a grid. x and z are metres from its middle.
 * Everything in the city stands on this. The map is read at every few points only, because it is smooth.
 */
export class Relief {
  readonly step: number
  readonly heights: Float32Array
  readonly coast: Float32Array
  readonly river: Float32Array

  constructor(
    readonly cityX: number,
    readonly cityZ: number,
    readonly half: number,
    readonly size: number,
    every: number,
  ) {
    this.step = (2 * half) / (size - 1)
    this.heights = new Float32Array(size * size)
    this.coast = new Float32Array(size * size)
    this.river = new Float32Array(size * size)
    const n = Math.ceil((size - 1) / every) + 1
    const rough = new Float32Array(n * n * 3)
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const mx = cityX + (i * every * this.step - half) / M
        const mz = cityZ + (j * every * this.step - half) / M
        const coast = coastDistance(mx, mz)
        rough.set([coast * M, riverDistance(mx, mz) * M, landHeight(mx, mz, coast)], (j * n + i) * 3)
      }
    }
    for (let j = 0; j < size; j++) {
      const v = Math.min(n - 2, Math.floor(j / every))
      const b = j / every - v
      for (let i = 0; i < size; i++) {
        const u = Math.min(n - 2, Math.floor(i / every))
        const a = i / every - u
        const p = (v * n + u) * 3
        const mix = (c: number) => (rough[p + c] * (1 - a) + rough[p + 3 + c] * a) * (1 - b) + (rough[p + n * 3 + c] * (1 - a) + rough[p + n * 3 + 3 + c] * a) * b
        const k = j * size + i
        this.coast[k] = mix(0)
        this.river[k] = mix(1)
        this.heights[k] = groundHeight(this.coast[k], this.river[k], mix(2), cityX * M + i * this.step - half, cityZ * M + j * this.step - half)
      }
    }
  }

  private read(from: Float32Array, x: number, z: number) {
    const u = clamp((x + this.half) / this.step, 0, this.size - 1.001)
    const v = clamp((z + this.half) / this.step, 0, this.size - 1.001)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const k = j * this.size + i
    const [a, b] = [u - i, v - j]
    // The same two triangles as the drawn ground, so nothing floats or sinks.
    if (a + b < 1) return from[k] + (from[k + 1] - from[k]) * a + (from[k + this.size] - from[k]) * b
    const d = from[k + this.size + 1]
    return d + (from[k + this.size] - d) * (1 - a) + (from[k + 1] - d) * (1 - b)
  }

  height = (x: number, z: number) => this.read(this.heights, x, z)
  toCoast = (x: number, z: number) => this.read(this.coast, x, z)
  toRiver = (x: number, z: number) => this.read(this.river, x, z)
}

/** The land the city is planned on. Always the same grid, so a city never depends on the device. */
export const cityRelief = (x: number, z: number) => new Relief(x, z, 1900, 259, 3)
/** Hills, forests and sea up to the horizon. */
export const wideRelief = (x: number, z: number) => new Relief(x, z, 11400, 153, 2)
