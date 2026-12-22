import { CITY_VIEW as V } from './balance'
import type { Relief } from './cityLand'
import { COUNTRIES, insideRegion } from './countries'
import type { City } from './game'
import { clamp, hash, noise } from './noise'

/** The city is planned on straight lines (u, v) and then bent a little, so roads are not ruler-straight. */
export interface Plan {
  radius: number
  roads: Road[]
  blocks: Block[]
  /** Quarter blocks that can be built on, in the order in which the city fills them. */
  order: Quarter[]
  zones: Zone[]
  /** From plan lines to metres. */
  at: (u: number, v: number) => [number, number]
  /** From metres to plan lines. */
  from: (x: number, z: number) => [number, number]
  /** Direction of the u lines at a place. */
  turnAt: (u: number, v: number) => number
}

export interface Road {
  id: string
  /** Crossings at both ends. */
  a: string
  b: string
  main: boolean
  /** One of the two long roads through the middle. */
  central: boolean
  bridge: boolean
  half: number
  points: [number, number][]
  /** Half the width of the crossing road at both ends. */
  ends: [number, number]
  /** Blocks on both sides. A small road appears with the first of them. */
  beside: string[]
}

export interface Block {
  id: string
  i: number
  j: number
  /** Edges between the sidewalks, in plan lines. */
  u0: number
  u1: number
  v0: number
  v1: number
  park: boolean
  luck: number
  quarters: (Quarter | null)[]
}

export interface Quarter {
  block: Block
  /** 0 and 1 are the north side, 2 and 3 the south side. */
  n: number
  u0: number
  u1: number
  v0: number
  v1: number
  distance: number
}

/** A place that is kept free for something the player builds. */
export interface Zone {
  kind: 'rail' | 'station' | 'airport' | 'port'
  corners: [number, number][]
  middle: [number, number]
}

export interface Building {
  id: string
  model: string
  x: number
  z: number
  turn: number
  scale: number
  tint: number
}

export interface Tree {
  x: number
  z: number
  kind: number
  size: number
}

/** What can be seen at one moment. */
export interface Growth {
  roads: Set<string>
  /** Built quarters and what covers their ground. */
  ground: Map<Quarter, 'garden' | 'paved' | 'park'>
  buildings: Building[]
  trees: Tree[]
}

/** Width (x) and depth (z) in metres. turn puts the front door towards +z. */
const MODELS: Record<string, { w: number; d: number; turn?: number }> = {
  house_a: { w: 6.4, d: 11.1, turn: -Math.PI / 2 },
  house_b: { w: 14.3, d: 16.7, turn: -Math.PI / 2 },
  house_c: { w: 13.5, d: 11.2 },
  office_a: { w: 32, d: 30.2 },
  office_c: { w: 32, d: 33.3 },
  office_d: { w: 32.8, d: 33 },
  office_e: { w: 32, d: 31.4 },
  office_f: { w: 32.5, d: 32.5 },
  glass_low: { w: 47, d: 30.4 },
  apt_low_c: { w: 44.8, d: 22.1, turn: Math.PI / 2 },
  apt_low_b: { w: 43.6, d: 43.6 },
  apt_low_a: { w: 88.7, d: 41.5 },
  office_b: { w: 64.7, d: 33 },
  apt_high_a: { w: 55.8, d: 55.8 },
  apt_high_b: { w: 54, d: 54 },
  apt_high_c: { w: 48.5, d: 48.5 },
  glass_tower_b: { w: 51.3, d: 66.7, turn: Math.PI / 2 },
  office_wedge: { w: 65.5, d: 56.6 },
  glass_tower_c: { w: 95, d: 95 },
}
export const BUILDING_MODELS = Object.keys(MODELS)
export const TREE_MODELS = ['oak', 'maple', 'birch', 'pine', 'spruce', 'fir']

const SMALL = ['apt_low_c', 'office_e', 'glass_low', 'apt_low_c', 'office_f']
const MIDDLE = ['office_a', 'office_c', 'office_d', 'office_f', 'glass_low', 'office_e', 'apt_low_c']
const LONG = ['apt_low_a', 'office_b']
const TOWERS = ['apt_high_a', 'apt_high_b', 'glass_tower_b', 'apt_high_c']

