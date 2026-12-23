import { CITY_VIEW as V, LOCAL, STATION } from './balance'
import { BUILDS, groundOf, grownTo, isBridge, isKind, type Kind } from './builds'
import type { Relief } from './cityLand'
import { cityLines, isHome, MAIN_U, MAIN_V, overlap, RAIL_HALF, siteShape, STATION_OFF, type Lines, type RailPath, type Shape } from './cityLines'
import type { City, Placed } from './game'
import { clamp, hash } from './noise'

type CityToPlan = Pick<City, 'x' | 'z' | 'radius' | 'seed'> & { firstRadius?: number; placed?: Placed[] }

export interface Plan extends Lines {
  radius: number
  roads: Road[]
  blocks: Block[]
  /** Quarter blocks that can be built on, in the order in which the city fills them. */
  order: Quarter[]
  /** What the player built on its own piece of ground. */
  sites: Site[]
  rail: RailPath | null
  /** Places where a main road could cross the river. */
  crossings: Crossing[]
  /** Blocks beside something the player built. Their streets are open from the start. */
  served: Set<string>
  /** Roads that lead to an airport or port. They are always open. */
  needed: Set<string>
  /** Place of each quarter in the order, counted with those that made room for something. */
  rank: Map<Quarter, number>
  /** The ground of each quarter block. */
  shapes: Map<Quarter, Shape>
}

