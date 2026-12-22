import type { Relief } from '../game/cityLand'
import { CITY_VIEW } from '../game/balance'
import type { Growth, Plan, Quarter, Tree } from '../game/cityPlan'
import { insideShape, RAIL_WIDTH } from '../game/cityPlan'
import { forest, landHeight } from '../game/land'
import { hash, noise } from '../game/noise'

const M = CITY_VIEW.metresPerUnit
const NEEDLES = [3, 4, 5]
const LEAFY = [0, 1, 2]

/** Forests and single trees on land that nobody has built on, most important first. */
export function wildTrees(land: Relief, plan: Plan, limit: number): Tree[] {
  const found: (Tree & { rank: number })[] = []
  const step = 15
  const reach = land.half - 60
  const zones = plan.zones.filter((z) => z.kind !== 'rail')
  const rail = plan.zones.find((z) => z.kind === 'rail')!
  const railLine = plan.from(...rail.middle)[1]
  for (let j = -Math.floor(reach / step); j * step < reach; j++) {
    for (let i = -Math.floor(reach / step); i * step < reach; i++) {
      const luck = hash(i, j, 41)
      const [x, z] = [(i + hash(i, j, 42)) * step, (j + hash(i, j, 43)) * step]
      const y = land.height(x, z)
      if (y < 2.6 || y > 170) continue
      const [mx, mz] = [land.cityX + x / M, land.cityZ + z / M]
      const wood = forest(mx, mz, landHeight(mx, mz, land.toCoast(x, z) / M))
      const grove = noise(x / 90 + 7, z / 90 - 3) > 0.71 ? 0.5 : 0.02
      const bank = land.toRiver(x, z) < 98 && land.toRiver(x, z) > 78 ? 0.3 : 0
      const chance = Math.max(wood * 0.95, grove, bank)
      if (luck > chance) continue
      if (zones.some((q) => insideShape(q.corners, x, z))) continue
      if (Math.abs(plan.from(x, z)[1] - railLine) < RAIL_WIDTH / 2 + 3) continue
      const high = y > 45 || noise(x / 260, z / 260 + 5) > 0.6
      const kinds = high ? NEEDLES : LEAFY
      found.push({ x, z, kind: kinds[Math.floor(hash(i, j, 44) * 3)], size: 0.8 + hash(i, j, 45) * 0.55, rank: Math.hypot(x, z) * (0.6 + luck * 0.8) })
    }
  }
  found.sort((a, b) => a.rank - b.rank)
  return found.slice(0, limit).map(({ x, z, kind, size }) => ({ x, z, kind, size }))
}

/** How much forest stands at each point of the ground, from 0 to 1. */
export function woods(land: Relief, plan: Plan | null) {
  const out = new Float32Array(land.size * land.size)
  // Forests are large, so every second point is enough.
  const at = (i: number, j: number) => {
    const [x, z] = [i * land.step - land.half, j * land.step - land.half]
    const k = j * land.size + i
    if (land.heights[k] < 1.5 || plan?.zones.some((q) => q.kind !== 'rail' && insideShape(q.corners, x, z))) return 0
    const [mx, mz] = [land.cityX + x / M, land.cityZ + z / M]
    return forest(mx, mz, landHeight(mx, mz, land.coast[k] / M))
  }
  const n = land.size
  for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) out[j * n + i] = at(i, j)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      if (!(i % 2) && !(j % 2)) continue
      const [a, b] = [i - (i % 2), j - (j % 2)]
      const [c, d] = [Math.min(n - 1 - ((n - 1) % 2), a + (i % 2) * 2), Math.min(n - 1 - ((n - 1) % 2), b + (j % 2) * 2)]
      out[j * n + i] = (out[b * n + a] + out[b * n + c] + out[d * n + a] + out[d * n + c]) / 4
    }
  }
  return out
}

/** A quick test for places that are free of roads and buildings. */
export function freeTest(plan: Plan, growth: Growth) {
  const { blockLong: BU, blockShort: BV } = CITY_VIEW
  const blocks = new Map(plan.blocks.map((b) => [b.id, b]))
  const roads = new Map(plan.roads.filter((r) => growth.roads.has(r.id)).map((r) => [r.id, r.half + 4.5]))
  return (x: number, z: number) => {
    const [u, v] = plan.from(x, z)
    const [i, j] = [Math.floor(u / BU), Math.floor(v / BV)]
    const [ni, nj] = [Math.round(u / BU), Math.round(v / BV)]
    if (Math.abs(u - ni * BU) < (roads.get(`u${ni}:${j}`) ?? 0) || Math.abs(v - nj * BV) < (roads.get(`v${nj}:${i}`) ?? 0)) return false
    const block = blocks.get(`${i},${j}`)
    const q = block?.quarters[(u > (i + 0.5) * BU ? 1 : 0) + (v > (j + 0.5) * BV ? 2 : 0)] as Quarter | null | undefined
    return !q || !growth.ground.has(q)
  }
}