const BU = V.blockLong
const BV = V.blockShort
/** Every so many lines there is a main road. */
const MAIN_U = 3
const MAIN_V = 4
const RAIL_HALF = 15
export const RAIL_WIDTH = RAIL_HALF * 2
const id = (i: number, j: number) => `${i},${j}`

export function planCity(city: Pick<City, 'x' | 'z' | 'radius' | 'seed' | 'firstRadius'>, land: Relief): Plan {
  const seed = city.seed % 9973
  const radius = city.radius * V.metresPerUnit
  const first = (city.firstRadius ?? city.radius) * V.metresPerUnit
  const angle = (hash(seed, 1) - 0.5) * 0.7
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const bend = (u: number, v: number, k: number) => (noise(u / 420 + seed + k, v / 420 + k * 3) - 0.5) * 46
  // The middle crossing stays exactly in the middle.
  const [b0, b1] = [bend(0, 0, 0), bend(0, 0, 7)]
  const at = (u: number, v: number): [number, number] => {
    const p = u + bend(u, v, 0) - b0
    const q = v + bend(u, v, 7) - b1
    return [p * cos - q * sin, p * sin + q * cos]
  }
  const from = (x: number, z: number): [number, number] => {
    const [p, q] = [x * cos + z * sin, z * cos - x * sin]
    let [u, v] = [p, q]
    for (let n = 0; n < 4; n++) [u, v] = [p - bend(u, v, 0) + b0, q - bend(u, v, 7) + b1]
    return [u, v]
  }
  const turnAt = (u: number, v: number) => {
    const [x0, z0] = at(u - 4, v)
    const [x1, z1] = at(u + 4, v)
    return -Math.atan2(z1 - z0, x1 - x0)
  }
  const dry = (x: number, z: number, above = 1.6) => land.height(x, z) > above
  const home = (x: number, z: number) => insideRegion(COUNTRIES, 0, city.x + x / V.metresPerUnit, city.z + z / V.metresPerUnit) > 0.03

  // The railway keeps one line of the plan, on the side with more dry land.
  const railDry = (j: number) => {
    let n = 0
    for (let u = -first; u <= first; u += 40) if (dry(...at(u, j * BV)) && dry(...at(u, j * BV + 40))) n++
    return n
  }
  const rail = railDry(2) >= railDry(-2) ? 2 : -2
  const isMain = (line: number, every: number) => line % every === 0
  const halfU = (i: number) => (isMain(i, MAIN_U) ? V.mainRoad : V.smallRoad)
  const halfV = (j: number) => (j === rail ? RAIL_HALF : isMain(j, MAIN_V) ? V.mainRoad : V.smallRoad)

  /** The railway line has no road, so a road passes it without a crossing. */
  const crossing = (j: number) => (j === rail ? 0 : halfV(j))

  const zones = [...findAirport(), ...findPort(), ...railZones()]
  function taken(x: number, z: number) {
    return zones.some((zone) => zone.kind !== 'rail' && insideShape(zone.corners, x, z))
  }

  function railZones(): Zone[] {
    const v = rail * BV
    const reach = first + 260
    const ends = [-1, 1].map((side) => {
      let u = 0
      while (Math.abs(u) < reach && dry(...at(u + side * 20, v), 0.8) && home(...at(u + side * 20, v))) u += side * 20
      return u
    })
    const corners: [number, number][] = []
    for (let u = ends[0]; u <= ends[1]; u += 20) corners.push(at(u, v - RAIL_HALF + 3))
    for (let u = ends[1]; u >= ends[0]; u -= 20) corners.push(at(u, v + RAIL_HALF - 3))
    // The station stands beside the line, on the side of the city centre.
    const side = rail > 0 ? -1 : 1
    const from = halfU(0) + V.sidewalk
    const to = BU - halfU(1) - V.sidewalk
    const [near, far] = [v + side * (RAIL_HALF + 1), v + side * (BV / 2 - 1)]
    const station: [number, number][] = [at(from, near), at(to, near), at(to, far), at(from, far)]
    return [
      { kind: 'rail', corners, middle: at((ends[0] + ends[1]) / 2 - BU * 1.5, v) },
      { kind: 'station', corners: station, middle: at((from + to) / 2, (near + far) / 2) },
    ]
  }

  function findAirport(): Zone[] {
    const [long, deep] = [560, 170]
    let best: { score: number; zone: Zone } | null = null
    for (let k = 0; k < 24; k++) {
      const a = angle + Math.PI / 4 + (k / 24) * Math.PI * 2
      for (let d = first + 130; d < first + 620; d += 70) {
        const [mx, mz] = [Math.cos(a) * d, Math.sin(a) * d]
        const place = (p: number, q: number): [number, number] => [mx - Math.sin(a) * p + Math.cos(a) * q, mz + Math.cos(a) * p + Math.sin(a) * q]
        let [low, high] = [Infinity, -Infinity]
        let good = true
        for (let p = -long / 2; p <= long / 2 && good; p += 56) {
          for (const q of [-deep / 2, 0, deep / 2]) {
            const [x, z] = place(p, q)
            const h = land.height(x, z)
            low = Math.min(low, h)
            high = Math.max(high, h)
            // Keep off the two long roads out of the city.
            const [lu, lv] = [x * cos + z * sin, z * cos - x * sin]
            if (h < 2.2 || !home(x, z) || Math.abs(lu) < 34 || Math.abs(lv) < 34 || Math.abs(lv - rail * BV) < 40) good = false
          }
        }
        if (!good || high - low > 16) continue
        const score = d + (high - low) * 12
        if (!best || score < best.score) {
          const [w, h] = [long / 2, deep / 2]
          best = { score, zone: { kind: 'airport', corners: [place(-w, -h), place(w, -h), place(w, h), place(-w, h)], middle: [mx, mz] } }
        }
      }
    }
    return best ? [best.zone] : []
  }

  function findPort(): Zone[] {
    let best: { d: number; x: number; z: number } | null = null
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * Math.PI * 2
      for (let d = 60; d < first + 220; d += 14) {
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d]
        if (land.toCoast(x, z) < 4) {
          if ((!best || d < best.d) && home(x, z)) best = { d, x, z }
          break
        }
      }
    }
    if (!best) return []
    const { x, z } = best
    const e = 20
    const gx = land.toCoast(x + e, z) - land.toCoast(x - e, z)
    const gz = land.toCoast(x, z + e) - land.toCoast(x, z - e)
    const l = Math.hypot(gx, gz) || 1
    const [nx, nz] = [gx / l, gz / l]
    const place = (p: number, q: number): [number, number] => [x - nz * p + nx * q, z + nx * p + nz * q]
    return [{ kind: 'port', corners: [place(-130, -16), place(130, -16), place(130, 84), place(-130, 84)], middle: place(0, 36) }]
  }

  // Blocks
  const blocks: Block[] = []
  const byId = new Map<string, Block>()
  const far = Math.ceil((radius + 60) / BU) + 1
  const deep = Math.ceil((radius + 60) / BV) + 1
  for (let j = -deep; j < deep; j++) {
    for (let i = -far; i < far; i++) {
      const block: Block = {
        id: id(i, j),
        i,
        j,
        u0: i * BU + halfU(i),
        u1: (i + 1) * BU - halfU(i + 1),
        v0: j * BV + halfV(j),
        v1: (j + 1) * BV - halfV(j + 1),
        park: hash(i, j, seed + 3) < V.parks && !(i >= -1 && i <= 0 && j >= -1 && j <= 0),
        luck: hash(i, j, seed + 5),
        quarters: [],
      }
      const [mu, mv] = [(i + 0.5) * BU, (j + 0.5) * BV]
      for (let n = 0; n < 4; n++) {
        const q: Quarter = {
          block,
          n,
          u0: n % 2 ? mu : block.u0,
          u1: n % 2 ? block.u1 : mu,
          v0: n > 1 ? mv : block.v0,
          v1: n > 1 ? block.v1 : mv,
          distance: 0,
        }
        const spots = [at(q.u0, q.v0), at(q.u1, q.v0), at(q.u1, q.v1), at(q.u0, q.v1), at((q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2)]
        const heights = spots.map(([x, z]) => land.height(x, z))
        const [x, z] = spots[4]
        const d = Math.hypot(x, z)
        const good = d < radius - 12 && Math.min(...heights) > 2 && Math.max(...heights) - Math.min(...heights) < 7.5 && spots.every(([a, b]) => home(a, b) && !taken(a, b))
        // Places beside a main road fill first, with some luck so the edge of the city is not a circle.
        const main = Math.min(Math.abs(mu % (BU * MAIN_U)), Math.abs(mv % (BV * MAIN_V))) < BU ? 0.88 : 1
        q.distance = d * main * (0.8 + hash(i * 2 + (n % 2), j * 2 + (n >> 1), seed + 9) * 0.4)
        block.quarters.push(good ? q : null)
      }
      if (block.quarters.some(Boolean)) {
        blocks.push(block)
        byId.set(block.id, block)
      }
    }
  }
  const order = blocks.flatMap((b) => b.quarters.filter((q): q is Quarter => q !== null)).sort((a, b) => a.distance - b.distance)

  // Roads
  const roads: Road[] = []
  const line = (u0: number, v0: number, u1: number, v1: number) => Array.from({ length: 11 }, (_, k): [number, number] => at(u0 + ((u1 - u0) * k) / 10, v0 + ((v1 - v0) * k) / 10))
  const reach = radius + 900
  const makeLine = (across: boolean, n: number) => {
    const main = isMain(n, across ? MAIN_V : MAIN_U)
    if (across && n === rail) return
    const [step, offset] = across ? [BU, n * BV] : [BV, n * BU]
    const count = Math.ceil((n === 0 ? reach : radius + 40) / step)
    const parts: Road[] = []
    for (let k = -count; k < count; k++) {
      const points = across ? line(k * step, offset, (k + 1) * step, offset) : line(offset, k * step, offset, (k + 1) * step)
      const beside = across ? [id(k, n - 1), id(k, n)] : [id(n - 1, k), id(n, k)]
      const heights = points.map(([x, z]) => land.height(x, z))
      const wet = heights.some((h) => h < 1.5)
      const steep = Math.max(...heights) - Math.min(...heights) > step * (main ? 0.16 : 0.12)
      const ends = [points[0], points[10]]
      const inside = n === 0 || ends.some(([x, z]) => Math.hypot(x, z) < radius)
      const free = points.every(([x, z]) => !taken(x, z) && home(x, z))
      const sea = points.some(([x, z]) => land.toCoast(x, z) < 6)
      if (!inside || !free || steep || sea || (wet && !main) || (!main && !beside.some((b) => byId.has(b)))) continue
      parts.push({ id: `${across ? 'v' : 'u'}${n}:${k}`, a: across ? id(k, n) : id(n, k), b: across ? id(k + 1, n) : id(n, k + 1), main, central: n === 0, bridge: wet, half: main ? V.mainRoad : V.smallRoad, points, beside, ends: across ? [halfU(k), halfU(k + 1)] : [crossing(k), crossing(k + 1)] })
    }
    // A bridge needs a road on both sides, and is not longer than three blocks.
    const has = new Map(parts.map((p) => [p.a, p]))
    const ends = new Map(parts.map((p) => [p.b, p]))
    roads.push(
      ...parts.filter((p) => {
        if (!p.bridge) return true
        let [first, last, length] = [p, p, 1]
        while (ends.get(first.a)?.bridge) (first = ends.get(first.a)!), length++
        while (has.get(last.b)?.bridge) (last = has.get(last.b)!), length++
        return length <= 3 && ends.has(first.a) && has.has(last.b)
      }),
    )
  }
  for (let j = -deep; j <= deep; j++) makeLine(true, j)
  for (let i = -far; i <= far; i++) makeLine(false, i)

  return { radius, roads: keepConnected(roads), blocks, order, zones, at, from, turnAt }
}

