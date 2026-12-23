import { CITY, CITY_VIEW, STATION } from './balance'
import { BUILDS, groundOf, grownTo, isKind, isStop } from './builds'
import { cityLines, railPath, siteShape, STATION_OFF, TRACK_OFF, type RailPath } from './cityLines'
import type { City } from './game'
import { coastDistance, landHeight, riverDistance } from './land'
import { clamp, lerp, noise, smoothstep } from './noise'

const M = CITY_VIEW.metresPerUnit

/** Height of the quay above the sea. */
export const PORT_HEIGHT = 2.6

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
  /** The railway line of the city, if the player built one. */
  rail: RailPath | null = null
  private untouched: Float32Array | null = null
  /** Points that belong to the flat ground of something. The next neighbour leaves them alone. */
  private taken = new Uint8Array(0)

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

  /** Make the ground flat under what the player built, starting from the natural land each time. */
  level(city: Pick<City, 'x' | 'z' | 'radius' | 'seed' | 'firstRadius' | 'placed'>) {
    if (this.untouched) this.heights.set(this.untouched)
    this.rail = null
    const placed = (city.placed ?? []).filter((p) => !p.waiting)
    if (!placed.length) return this
    this.untouched ??= this.heights.slice()
    this.taken = new Uint8Array(this.heights.length)
    const line = placed.find((p) => p.kind === 'rail')?.line
    if (line) {
      this.rail = railPath(city, cityLines(city), this, line, placed.flatMap((p) => (p.kind === 'rail_bridge' && p.line ? [p.line] : [])))
      if (this.rail) this.flattenLine(this.rail.points, this.rail.heights)
    }
    for (const p of placed) {
      if (!isKind(p.kind) || !BUILDS[p.kind].size) continue
      // A platform has the same height as its tracks.
      const rail = p.kind === 'station' && this.rail
      const beside = rail ? rail.heights[nearestPoint(rail.points, p.x, p.z)] : null
      this.flatten(p.x, p.z, p.turn, BUILDS[p.kind].size!, p.kind === 'port' ? PORT_HEIGHT : beside, p.kind === 'port' ? 0.4 : 1.2)
      if (!isStop(p.kind) || grownTo(p) < 2) continue
      // Its larger ground gets the same height.
      const g = groundOf(p)
      if (p.kind === 'airport') this.flatten(g.x, g.z, g.turn, [g.w, g.d], this.height(p.x, p.z), 1.2, true)
      else {
        // The tracks in between keep their own height.
        const near = BUILDS.station.size![1] / 2 + STATION_OFF + TRACK_OFF + 5
        const far = BUILDS.station.size![1] / 2 + STATION.levels[grownTo(p) - 1].beyond
        const q = (near + far) / 2
        this.flatten(p.x + q * Math.sin(p.turn), p.z + q * Math.cos(p.turn), p.turn, [g.w, far - near], beside, 1.2)
      }
    }
    return this
  }

  private each(x: number, z: number, reach: number, run: (k: number, x: number, z: number) => void) {
    const low = (v: number) => clamp(Math.ceil((v - reach + this.half) / this.step), 0, this.size - 1)
    const high = (v: number) => clamp(Math.floor((v + reach + this.half) / this.step), 0, this.size - 1)
    for (let j = low(z); j <= high(z); j++) for (let i = low(x); i <= high(x); i++) run(j * this.size + i, i * this.step - this.half, j * this.step - this.half)
  }

  private flatten(x: number, z: number, turn: number, [w, d]: [number, number], fixed: number | null, lowest: number, again = false) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    let level = fixed ?? 0
    if (fixed === null) {
      const spots = siteShape(x, z, turn, w, d).map(([a, b]) => this.height(a, b))
      level = Math.max(2.4, (spots.reduce((a, b) => a + b, 0) + this.height(x, z) * 2) / (spots.length + 2))
    }
    // One more grid step around it, so that the ground between two grid points is flat too.
    const edge = this.step * 1.05
    const flat: number[] = []
    this.each(x, z, Math.hypot(w, d) / 2 + 70, (k, px, pz) => {
      const [dx, dz] = [px - x, pz - z]
      const out = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - w / 2 - edge), Math.max(0, Math.abs(dx * s + dz * c) - d / 2 - edge))
      if (out > 46 || this.heights[k] < lowest || (this.taken[k] && !(again && !out))) return
      if (!out) flat.push(k)
      this.heights[k] = lerp(level, this.heights[k], smoothstep(0, 46, out))
    })
    for (const k of flat) this.taken[k] = 1
  }

  private flattenLine(points: [number, number][], heights: number[]) {
    const nearest = new Map<number, [number, number]>()
    points.forEach(([x, z], n) =>
      this.each(x, z, 58, (k, px, pz) => {
        const d = Math.hypot(px - x, pz - z)
        if (d < (nearest.get(k)?.[0] ?? 58)) nearest.set(k, [d, heights[n]])
      }),
    )
    for (const [k, [d, h]] of nearest) if (this.heights[k] > 1.2) this.heights[k] = lerp(h, this.heights[k], smoothstep(26, 58, d))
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

function nearestPoint(points: [number, number][], x: number, z: number) {
  let best = 0
  points.forEach(([a, b], n) => {
    if (Math.hypot(a - x, b - z) < Math.hypot(points[best][0] - x, points[best][1] - z)) best = n
  })
  return best
}

/** The land the city is planned on. Always the same grid, so a city never depends on the device. */
export const cityRelief = (x: number, z: number) => new Relief(x, z, 1900, 259, 3)
/** The same land with flat ground under everything the player built. */
export const cityGround = (city: Pick<City, 'x' | 'z' | 'radius' | 'seed' | 'firstRadius' | 'placed'>) => cityRelief(city.x, city.z).level(city)
/** Hills, forests and sea up to the horizon. */
export const wideRelief = (x: number, z: number) => new Relief(x, z, 11400, 153, 2)
