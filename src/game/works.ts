import { PLACING, SERVICE, WEAR, WORKS } from './balance'
import { sizeOf } from './builds'
import { COUNTRIES, insideRegion } from './countries'
import type { City, Game } from './game'
import { coastDistance, forest, landHeight, riverDistance } from './land'
import { clamp, smoothstep } from './noise'
import { watered } from './river'

export type Raw = 'coal' | 'iron' | 'oil'
export type WorkKind = 'farm' | Raw

/** A farm, mine or oil well on the country map. */
export interface Work {
  id: number
  kind: WorkKind
  x: number
  z: number
  size: number
  paid: number
  /** 0 is new, 1 is worn out. */
  worn: number
}

export const WORK_NAMES: Record<WorkKind, string> = { farm: 'Farm', coal: 'Coal mine', iron: 'Iron mine', oil: 'Oil well' }
export const RAW: Raw[] = ['coal', 'iron', 'oil']
export const isRaw = (kind: string): kind is Raw => (RAW as string[]).includes(kind)

/** Where coal, iron and oil lie under the player's land. There is only one place with oil. */
export const DEPOSITS: { kind: Raw; x: number; z: number }[] = [
  { kind: 'coal', x: -21, z: -8.6 },
  { kind: 'coal', x: 9, z: -9.5 },
  { kind: 'iron', x: -13, z: -8.6 },
  { kind: 'iron', x: 15.4, z: 9.4 },
  { kind: 'oil', x: -21.5, z: 16.5 },
]

/** How well things grow here: best on flat open land beside a river. */
export function farmLand(x: number, z: number) {
  const height = landHeight(x, z)
  const river = 1 - smoothstep(0.6, 6, riverDistance(x, z))
  return clamp(0.85 + river * 0.55 - smoothstep(0.9, 2, height) * 0.5 - forest(x, z, height) * 0.25, ...(WORKS.land as [number, number]))
}

export const strength = (worn = 0) => (worn <= WEAR.fine ? 1 : 1 - ((worn - WEAR.fine) / (1 - WEAR.fine)) * (1 - WEAR.worst))

const land = new WeakMap<Work, number>()
/** People that it feeds, or people in factories that it keeps busy. */
export function gives(w: Work) {
  let all = land.get(w)
  if (all === undefined) land.set(w, (all = WORKS.gives[w.size - 1] * strength(w.worn) * (w.kind === 'farm' ? farmLand(w.x, w.z) : 1)))
  return all
}
export const workUpkeep = (w: Pick<Work, 'kind' | 'size'>) => WORKS.gives[w.size - 1] * WORKS.upkeep[w.kind]
export const workCost = (kind: WorkKind, size = 1) => WORKS.cost[kind][size - 1] ?? null

/** Coal, iron or oil under this place. */
export const depositAt = (x: number, z: number, room = WORKS.near) => DEPOSITS.find((d) => Math.hypot(d.x - x, d.z - z) < room)

export type WorkCheck = { ok: true } | { ok: false; reason: string }
const no = (reason: string): WorkCheck => ({ ok: false, reason })

/** Can a farm or mine stand here? Mines stand right on their coal, iron or oil. */
export function checkWork(game: Pick<Game, 'cities' | 'works'>, kind: WorkKind, x: number, z: number): WorkCheck {
  if (insideRegion(COUNTRIES, 0, x, z) < 0.5) return no('This is not your land.')
  if (coastDistance(x, z) < 0.6) return no('This is too close to the sea.')
  if (riverDistance(x, z) < 0.45) return no('This is in the river.')
  if (kind === 'farm' && landHeight(x, z) > 1.7) return no('The ground is too steep for a farm.')
  if (game.works.some((w) => Math.hypot(w.x - x, w.z - z) < WORKS.gap)) return no('Too close to another farm or mine.')
  if (kind === 'farm' && depositAt(x, z)) return no(`Keep this place free. There is ${depositAt(x, z)!.kind} in the ground.`)
  for (const c of game.cities) if (Math.hypot(c.x - x, c.z - z) < c.radius + 0.7) return no(`Too close to ${c.name}.`)
  return { ok: true }
}

export function buildWork(game: Game, kind: WorkKind, x: number, z: number): Game | null {
  const spot = kind === 'farm' ? { x, z } : DEPOSITS.find((d) => d.kind === kind && Math.hypot(d.x - x, d.z - z) < WORKS.near)
  const cost = workCost(kind)!
  if (!spot || cost > game.money || !checkWork(game, kind, spot.x, spot.z).ok) return null
  const work: Work = { id: game.nextId, kind, x: spot.x, z: spot.z, size: 1, paid: cost, worn: 0 }
  return { ...game, money: game.money - cost, works: [...game.works, work], nextId: game.nextId + 1 }
}

export function growWork(game: Game, id: number): Game | null {
  const work = game.works.find((w) => w.id === id)
  const cost = work && workCost(work.kind, work.size + 1)
  if (!work || !cost || cost > game.money) return null
  return { ...game, money: game.money - cost, works: game.works.map((w) => (w === work ? { ...w, size: w.size + 1, paid: w.paid + cost } : w)) }
}

/** Take it away and get a part of the money back. */
export function removeWork(game: Game, id: number): Game | null {
  const work = game.works.find((w) => w.id === id)
  return work ? { ...game, money: game.money + Math.round(work.paid * PLACING.refund), works: game.works.filter((w) => w !== work) } : null
}

export interface Supply {
  /** People in cities who need food, and people who can be fed. */
  eat: number
  food: number
  /** The part of it that comes from farms. */
  farms: number
  /** People who work in factories, and for how many there is coal, iron and oil. */
  need: number
  raw: Record<Raw, number>
  /** 0 when factories buy everything abroad, 1 when all of it is their own. */
  share: number
}

/** more: share of extra food that a law brings. */
export function supply(game: Pick<Game, 'cities' | 'villages' | 'works'> & Partial<Pick<Game, 'world' | 'day'>>, more = 1): Supply {
  const { cities, villages, works } = game
  const sum = (kind: WorkKind) => works.reduce((s, w) => s + (w.kind === kind ? gives(w) * (kind === 'farm' ? watered(w, game) : 1) : 0), 0)
  const farms = sum('farm') * more
  const need = cities.reduce((s, c) => s + factoryPeople(c), 0)
  const raw = { coal: sum('coal'), iron: sum('iron'), oil: sum('oil') }
  return {
    eat: cities.reduce((s, c) => s + c.population, 0),
    food: villages * WORKS.villageFood * more + farms,
    farms,
    need,
    raw,
    share: need ? RAW.reduce((s, k) => s + Math.min(1, raw[k] / need), 0) / RAW.length : 0,
  }
}

const factorySize = new WeakMap<City['placed'], number>()
function factoryPeople({ placed }: City) {
  let all = factorySize.get(placed)
  if (all === undefined) {
    all = 0
    for (const p of placed) if (p.kind === 'factory') all += SERVICE.serves[sizeOf(p) - 1]
    factorySize.set(placed, all)
  }
  return all
}