/** Leave out roads that cannot be reached from the middle of the city. */
function keepConnected(roads: Road[]) {
  const next = new Map<string, Road[]>()
  for (const r of roads) for (const n of [r.a, r.b]) next.set(n, [...(next.get(n) ?? []), r])
  const start = next.has('0,0') ? '0,0' : roads[0]?.a
  if (start === undefined) return []
  const seen = new Set([start])
  const todo = [start]
  while (todo.length) {
    for (const r of next.get(todo.pop()!) ?? []) {
      for (const n of [r.a, r.b]) {
        if (seen.has(n)) continue
        seen.add(n)
        todo.push(n)
      }
    }
  }
  return roads.filter((r) => seen.has(r.a))
}

export function insideShape(corners: [number, number][], x: number, z: number) {
  let inside = false
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [ax, az] = corners[i]
    const [bx, bz] = corners[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
  }
  return inside
}

/** How many quarter blocks people have built. */
export const builtQuarters = (population: number) => V.firstQuarters * Math.max(0.3, population / 1200) ** V.spread

/** The city at this population. It only ever adds buildings or replaces them with bigger ones. */
export function growCity(plan: Plan, population: number, seed: number): Growth {
  const want = builtQuarters(population)
  const built = plan.order.slice(0, Math.round(want))
  const place = new Map(built.map((q, n) => [q, n]))
  const ground: Growth['ground'] = new Map()
  const buildings: Building[] = []
  const trees: Tree[] = []
  const active = new Set<string>()
  const size = Math.log10(Math.max(1200, population)) - 3
  const crowded = Math.max(0, Math.log2(want / Math.max(1, plan.order.length))) * 0.45

  /** How far a block has come: 0 is houses, 3 is towers. */
  const height = (block: Block) => {
    const ranks = block.quarters.filter((q): q is Quarter => q !== null).map((q) => place.get(q) ?? Infinity)
    const share = Math.min(1, Math.min(...ranks) / Math.max(1, want))
    return size * 1.12 * (1 - share) ** 1.15 + crowded + (block.luck - 0.5) * 0.5
  }
  const add = (key: string, model: string, u: number, v: number, turn: number, room: [number, number], tint = 0) => {
    const m = MODELS[model]
    const scale = Math.min(1, room[0] / m.w, room[1] / m.d)
    const [x, z] = plan.at(u, v)
    buildings.push({ id: `${key}:${model}`, model, x, z, turn: plan.turnAt(u, v) + turn + (m.turn ?? 0), scale, tint })
  }
  const tree = (u: number, v: number, n: number, size = 1) => {
    const [x, z] = plan.at(u, v)
    const k = hash(Math.round(u), Math.round(v), n)
    trees.push({ x, z, kind: k < 0.45 ? 1 : k < 0.7 ? 2 : 0, size: size * (0.75 + hash(Math.round(u), n, 31) * 0.4) })
  }

  for (const block of plan.blocks) {
    const mine = block.quarters.map((q) => (q && place.has(q) ? q : null))
    if (!mine.some(Boolean)) continue
    active.add(block.id)
    const [i, j] = [block.i, block.j]
    const lucky = (n: number) => hash(i * 7 + n, j * 5 + n, seed % 997)

    if (block.park) {
      for (const q of mine) {
        if (!q) continue
        ground.set(q, 'park')
        for (let n = 0; n < 9; n++) {
          const u = q.u0 + 7 + hash(n, q.n, i * 13 + j) * (q.u1 - q.u0 - 12)
          const v = q.v0 + 7 + hash(n, q.n + 9, i * 11 - j) * (q.v1 - q.v0 - 12)
          tree(u, v, n)
        }
      }
      continue
    }

    const level = height(block)
    const whole = mine.every(Boolean)
    const walk = V.sidewalk
    const back = (s: number) => (s ? 0 : Math.PI)
    const half = (block.v1 - block.v0) / 2

    if (level > 2.25 && whole && lucky(1) < 0.16) {
      add(block.id, lucky(2) < 0.6 ? 'glass_tower_c' : 'office_wedge', (block.u0 + block.u1) / 2, (block.v0 + block.v1) / 2, back(lucky(3) < 0.5 ? 1 : 0), [block.u1 - block.u0 - 2 * walk, block.v1 - block.v0 - 2 * walk])
      mine.forEach((q) => ground.set(q!, 'paved'))
      continue
    }
    if (level > 1.75) {
      // Left and right half: a tower, or two smaller buildings.
      for (const side of [0, 1]) {
        const [top, low] = [mine[side], mine[side + 2]]
        if (top && low && level + (lucky(side + 4) - 0.5) * 1.1 > 2) {
          const model = TOWERS[Math.floor(lucky(side + 6) * TOWERS.length)]
          add(`${block.id}/${side}`, model, (top.u0 + top.u1) / 2 + (side ? -1.5 : 1.5), (block.v0 + block.v1) / 2, back(side), [top.u1 - top.u0 - walk - 1, block.v1 - block.v0 - 2 * walk], lucky(side + 8))
          ground.set(top, 'paved')
          ground.set(low, 'paved')
          mine[side] = mine[side + 2] = null
        }
      }
    }
    if (level > 0.95) {
      // A long building along one side of the street.
      for (const row of [0, 1]) {
        const [left, right] = [mine[row * 2], mine[row * 2 + 1]]
        if (left && right && lucky(row + 10) < 0.3) {
          add(`${block.id}/r${row}`, LONG[Math.floor(lucky(row + 12) * 2)], (block.u0 + block.u1) / 2, (left.v0 + left.v1) / 2 + (row ? -1 : 1), back(row), [block.u1 - block.u0 - 2 * walk, half - walk], lucky(row + 14))
          ground.set(left, 'paved')
          ground.set(right, 'paved')
          mine[row * 2] = mine[row * 2 + 1] = null
        }
      }
    }
    for (const q of mine) {
      if (!q) continue
      const south = q.n > 1
      const right = q.n % 2 === 1
      const key = `${block.id}/${q.n}`
      const own = level + (lucky(q.n + 16) - 0.5) * 0.6
      if (own > 0.62) {
        const set = own > 1.15 ? MIDDLE : SMALL
        ground.set(q, 'paved')
        add(key, set[Math.floor(lucky(q.n + 20) * set.length)], (q.u0 + q.u1) / 2 + (right ? -1.2 : 1.2), (q.v0 + q.v1) / 2 + (south ? -1.2 : 1.2), back(south ? 1 : 0), [q.u1 - q.u0 - walk - 1.5, q.v1 - q.v0 - walk - 1], lucky(q.n + 24))
        continue
      }
      ground.set(q, 'garden')
      const width = (q.u1 - q.u0 - walk - 2) / 3
      for (let n = 0; n < 3; n++) {
        const u = q.u0 + (right ? 1 : walk + 1) + (n + 0.5) * width
        const luck = hash(i * 12 + q.n * 3 + n, j, seed % 991)
        const deep = q.v1 - q.v0
        const street = south ? q.v1 - walk : q.v0 + walk
        const inward = south ? -1 : 1
        if (luck < 0.94) add(`${key}.${n}`, ['house_a', 'house_c', 'house_b', 'house_c', 'house_a'][Math.floor(luck * 5.3) % 5], u, street + inward * (deep * 0.34 + luck * 2), back(south ? 1 : 0), [width - 1.5, 17], luck)
        if (hash(i + n, j + q.n, 77) < 0.7) tree(u + width * 0.28, street + inward * (deep - walk - 5), n + q.n, 0.62)
      }
    }
  }

  // Trees along the streets, more of them beside main roads.
  const roads = visibleRoads(plan, active)
  for (const block of plan.blocks) {
    if (!active.has(block.id) || block.park) continue
    const beside = (u: number, v: number, main: boolean, n: number) => {
      const q = block.quarters[(u > (block.u0 + block.u1) / 2 ? 1 : 0) + (v > (block.v0 + block.v1) / 2 ? 2 : 0)]
      if (q && ground.get(q) === 'paved' && hash(Math.round(u), Math.round(v), 91) < (main ? 0.9 : 0.55)) tree(u, v, n, 0.55)
    }
    const [wide, deep] = [block.u1 - block.u0, block.v1 - block.v0]
    for (const [side, u] of [block.u0 + 1.5, block.u1 - 1.5].entries()) {
      for (let n = 0; n < 5; n++) beside(u, block.v0 + 9 + ((deep - 18) * n) / 4, (block.i + side) % MAIN_U === 0, n)
    }
    for (const [side, v] of [block.v0 + 1.5, block.v1 - 1.5].entries()) {
      for (let n = 0; n < 7; n++) beside(block.u0 + 11 + ((wide - 22) * n) / 6, v, (block.j + side) % MAIN_V === 0, n)
    }
  }
  return { roads, ground, buildings, trees }
}

/** Main roads are there from the first day, but one that leads nowhere waits until people live beside it. */
function visibleRoads(plan: Plan, active: Set<string>) {
  const near = (r: Road) => r.beside.some((b) => active.has(b))
  let shown = plan.roads.filter((r) => r.main || near(r))
  for (let before = Infinity; shown.length < before; ) {
    before = shown.length
    const ends = new Map<string, number>()
    for (const r of shown) for (const n of [r.a, r.b]) ends.set(n, (ends.get(n) ?? 0) + 1)
    shown = shown.filter((r) => r.central || near(r) || (ends.get(r.a)! > 1 && ends.get(r.b)! > 1))
  }
  return new Set(shown.map((r) => r.id))
}

export const carCount = (population: number) => Math.round(clamp(V.cars * (population / 1200) ** 0.42, 4, V.maxCars))
