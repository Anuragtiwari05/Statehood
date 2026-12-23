import { LOCAL } from './balance'
import type { Kind } from './builds'
import type { Relief } from './cityLand'
import { MAIN_U, MAIN_V } from './cityLines'
import { growCity, type Block, type Building, type Growth, type Plan } from './cityPlan'
import type { City } from './game'
import { clamp, hash } from './noise'

/** A part of the city between four main roads, with its own name and score. */
export interface Locality {
  id: string
  name: string
  score: number
  /** What people like and do not like here. */
  good: string[]
  bad: string[]
  blocks: Block[]
  x: number
  z: number
}

const FIRST = ['Purana', 'Naya', 'Gulab', 'Anar', 'Moti', 'Noor', 'Sitara', 'Chandni', 'Shahi', 'Lal', 'Sabz', 'Neela', 'Roshan', 'Aman', 'Mehr', 'Firdaus', 'Khushhal', 'Jannat', 'Barkat', 'Zafar', 'Dilkusha', 'Sadar']
const LAST = ['Bagh', 'Mohalla', 'Ganj', 'Nagar', 'Bazaar', 'Colony', 'Chowk', 'Pura', 'Gali', 'Darwaza']
const EFFECTS = Object.entries(LOCAL.effects) as [Kind, { score: number; reach: number; text: string }][]

export const localityOf = (b: Pick<Block, 'i' | 'j'>) => `${Math.floor(b.i / MAIN_U)},${Math.floor(b.j / MAIN_V)}`

/** All localities, from the middle of the city outwards. */
export function localitiesOf(city: Pick<City, 'placed' | 'seed' | 'population'>, plan: Plan, land: Relief, cityScore: number): Locality[] {
  const groups = new Map<string, Block[]>()
  for (const b of plan.blocks) groups.set(localityOf(b), [...(groups.get(localityOf(b)) ?? []), b])
  const all = [...groups].map(([id, blocks]) => {
    const spots = blocks.map((b) => plan.at((b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2))
    return { id, blocks, x: spots.reduce((s, p) => s + p[0], 0) / spots.length, z: spots.reduce((s, p) => s + p[1], 0) / spots.length }
  })
  all.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) || (a.id < b.id ? -1 : 1))
  const used = new Set<string>()
  const name = (n: number) => {
    if (!n) return 'Purana Shehr'
    for (let k = 0; ; k++) {
      const text = `${FIRST[Math.floor(hash(n, k, city.seed % 9973) * FIRST.length)]} ${LAST[Math.floor(hash(k + 5, n, city.seed % 9973) * LAST.length)]}`
      if (!used.has(text) || k > 60) return used.add(text) && text
    }
  }
  return all.map((l, n) => {
    const notes: [number, string][] = []
    for (const [kind, e] of EFFECTS) {
      const near = Math.min(...city.placed.filter((p) => p.kind === kind && !p.waiting).map((p) => Math.hypot(p.x - l.x, p.z - l.z)))
      if (near < e.reach) notes.push([e.score * (1 - (near / e.reach) * 0.6), e.text])
      else if (kind === 'hospital' && near < Infinity && city.population > LOCAL.farFrom) notes.push([-4, 'The hospital is far.'])
    }
    if (l.blocks.some((b) => b.park)) notes.push([LOCAL.park, 'A park is here.'])
    const wet = [0, 1, 2, 3, 4, 5, 6, 7].some((k) => land.height(l.x + Math.cos((k * Math.PI) / 4) * LOCAL.waterReach, l.z + Math.sin((k * Math.PI) / 4) * LOCAL.waterReach) < 0)
    if (wet) notes.push([LOCAL.water, 'Close to the water.'])
    const out = Math.hypot(l.x, l.z) / plan.radius
    if (out < 0.3) notes.push([LOCAL.middle * (1 - out * 2), 'In the middle of the city.'])
    else if (out > 0.7) notes.push([-LOCAL.edge * out, 'Far from the middle.'])
    const sum = notes.reduce((s, [v]) => s + v, 0) + (hash(n, 3, city.seed % 991) - 0.5) * 4
    notes.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))
    return { ...l, name: name(n), score: Math.round(clamp((cityScore + sum) / 100) * 100), good: notes.filter(([v]) => v > 0).map(([, t]) => t), bad: notes.filter(([v]) => v < 0).map(([, t]) => t) }
  })
}

