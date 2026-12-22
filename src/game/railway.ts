import { CITY, CITY_VIEW, RAILWAY } from './balance'
import { cityLines, readLine } from './cityLines'
import { COUNTRIES, insideRegion } from './countries'
import type { City, Game } from './game'
import { remember } from './gov'
import { coastDistance, forest, LAKE, landHeight, riverDistance } from './land'
import { makePath } from './path'

/** A line on the country map between two cities that both have a station. */
export interface Railway {
  id: number
  /** Cities at both ends. */
  a: number
  b: number
  /** The way over the map, from a to b. */
  points: [number, number][]
  paid: number
  day: number
}

export type Terrain = 'plain' | 'forest' | 'hill' | 'mountain' | 'bridge'
type Ground = Terrain | 'water' | 'abroad'

export const hasStation = (city: Pick<City, 'placed'>) => city.placed.some((p) => p.kind === 'station')

/** What the tracks have to cross at a place on the map. */
export function groundAt(x: number, z: number): Ground {
  const coast = coastDistance(x, z)
  if (coast < 0.1 || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.radius * 1.05) return 'water'
  if (insideRegion(COUNTRIES, 0, x, z) < 0.05) return 'abroad'
  if (riverDistance(x, z) < RAILWAY.riverHalf) return 'bridge'
  const h = landHeight(x, z, coast)
  if (h > CITY.mountainHeight) return 'mountain'
  if (h > RAILWAY.hillHeight) return 'hill'
  return forest(x, z, h) > 0.5 ? 'forest' : 'plain'
}

const known = new Map<number, Ground>()
/** The same on a fixed grid of half units, remembered. */
function gridGround(i: number, j: number) {
  const key = (i + 500) * 1000 + j + 500
  let g = known.get(key)
  if (!g) known.set(key, (g = groundAt(i / 2, j / 2)))
  return g
}

export interface RouteCheck {
  ok: boolean
  /** Why not, in words for the player. */
  text: string
  /** Length in map units, and how much of it lies on each kind of ground. */
  length: number
  parts: Record<Terrain, number>
  bridges: number
  cost: number
  upkeep: number
}

const STEP = 0.2

/** Walk along a route and add up what it costs. */
export function checkRoute(points: [number, number][]): RouteCheck {
  const parts: Record<Terrain, number> = { plain: 0, forest: 0, hill: 0, mountain: 0, bridge: 0 }
  let [length, bridges, text, before] = [0, 0, '', '' as Ground | '']
  for (let n = 1; n < points.length; n++) {
    const [a, b] = [points[n - 1], points[n]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const steps = Math.max(1, Math.round(l / STEP))
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps
      const ground = groundAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
      if (ground === 'water') text ||= 'The line runs through water. Go around it.'
      else if (ground === 'abroad') text ||= 'The line leaves your country.'
      else {
        parts[ground] += l / steps
        if (ground === 'bridge' && before !== 'bridge') bridges++
      }
      before = ground
    }
    length += l
  }
  // Even a small river needs a whole bridge.
  parts.bridge = Math.max(parts.bridge, bridges)
  const add = (prices: Record<Terrain, number>) => (Object.keys(parts) as Terrain[]).reduce((sum, k) => sum + parts[k] * prices[k], 0)
  return { ok: !text, text, length, parts, bridges, cost: Math.round(add(RAILWAY.cost) / 5) * 5, upkeep: add(RAILWAY.upkeep) }
}

/** Where the tracks of a city cross its middle, and where they leave it on both sides, in map units. */
function tracks(city: City) {
  const rail = city.placed.find((p) => p.kind === 'rail')
  const lines = cityLines(city)
  const { along, n } = readLine(rail?.line ?? 'v0')
  const off = n * (along ? CITY_VIEW.blockShort : CITY_VIEW.blockLong)
  const place = (s: number): [number, number] => {
    const [x, z] = along ? lines.at(s, off) : lines.at(off, s)
    return [city.x + x / CITY_VIEW.metresPerUnit, city.z + z / CITY_VIEW.metresPerUnit]
  }
  const reach = city.radius * CITY_VIEW.metresPerUnit
  // Near the sea the tracks stop on the last dry ground.
  const ends = [-1, 1].flatMap((side) => {
    let far = 0
    for (let k = 1; k <= 12 && dry(place((side * reach * k) / 12)); k++) far = k
    return far > 3 ? [place((side * reach * far) / 12)] : []
  })
  return { middle: place(0), ends }
}

const dry = ([x, z]: [number, number]) => !['water', 'abroad'].includes(groundAt(x, z))

/** The side on which the line leaves the city: the one that looks at the other city. */
function gate(city: City, x: number, z: number): [number, number][] {
  const { middle, ends } = tracks(city)
  const end = ends.sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z))[0]
  return end ? [middle, end] : [middle]
}

