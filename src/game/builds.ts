import { AIRPORT, ARMY_BASE, BUILD, PLACING, SCORE, SERVICE, STATION, UPGRADE, type BuildNumbers } from './balance'
import type { Placed } from './game'
import { strength } from './works'

export type Kind = keyof typeof BUILD
export type Group = 'services' | 'transport' | 'bridges' | 'government'
export type Service = keyof typeof SERVICE.price

export interface BuildInfo {
  name: string
  group: Group
  about: string
  /** Width along the street and depth of its ground, in metres. Lines and bridges have none. */
  size?: [number, number]
}

export const BUILDS: Record<Kind, BuildInfo> = {
  power: { name: 'Power station', group: 'services', about: 'Light and power for homes and shops.', size: [130, 62] },
  water: { name: 'Waterworks', group: 'services', about: 'Clean water for everyone.', size: [128, 60] },
  hospital: { name: 'Hospital', group: 'services', about: 'Fewer people die, and more children are born.', size: [104, 56] },
  school: { name: 'School', group: 'services', about: 'Families stay where their children can learn.', size: [84, 70] },
  police: { name: 'Police station', group: 'services', about: 'Keeps the streets safe.', size: [46, 54] },
  cleaning: { name: 'Cleaning depot', group: 'services', about: 'Trucks that keep the streets clean.', size: [66, 50] },
  factory: { name: 'Factory', group: 'services', about: 'Work for people who find none. Its goods bring money.', size: [84, 82] },
  army: { name: 'Army base', group: 'services', about: 'Trains soldiers. Defence HQ leads them.', size: [150, 78] },
  rail: { name: 'Railway line', group: 'transport', about: 'Tracks through the city. The station needs them.' },
  station: { name: 'Railway station', group: 'transport', about: 'Two cities with a station can be joined by rail. Each platform is for one line.', size: [104, 40] },
  airport: { name: 'Airport', group: 'transport', about: 'Runway, terminal and tower. Visitors bring money.', size: [560, 170] },
  port: { name: 'Port', group: 'transport', about: 'Ships and cranes. Trade brings money every day.', size: [260, 100] },
  rail_bridge: { name: 'Railway bridge', group: 'bridges', about: 'Steel. Takes your railway line over the river.' },
  bridge_beam: { name: 'Normal bridge', group: 'bridges', about: 'Plain concrete, and the cheapest.' },
  bridge_arch: { name: 'Stone arch bridge', group: 'bridges', about: 'Old style. A few visitors come to see it.' },
  bridge_truss: { name: 'Steel bridge', group: 'bridges', about: 'A strong steel frame over the road.' },
  bridge_cable: { name: 'Cable bridge', group: 'bridges', about: 'One tall mast holds it. Many visitors.' },
  bridge_susp: { name: 'Suspension bridge', group: 'bridges', about: 'Two towers and long cables. The most visitors.' },
  parliament: { name: 'Parliament', group: 'government', about: 'Bring bills and win the vote.', size: [138, 74] },
  office: { name: "PM's office", group: 'government', about: 'Read what people ask for, your promises and the history book.', size: [98, 70] },
  bank: { name: 'Central bank', group: 'government', about: 'Set the interest rate, borrow or print money.', size: [66, 72] },
  finance: { name: 'Finance ministry', group: 'government', about: 'Budget day, once a year. Repairs for the whole country.', size: [60, 42] },
  revenue: { name: 'Revenue office', group: 'government', about: 'Set the tax and see where money comes from.', size: [90, 42] },
  court: { name: 'Supreme court', group: 'government', about: 'Stops unfair bills.', size: [62, 50] },
  defence: { name: 'Defence HQ', group: 'government', about: 'Your soldiers, and the tension at the borders.', size: [80, 74] },
}
export const KINDS = Object.keys(BUILDS) as Kind[]
export const isKind = (kind: string): kind is Kind => kind in BUILDS
/** A bridge for a road. The railway has its own. */
export const isBridge = (kind: string) => kind.startsWith('bridge_')
export const isService = (kind: string): kind is Service => kind in SERVICE.price
export const SERVICES = Object.keys(SERVICE.price) as Service[]
export const numbers = (kind: string): BuildNumbers => (isKind(kind) ? BUILD[kind] : { cost: 0, upkeep: 0 })

export interface Effects {
  upkeep: number
  income: number
  /** Money from factory goods. */
  goods: number
  perPerson: number
  tax: number
  jobs: number
  transport: number
  safety: number
  /** People that each service can look after. */
  serves: Record<Service, number>
}