export interface Road {
  id: string
  /** Crossings at both ends. */
  a: string
  b: string
  main: boolean
  /** One of the two long roads through the middle. */
  central: boolean
  /** The kind of bridge it runs over, or nothing. */
  bridge: Kind | null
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

export interface Site {
  placed: Placed
  kind: Kind
  shape: Shape
  /** Ground beside it that stays free of houses, where the tracks of a large station come together. */
  throat: Shape[]
  /** Middle of the side where people come in. */
  gate: [number, number]
}

/** A place where a road stops at the river on both sides. */
export interface Crossing {
  id: string
  roads: Road[]
  a: [number, number]
  b: [number, number]
  middle: [number, number]
  /** Metres from bank to bank, and where the banks are on the way from a to b (0 to 1). */
  length: number
  banks: [number, number]
  built: Kind | null
  /** A bridge for a small road is narrower. */
  main: boolean
  /** Quarter blocks that people can only reach over this bridge. */
  opens: number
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
  ground: Map<Quarter, 'garden' | 'paved' | 'park' | 'earth'>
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
const id = (i: number, j: number) => `${i},${j}`

export function planCity(city: CityToPlan, land: Relief): Plan {
  const seed = city.seed % 9973
  const radius = city.radius * V.metresPerUnit
  const lines = cityLines(city)
  const { at } = lines
  const home = (x: number, z: number) => isHome(city, x, z)
  const { rail } = land
  const railU = rail && !rail.along ? rail.n : NaN
  const railV = rail?.along ? rail.n : NaN
  const isMain = (line: number, every: number) => line % every === 0
  const halfU = (i: number) => (i === railU ? RAIL_HALF : isMain(i, MAIN_U) ? V.mainRoad : V.smallRoad)
  const halfV = (j: number) => (j === railV ? RAIL_HALF : isMain(j, MAIN_V) ? V.mainRoad : V.smallRoad)
  /** The railway line has no road, so a road passes it without a crossing. */
  const crossU = (i: number) => (i === railU ? 0 : halfU(i))
  const crossV = (j: number) => (j === railV ? 0 : halfV(j))

  const placed = (city.placed ?? []).filter((p) => !p.waiting)
  const sites = placed.filter((p) => isKind(p.kind) && BUILDS[p.kind].size).map(makeSite)
  const closed = sites.map((s) => {
    const g = groundOf(s.placed)
    return siteShape(g.x, g.z, g.turn, g.w + 9, g.d + 9)
  })

  // Blocks
  const blocks: Block[] = []
  const shapes = new Map<Quarter, Shape>()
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
        const good = d < radius - 12 && Math.min(...heights) > 2 && Math.max(...heights) - Math.min(...heights) < 7.5 && spots.every(([a, b]) => home(a, b))
        shapes.set(q, spots.slice(0, 4))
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

  // Roads. They stop at the river until the player builds a bridge.
  const roads: Road[] = []
  const crossings: Crossing[] = []
  const line = (u0: number, v0: number, u1: number, v1: number) => Array.from({ length: 11 }, (_, k): [number, number] => at(u0 + ((u1 - u0) * k) / 10, v0 + ((v1 - v0) * k) / 10))
  const reach = radius + 900
  const makeLine = (across: boolean, n: number) => {
    const main = isMain(n, across ? MAIN_V : MAIN_U)
    if (n === (across ? railV : railU)) return
    const [step, offset] = across ? [BU, n * BV] : [BV, n * BU]
    const count = Math.ceil((n === 0 ? reach : radius + 40) / step)
    const parts: Road[] = []
    const wetOnes = new Set<Road>()
    for (let k = -count; k < count; k++) {
      const points = across ? line(k * step, offset, (k + 1) * step, offset) : line(offset, k * step, offset, (k + 1) * step)
      const beside = across ? [id(k, n - 1), id(k, n)] : [id(n - 1, k), id(n, k)]
      const heights = points.map(([x, z]) => land.height(x, z))
      const wet = heights.some((h) => h < 1.5)
      const steep = Math.max(...heights) - Math.min(...heights) > step * (main ? 0.16 : 0.12)
      const ends = [points[0], points[10]]
      const inside = n === 0 || ends.some(([x, z]) => Math.hypot(x, z) < radius)
      const free = points.every(([x, z]) => home(x, z) && !closed.some((c) => insideShape(c, x, z)))
      const sea = points.some(([x, z]) => land.toCoast(x, z) < 6)
      if (!inside || !free || steep || sea || (!main && !wet && !beside.some((b) => byId.has(b)))) continue
      const road: Road = { id: `${across ? 'v' : 'u'}${n}:${k}`, a: across ? id(k, n) : id(n, k), b: across ? id(k + 1, n) : id(n, k + 1), main, central: n === 0, bridge: null, half: main ? V.mainRoad : V.smallRoad, points, beside, ends: across ? [crossU(k), crossU(k + 1)] : [crossV(k), crossV(k + 1)] }
      parts.push(road)
      if (wet) wetOnes.add(road)
    }
    // A bridge needs a road on both sides, and is not longer than three blocks.
    const next = new Map(parts.map((p) => [p.a, p]))
    const before = new Map(parts.map((p) => [p.b, p]))
    for (const p of parts) {
      if (!wetOnes.has(p)) roads.push(p)
      const bank = before.get(p.a)
      if (!wetOnes.has(p) || !bank || wetOnes.has(bank)) continue
      const chain = [p]
      while (wetOnes.has(next.get(chain.at(-1)!.b)!)) chain.push(next.get(chain.at(-1)!.b)!)
      if (chain.length <= 3 && next.has(chain.at(-1)!.b)) addCrossing(chain)
    }
  }
  function addCrossing(chain: Road[]) {
    const [a, b] = [chain[0].points[0], chain.at(-1)!.points[10]]
    const mix = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const middle = mix(0.5)
    if (Math.hypot(...middle) > radius + (chain[0].main ? 260 : 0)) return
    // Bridges are straight.
    chain.forEach((r, n) => (r.points = r.points.map((_, k) => mix((n + k / 10) / chain.length))))
    const dry = (t: number) => land.height(...mix(t)) > 3.4
    let [t0, t1] = [0, 1]
    while (t0 < 0.45 && dry(t0 + 0.02)) t0 += 0.02
    while (t1 > 0.55 && dry(t1 - 0.02)) t1 -= 0.02
    const whole = Math.hypot(b[0] - a[0], b[1] - a[1])
    crossings.push({ id: chain[0].id, roads: chain, a, b, middle, banks: [t0, t1], length: whole * (t1 - t0), main: chain[0].main, built: null, opens: 0 })
  }
  for (let j = -deep; j <= deep; j++) makeLine(true, j)
  for (let i = -far; i <= far; i++) makeLine(false, i)

  // Which blocks can people reach?
  const reachable = (bridges: Set<string>) => {
    const open = keepConnected([...roads, ...crossings.filter((c) => bridges.has(c.id)).flatMap((c) => c.roads)])
    const touched = new Set(open.filter((r) => !crossings.some((c) => c.roads.includes(r))).flatMap((r) => r.beside))
    return { open, quarters: blocks.filter((b) => touched.has(b.id)).flatMap((b) => b.quarters.filter((q): q is Quarter => q !== null)) }
  }
  /** New houses like to stand near a station, a hospital or a school. */
  const pulls = new Map<Quarter, number>()
  const byDistance = (a: Quarter, b: Quarter) => a.distance * (pulls.get(a) ?? 1) - b.distance * (pulls.get(b) ?? 1)

  // Go through everything the player built, in that order. Houses that stood there already keep their place.
  const bridges = new Set<string>()
  let { open, quarters } = reachable(bridges)
  let order = quarters.slice().sort(byDistance)
  const closedQuarters = new Set<Quarter>()
  const roadsTo: Road[] = []
  const needed = new Set<string>()
  for (const p of placed) {
    let already = Math.round(builtQuarters(p.people ?? 1200))
    for (let n = 0; n < already && n < order.length; n++) if (closedQuarters.has(order[n])) already++
    const [head, tail] = [order.slice(0, already), order.slice(already)]
    if (isBridge(p.kind)) {
      const crossing = crossings.find((c) => c.id === p.line)
      if (!crossing) continue
      crossing.built = p.kind as Kind
      crossing.roads.forEach((r) => (r.bridge = crossing.built))
      bridges.add(crossing.id)
      const known = new Set(order)
      ;({ open, quarters } = reachable(bridges))
      // Streets lead to the bridge from both sides.
      const others = open.filter((r) => !crossing.roads.includes(r))
      for (const end of [crossing.roads[0].a, crossing.roads.at(-1)!.b]) {
        const touching = others.filter((r) => r.a === end || r.b === end)
        const way = streetsBetween(others, end)
        // The first bridge has no other way back yet, so its street just goes on.
        for (const r of way.length || touching.some((t) => t.central) ? way : touching) needed.add(r.id)
      }
      tail.push(...quarters.filter((q) => !known.has(q) && !closedQuarters.has(q)))
    }
    const site = sites.find((x) => x.placed === p)
    if (site) {
      const way = roadTo(site)
      if (way) roadsTo.push(way)
      const wayShape = way && strip(way.points[0], way.points[10], way.half + 4)
      const g = groundOf(p)
      const own = [siteShape(g.x, g.z, g.turn, g.w - 3, g.d - 3), ...site.throat]
      for (const [q, s] of shapes) if (own.some((shape) => overlap(shape, s)) || (wayShape && overlap(wayShape, s))) closedQuarters.add(q)
    }
    const pull = p.draws ? LOCAL.draws[p.kind] : undefined
    if (pull) {
      for (const q of quarters) {
        const [x, z] = at((q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2)
        const near = 1 - Math.hypot(x - p.x, z - p.z) / LOCAL.drawsReach
        if (near > 0) pulls.set(q, (pulls.get(q) ?? 1) * (1 - pull * near))
      }
    }
    // Used ground keeps its number in the row, so that the houses around it do not change.
    order = [...head, ...tail.filter((q) => !closedQuarters.has(q)).sort(byDistance)]
  }
  const rank = new Map(order.map((q, n) => [q, n]))
  order = order.filter((q) => !closedQuarters.has(q))
  const known = new Set(quarters)
  for (const c of crossings) if (!c.built) c.opens = reachable(new Set([...bridges, c.id])).quarters.filter((q) => !known.has(q) && !closedQuarters.has(q)).length
  // A bridge to land that no road reaches from here can wait.
  const openEnds = new Set(open.flatMap((r) => [r.a, r.b]))
  // And two bridges never cross each other over the water.
  const ground = (c: Crossing) => strip(c.a, c.b, c.roads[0].half + 6)
  const standing = crossings.filter((c) => c.built).map(ground)
  const useful = crossings.filter((c) => c.built || ((openEnds.has(c.roads[0].a) || openEnds.has(c.roads.at(-1)!.b)) && !standing.some((s) => overlap(s, ground(c)))))

  const served = new Set<string>()
  for (const [q, s] of shapes) if (closed.some((c, n) => !isLarge(sites[n]) && overlap(c, s))) served.add(q.block.id)

  /** An airport or port lies outside the streets. It gets its own road to the nearest crossing, and the streets from there to the middle are open. */
  function roadTo(site: Site): Road | null {
    if (!isLarge(site)) return null
    const g = groundOf(site.placed)
    const own = siteShape(g.x, g.z, g.turn, g.w - 4, g.d - 4)
    const nodes = new Map<string, { place: [number, number]; half: number }>()
    for (const road of open) {
      if (road.id.startsWith('way')) continue
      for (const [node, place] of [[road.a, road.points[0]], [road.b, road.points[10]]] as const) nodes.set(node, { place, half: Math.max(road.half, nodes.get(node)?.half ?? 0) })
    }
    const near = [...nodes].map(([node, n]) => ({ node, ...n, d: Math.hypot(n.place[0] - site.gate[0], n.place[1] - site.gate[1]) })).sort((a, b) => a.d - b.d)
    const start = near.slice(0, 60).find(({ place: [x, z] }) => {
      const way = strip([x, z], site.gate, 6)
      if (overlap(way, own) || sites.some((o) => o !== site && overlap(way, o.shape))) return false
      return Array.from({ length: 21 }, (_, k) => k / 20).every((t) => land.height(x + (site.gate[0] - x) * t, z + (site.gate[1] - z) * t) > 1.6)
    })
    if (!start) return null
    for (const r of streetsBetween(open, start.node)) needed.add(r.id)
    const [x, z] = start.place
    const points = Array.from({ length: 11 }, (_, k): [number, number] => [x + ((site.gate[0] - x) * k) / 10, z + ((site.gate[1] - z) * k) / 10])
    return { id: `way:${site.kind}`, a: start.node, b: `gate:${site.kind}`, main: false, central: true, bridge: null, half: V.smallRoad + 1, points, beside: [], ends: [start.half, 0] }
  }

  return { ...lines, radius, roads: [...open, ...roadsTo], blocks, order, sites, rail, crossings: useful, served, needed, shapes, rank }
}

/** Beside a large station its tracks come together on both sides. No houses stand there. */
function throats(station: Placed): Shape[] {
  const level = grownTo(station)
  if (level < 2) return []
  const [w, d] = BUILDS.station.size!
  const [c, s] = [Math.cos(station.turn), Math.sin(station.turn)]
  const rail = d / 2 + STATION_OFF
  const edge = d / 2 + STATION.levels[level - 1].beyond
  return [-1, 1].map((side) =>
    [[w / 2, rail + RAIL_HALF], [w / 2, edge], [w / 2 + throat(level) * 0.8, rail + RAIL_HALF + 3], [w / 2 + throat(level) * 0.8, rail + RAIL_HALF]].map(([a, q]): [number, number] => [station.x + a * side * c + q * s, station.z - a * side * s + q * c]),
  )
}
/** Metres on which the extra tracks of a station come together. */
export const throat = (level: number) => (level < 4 ? 80 : 120)

export function makeSite(placed: Placed): Site {
  const kind = placed.kind as Kind
  const g = groundOf(placed)
  const shape = siteShape(g.x, g.z, g.turn, g.w, g.d)
  // The front of a station is its platform, so people come in at the back.
  const [w, d] = BUILDS[kind].size!
  const base = siteShape(placed.x, placed.z, placed.turn, w, d)
  const [p, q] = kind === 'station' ? [base[0], base[1]] : [base[2], base[3]]
  return { placed, kind, shape, throat: kind === 'station' ? throats(placed) : [], gate: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] }
}

/** The ground of a straight road. */
export function strip(a: [number, number], b: [number, number], half: number): Shape {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [x, z] = [(-(b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half]
  return [[a[0] + x, a[1] + z], [b[0] + x, b[1] + z], [b[0] - x, b[1] - z], [a[0] - x, a[1] - z]]
}

const isLarge = (s: Site) => s.kind === 'airport' || s.kind === 'port'

/** The shortest way from the long roads of the middle to a crossing, on main roads where possible. */
function streetsBetween(roads: Road[], to: string) {
  const next = new Map<string, Road[]>()
  for (const r of roads) for (const n of [r.a, r.b]) next.set(n, [...(next.get(n) ?? []), r])
  const far = new Map([[to, 0]])
  const from = new Map<string, Road>()
  const todo = new Set([to])
  while (todo.size) {
    let node = ''
    for (const n of todo) if (!node || far.get(n)! < far.get(node)!) node = n
    todo.delete(node)
    if (next.get(node)?.some((r) => r.central)) {
      const way: Road[] = []
      while (from.has(node)) {
        const r = from.get(node)!
        way.push(r)
        node = r.a === node ? r.b : r.a
      }
      return way
    }
    for (const r of next.get(node) ?? []) {
      const other = r.a === node ? r.b : r.a
      const d = far.get(node)! + Math.hypot(r.points[10][0] - r.points[0][0], r.points[10][1] - r.points[0][1]) * (r.main ? 1 : 1.6)
      if (d >= (far.get(other) ?? Infinity)) continue
      far.set(other, d)
      from.set(other, r)
      todo.add(other)
    }
  }
  return []
}

/** Leave out roads that cannot be reached from the middle of the city. */
function keepConnected(roads: Road[]) {
  const next = new Map<string, Road[]>()
  for (const r of roads) for (const n of [r.a, r.b]) next.set(n, [...(next.get(n) ?? []), r])
  // Something big may stand right in the middle. Then start as near to it as possible.
  let start = next.has('0,0') ? '0,0' : ''
  if (!start) {
    let best = Infinity
    for (const r of roads) {
      const d = Math.hypot(...r.points[0])
      if (d < best) [best, start] = [d, r.a]
    }
  }
  if (!start) return []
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
  const place = new Map(built.map((q) => [q, plan.rank.get(q)!]))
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
          add(`${block.id}/s${side}`, model, (top.u0 + top.u1) / 2 + (side ? -1.5 : 1.5), (block.v0 + block.v1) / 2, back(side), [top.u1 - top.u0 - walk - 1, block.v1 - block.v0 - 2 * walk], lucky(side + 8))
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
  const near = (r: Road) => r.beside.some((b) => active.has(b) || plan.served.has(b))
  const always = (r: Road) => r.central || r.bridge !== null || plan.needed.has(r.id)
  let shown = plan.roads.filter((r) => r.main || always(r) || near(r))
  for (let before = Infinity; shown.length < before; ) {
    before = shown.length
    const ends = new Map<string, number>()
    for (const r of shown) for (const n of [r.a, r.b]) ends.set(n, (ends.get(n) ?? 0) + 1)
    shown = shown.filter((r) => always(r) || near(r) || (ends.get(r.a)! > 1 && ends.get(r.b)! > 1))
  }
  return new Set(shown.map((r) => r.id))
}

export const carCount = (population: number) => Math.round(clamp(V.cars * (population / 1200) ** 0.42, 4, V.maxCars))