const smooth = (corners: [number, number][]): [number, number][] => makePath(corners, false, 0.5).points.map((p) => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100])

/** The cheapest way between two cities, or null when there is none on dry land inside the country. */
export function bestRoute(cities: City[], from: City, to: City): [number, number][] | null {
  const [start, goal] = [gate(from, to.x, to.z), gate(to, from.x, from.z)]
  const [s, g] = [start.at(-1)!, goal.at(-1)!]
  // Whole map units are fine enough. The half steps between them are checked too, so that no river is missed.
  const key = (i: number, j: number) => (i + 200) * 1000 + j + 200
  const [si, sj, gi, gj] = [s[0], s[1], g[0], g[1]].map(Math.round)
  const others = cities.filter((c) => c.id !== from.id && c.id !== to.id)
  const price = (ground: Ground) => (ground === 'water' || ground === 'abroad' ? Infinity : RAILWAY.cost[ground])
  const at = (i2: number, j2: number) => price(gridGround(i2, j2)) + (others.some((c) => Math.hypot(c.x - i2 / 2, c.z - j2 / 2) < c.radius + 0.4) ? RAILWAY.throughCity : 0)
  const best = new Map([[key(si, sj), 0]])
  const back = new Map<number, [number, number]>()
  const heap: [number, number, number][] = []
  const push = (e: [number, number, number]) => {
    let n = heap.push(e) - 1
    while (n && heap[(n - 1) >> 1][0] > heap[n][0]) {
      const up = (n - 1) >> 1
      ;[heap[n], heap[up]] = [heap[up], heap[n]]
      n = up
    }
  }
  const pop = () => {
    const first = heap[0]
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      for (let n = 0; ; ) {
        let low = n
        for (const c of [2 * n + 1, 2 * n + 2]) if (c < heap.length && heap[c][0] < heap[low][0]) low = c
        if (low === n) break
        ;[heap[n], heap[low]] = [heap[low], heap[n]]
        n = low
      }
    }
    return first
  }
  push([0, si, sj])
  const done = new Set<number>()
  while (heap.length) {
    const [, i, j] = pop()
    const here = key(i, j)
    if (done.has(here)) continue
    done.add(here)
    if (i === gi && j === gj) break
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue
        const [ni, nj] = [i + a, j + b]
        const near = (Math.abs(ni - si) < 2 && Math.abs(nj - sj) < 2) || (Math.abs(ni - gi) < 2 && Math.abs(nj - gj) < 2)
        let each = (at(2 * i + a, 2 * j + b) + at(2 * ni, 2 * nj)) / 2
        // The first and last step may touch the edge of water that a city stands beside.
        if (each === Infinity && near) each = 400
        if (each === Infinity) continue
        const cost = best.get(here)! + each * Math.hypot(a, b)
        const k = key(ni, nj)
        if (cost >= (best.get(k) ?? Infinity)) continue
        best.set(k, cost)
        back.set(k, [i, j])
        push([cost + Math.hypot(gi - ni, gj - nj) * RAILWAY.cost.plain, ni, nj])
      }
    }
  }
  if (!best.has(key(gi, gj))) return null
  const way: [number, number][] = []
  for (let p: [number, number] | undefined = [gi, gj]; p; p = back.get(key(p[0], p[1]))) way.unshift(p)
  const inner = way.slice(1, -1)
  // Fewer corners look like a real railway. Keep more of them when the smooth line would touch water.
  const tries = [0.75, 0.45, 0.2].map((slack) => smooth([...start, ...thin([s, ...inner, g], slack).slice(1, -1), ...goal.slice().reverse()]))
  return tries.find((t) => checkRoute(t).ok) ?? tries[2]
}

/** A line drawn by hand, made smooth and tied to the tracks of both cities. */
export function drawnRoute(from: City, to: City, drawn: [number, number][]): [number, number][] {
  const outside = drawn.filter(([x, z]) => Math.hypot(x - from.x, z - from.z) > from.radius * 1.15 && Math.hypot(x - to.x, z - to.z) > to.radius * 1.15)
  let line = outside
  for (let n = 0; n < 2; n++) line = line.map((p, i) => (i && i < line.length - 1 ? [(line[i - 1][0] + p[0] * 2 + line[i + 1][0]) / 4, (line[i - 1][1] + p[1] * 2 + line[i + 1][1]) / 4] : p))
  const corners = line.length > 2 ? thin(line, 0.3) : line
  const first: [number, number] = corners[0] ?? [to.x, to.z]
  const last: [number, number] = corners.at(-1) ?? [from.x, from.z]
  return smooth([...gate(from, ...first), ...corners, ...gate(to, ...last).reverse()])
}

/** Leave out points that lie almost on a straight line (Douglas-Peucker). */
function thin(line: [number, number][], slack: number): [number, number][] {
  if (line.length < 3) return line
  const [a, b] = [line[0], line.at(-1)!]
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  let [far, at] = [0, 0]
  line.forEach((p, n) => {
    const d = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l
    if (d > far) [far, at] = [d, n]
  })
  return far <= slack ? [a, b] : [...thin(line.slice(0, at + 1), slack).slice(0, -1), ...thin(line.slice(at), slack)]
}