/** A house or tower that is being built now. */
export interface BuildingSite {
  building: Building
  /** 1 is the first floor, LOCAL.steps.length is nearly done. */
  stage: number
}
export type LivingCity = Growth & { sites: BuildingSite[] }

const partOf = (id: string) => id.split(':')[0]
/**
 * The city of today, with the next buildings under construction: what a slightly bigger city would have.
 * Houses on such ground are taken down first.
 */
export function withSites(plan: Plan, population: number, seed: number, growing: boolean, most: number): LivingCity {
  const now = growCity(plan, population, seed)
  if (!growing || most < 1) return { ...now, sites: [] }
  const have = new Set(now.buildings.map((b) => b.id))
  const sites = new Map<string, BuildingSite>()
  LOCAL.steps.forEach((more, n) => {
    const later = growCity(plan, population * (1 + more), seed)
    for (const b of later.buildings) if (!have.has(b.id) && !sites.has(b.id)) sites.set(b.id, { building: b, stage: LOCAL.steps.length - n })
  })
  // One long house can wait for another step of its block, but two never stand on the same ground.
  const chosen: BuildingSite[] = []
  // Large buildings are worth more to look at, and one that is nearly done does not go away again.
  const order = (s: BuildingSite) => hash(s.building.x, s.building.z) - s.stage * 0.12 - (s.building.model.startsWith('house') ? 0 : 0.6)
  for (const s of [...sites.values()].sort((a, b) => order(a) - order(b))) {
    if (chosen.length >= most) break
    if (!chosen.some((o) => clash(partOf(o.building.id), partOf(s.building.id)))) chosen.push(s)
  }
  if (!chosen.length) return { ...now, sites: [] }
  const taken = chosen.map((s) => partOf(s.building.id))
  const buildings = now.buildings.filter((b) => !taken.some((t) => clash(t, partOf(b.id))))
  const standing = buildings.map((b) => partOf(b.id))
  const ground: Growth['ground'] = new Map(now.ground)
  for (const block of plan.blocks) {
    for (const q of block.quarters) {
      const key = `${block.id}/${q?.n}`
      if (q && taken.some((t) => clash(t, key)) && !standing.some((t) => clash(t, key))) ground.set(q, 'earth')
    }
  }
  const roads = new Set(now.roads)
  const blocks = new Set(taken.map((t) => t.split('/')[0]))
  for (const r of plan.roads) if (r.beside.some((b) => blocks.has(b))) roads.add(r.id)
  return {
    roads,
    ground,
    buildings,
    trees: now.trees.filter((t) => !chosen.some((s) => Math.hypot(s.building.x - t.x, s.building.z - t.z) < 24)),
    sites: chosen,
  }
}

/** Which quarters of its block a building stands on: the whole block, a half, a row, or one quarter. */
function quartersOf(part: string) {
  const [block, own] = part.split('/')
  if (own === undefined) return { block, on: [0, 1, 2, 3], third: null }
  if (own.startsWith('r')) return { block, on: own === 'r0' ? [0, 1] : [2, 3], third: null }
  if (own.startsWith('s')) return { block, on: own === 's0' ? [0, 2] : [1, 3], third: null }
  const [q, third] = own.split('.')
  return { block, on: [Number(q)], third: third ?? null }
}
/** Two buildings that cannot stand at the same time. */
function clash(a: string, b: string) {
  const [p, q] = [quartersOf(a), quartersOf(b)]
  if (p.block !== q.block || !p.on.some((n) => q.on.includes(n))) return false
  return p.third === null || q.third === null || p.third === q.third
}

/** Houses that stand empty after people left. The worst localities empty first. */
export function emptyHouses(buildings: Building[], localities: Locality[], share: number): Set<string> {
  const empty = new Set<string>()
  if (share <= 0.01 || !buildings.length) return empty
  const score = new Map(localities.flatMap((l) => l.blocks.map((b) => [b.id, l.score] as const)))
  const rank = (b: Building) => (score.get(b.id.split(/[/:]/)[0]) ?? 50) + hash(b.x, b.z, 7) * 14
  const row = buildings.map((b) => ({ b, r: rank(b) })).sort((a, b) => a.r - b.r)
  for (const { b } of row.slice(0, Math.round(Math.min(LOCAL.mostEmpty, share) * buildings.length))) empty.add(b.id)
  return empty
}