/** People that a service of this size can look after. Size 0 is not built. */
export const serves = (kind: Service, size: number) => Math.max(size ? SERVICE.serves[size - 1] : 0, kind === 'factory' ? 0 : SERVICE.small[kind])
export const sizeOf = (placed: Pick<Placed, 'size'>) => placed.size ?? 1
export const serviceCost = (kind: Service, size: number) => Math.round((SERVICE.cost[size - 1] * SERVICE.price[kind]) / 10) * 10
export const serviceUpkeep = (kind: Service, size: number) => SERVICE.serves[size - 1] * SERVICE.upkeep * SERVICE.price[kind]
/** Soldiers that all army bases in these cities can train. */
export const trainedSoldiers = (cities: { placed: Placed[] }[]) => cities.reduce((n, c) => n + c.placed.reduce((s, p) => s + (p.kind === 'army' ? ARMY_BASE.soldiers[sizeOf(p) - 1] : 0), 0), 0)
export const sizesOf = (kind: string) => (kind === 'army' ? ARMY_BASE.cost.length : isService(kind) ? SERVICE.serves.length : 1)
/** The price of making a service or an army base one size bigger, or null when it cannot grow any more. */
export const biggerCost = (placed: Placed) => (placed.kind === 'army' ? ARMY_BASE.cost[sizeOf(placed)] ?? null : isService(placed.kind) && sizeOf(placed) < SERVICE.serves.length ? serviceCost(placed.kind, sizeOf(placed) + 1) : null)

// Stations and airports grow in levels, and that takes time.

export type Stop = 'station' | 'airport'
export const isStop = (kind: string): kind is Stop => kind === 'station' || kind === 'airport'
export const levelsOf = (kind: Stop): readonly (BuildNumbers & { days: number })[] => (kind === 'station' ? STATION.levels : AIRPORT.levels)
/** The largest level that has ground here already. Work on the next level needs its ground from the first day. */
export const grownTo = (p: Pick<Placed, 'size' | 'upgrade'>) => Math.max(sizeOf(p), p.upgrade?.size ?? 1)

/** The numbers of a building at its size. */
export function numbersOf(p: Pick<Placed, 'kind' | 'size'>): BuildNumbers {
  if (p.kind === 'army') return { ...BUILD.army, upkeep: ARMY_BASE.upkeep[sizeOf(p) - 1], safety: ARMY_BASE.safety[sizeOf(p) - 1] }
  return isStop(p.kind) ? levelsOf(p.kind)[sizeOf(p) - 1] : numbers(p.kind)
}

/** Share of its normal money that a place earns now. */
export const earning = (p: Pick<Placed, 'upgrade'>) => (p.upgrade ? 1 - UPGRADE.less : 1)

/** The piece of ground of a building: its middle, width and depth. A station also takes ground on the other side of its tracks. */
export function groundOf(p: Pick<Placed, 'kind' | 'x' | 'z' | 'turn' | 'size' | 'upgrade'>) {
  const [w, d] = BUILDS[p.kind as Kind].size!
  const level = grownTo(p) - 1
  const front = p.kind === 'station' ? STATION.levels[level].beyond : 0
  const [behind, right] = p.kind === 'airport' ? [AIRPORT.levels[level].behind, AIRPORT.levels[level].right] : [0, 0]
  const [a, b] = [right / 2, (front - behind) / 2]
  const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)]
  return { x: p.x + a * c + b * s, z: p.z - a * s + b * c, turn: p.turn, w: w + right, d: d + front + behind }
}

const known = new WeakMap<Placed[], Effects>()
/** Everything that the buildings of the player do for one city. */
export function effects(placed: Placed[]): Effects {
  let all = known.get(placed)
  if (all) return all
  all = { upkeep: 0, income: 0, goods: 0, perPerson: 0, tax: 0, jobs: 0, transport: 0, safety: 0, serves: Object.fromEntries(SERVICES.map((k) => [k, serves(k, 0)])) as Record<Service, number> }
  let bridges = 0
  for (const p of placed) {
    if (isService(p.kind)) {
      all.serves[p.kind] = Math.max(serves(p.kind, 0), serves(p.kind, sizeOf(p)) * strength(p.worn))
      all.upkeep += serviceUpkeep(p.kind, sizeOf(p))
      if (p.kind === 'factory') all.goods += SERVICE.serves[sizeOf(p) - 1] * SERVICE.goods * strength(p.worn)
      continue
    }
    const n = numbersOf(p)
    // Worn out buildings do only a part of their work.
    const s = strength(p.worn)
    all.upkeep += n.upkeep
    all.income += (n.income ?? 0) * s * earning(p)
    all.perPerson += (n.perPerson ?? 0) * s * earning(p)
    all.tax += (n.tax ?? 0) * s
    all.jobs += (n.jobs ?? 0) * s
    all.safety += (n.safety ?? 0) * s
    if (!isBridge(p.kind) || ++bridges <= SCORE.mostBridges) all.transport += (n.transport ?? 0) * s
  }
  known.set(placed, all)
  return all
}

export function buildCost(kind: Kind, length = 0, moved = 0, narrow = false) {
  const n = numbers(kind)
  return Math.round((n.cost + (n.perMetre ?? 0) * length * (narrow ? PLACING.narrowBridge : 1) + moved * PLACING.perMovedBuilding) / 5) * 5
}

/** Why this cannot be built in this city at all, or an empty text. */
export function whyNot(kind: Kind, city: { capital: boolean; placed: Placed[] }) {
  const has = (k: string) => city.placed.some((p) => p.kind === k)
  if (BUILDS[kind].group === 'government' && !city.capital) return 'Only in the capital.'
  if (!isBridge(kind) && kind !== 'rail_bridge' && has(kind)) return 'Already built here.'
  if ((kind === 'station' || kind === 'rail_bridge') && !has('rail')) return 'Build a railway line first.'
  return ''
}