// Money

export interface LineMoney {
  passengers: number
  tickets: number
  freight: number
  upkeep: number
  profit: number
}

const has = (c: City, kind: string) => c.placed.some((p) => p.kind === kind)

/** What a line brings in one day. */
export function lineMoney(a: City, b: City, length: number, upkeep: number): LineMoney {
  const passengers = (RAILWAY.passengers * Math.sqrt(a.population * b.population)) / (1 + length / RAILWAY.farAway)
  const tickets = passengers * RAILWAY.ticket
  const freight = (has(a, 'factory') && has(b, 'port')) || (has(b, 'factory') && has(a, 'port')) ? RAILWAY.freight : 0
  return { passengers, tickets, freight, upkeep, profit: tickets + freight - upkeep }
}

const checked = new WeakMap<Railway, RouteCheck>()
export const railwayRoute = (r: Railway) => {
  let c = checked.get(r)
  if (!c) checked.set(r, (c = checkRoute(r.points)))
  return c
}

export function railwayMoney(game: Pick<Game, 'cities'>, r: Railway): LineMoney {
  const [a, b] = [r.a, r.b].map((id) => game.cities.find((c) => c.id === id)!)
  const { length, upkeep } = railwayRoute(r)
  return lineMoney(a, b, length, upkeep)
}

/** Passengers in one day on all lines of a city. */
export const cityPassengers = (game: Pick<Game, 'cities' | 'railways'>, id: number) =>
  game.railways.filter((r) => r.a === id || r.b === id).reduce((sum, r) => sum + railwayMoney(game, r).passengers, 0)

// Building and closing

/** The cities that are joined to this one, and in which direction their line leaves. */
export const cityLinks = (game: Pick<Game, 'cities' | 'railways'>, id: number) =>
  game.railways
    .filter((r) => r.a === id || r.b === id)
    .map((r) => {
      const [here, there] = [id, r.a === id ? r.b : r.a].map((n) => game.cities.find((c) => c.id === n)!)
      return { name: there.name, x: there.x - here.x, z: there.z - here.z }
    })

export const lineBetween = (railways: Railway[], a: number, b: number) => railways.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))

/** Why these two cities cannot be joined, or an empty text. */
export function whyNoLine(game: Pick<Game, 'cities' | 'railways'>, a: number, b: number) {
  const [from, to] = [a, b].map((id) => game.cities.find((c) => c.id === id))
  if (!from || !to || a === b) return 'Choose another city.'
  for (const c of [from, to]) if (!hasStation(c)) return `${c.name} has no station yet.`
  if (lineBetween(game.railways, a, b)) return `${from.name} and ${to.name} are joined already.`
  return ''
}

export function buildRailway(game: Game, a: number, b: number, points: [number, number][]): Game | null {
  const check = checkRoute(points)
  if (whyNoLine(game, a, b) || !check.ok || check.cost > game.money) return null
  const line: Railway = { id: game.nextId, a, b, points, paid: check.cost, day: game.day }
  const names = [a, b].map((id) => game.cities.find((c) => c.id === id)!.name)
  return remember({ ...game, money: game.money - check.cost, railways: [...game.railways, line], nextId: game.nextId + 1 }, `The railway joins ${names[0]} and ${names[1]}.`, true)
}

export function closeRailway(game: Game, id: number): Game | null {
  const line = game.railways.find((r) => r.id === id)
  if (!line) return null
  return { ...game, money: game.money + Math.round(line.paid * RAILWAY.refund), railways: game.railways.filter((r) => r !== line) }
}

/** Cities that a train can reach from here, also with changing trains. */
export function reachableByRail(railways: Pick<Railway, 'a' | 'b'>[], from: number) {
  const seen = new Set([from])
  for (const id of seen) for (const r of railways) if (r.a === id || r.b === id) seen.add(r.a === id ? r.b : r.a)
  return seen
}

/** After a new railway bridge, lines of this city may leave on the other side. They move there when that is much shorter. */
export function shorterLines(game: Game, id: number): Game {
  const long = (points: [number, number][]) => points.reduce((sum, p, n) => (n ? sum + Math.hypot(p[0] - points[n - 1][0], p[1] - points[n - 1][1]) : 0), 0)
  let changed = false
  const railways = game.railways.map((r) => {
    if (r.a !== id && r.b !== id) return r
    const [a, b] = [r.a, r.b].map((c) => game.cities.find((o) => o.id === c)!)
    const points = bestRoute(game.cities, a, b)
    if (!points || long(points) > long(r.points) * 0.93) return r
    changed = true
    return { ...r, points }
  })
  return changed ? { ...game, railways } : game
}
