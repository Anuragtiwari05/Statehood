import { BUILD, PLACING, SCORE, SERVICE, type BuildNumbers } from './balance'
import type { Placed } from './game'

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
  rail: { name: 'Railway line', group: 'transport', about: 'Tracks through the city. The station needs them.' },
  station: { name: 'Railway station', group: 'transport', about: 'Two cities with a station can be joined by rail.', size: [104, 40] },
  airport: { name: 'Airport', group: 'transport', about: 'Runway, terminal and tower. Visitors bring money.', size: [560, 170] },
  port: { name: 'Port', group: 'transport', about: 'Ships and cranes. Trade brings money every day.', size: [260, 100] },
  bridge_beam: { name: 'Normal bridge', group: 'bridges', about: 'Plain concrete, and the cheapest.' },
  bridge_arch: { name: 'Stone arch bridge', group: 'bridges', about: 'Old style. A few visitors come to see it.' },
  bridge_truss: { name: 'Steel bridge', group: 'bridges', about: 'A strong steel frame over the road.' },
  bridge_cable: { name: 'Cable bridge', group: 'bridges', about: 'One tall mast holds it. Many visitors.' },
  bridge_susp: { name: 'Suspension bridge', group: 'bridges', about: 'Two towers and long cables. The most visitors.' },
  parliament: { name: 'Parliament', group: 'government', about: 'Later you bring your bills here.', size: [138, 74] },
  office: { name: "PM's office", group: 'government', about: 'Later you read demands and news here.', size: [98, 70] },
  bank: { name: 'Central bank', group: 'government', about: 'Later you set the interest rate here.', size: [66, 72] },
  finance: { name: 'Finance ministry', group: 'government', about: 'Later you plan the budget here.', size: [60, 42] },
  revenue: { name: 'Revenue office', group: 'government', about: 'Collects more tax in the capital.', size: [90, 42] },
  court: { name: 'Supreme court', group: 'government', about: 'Later it can block an unfair bill.', size: [62, 50] },
  defence: { name: 'Defence HQ', group: 'government', about: 'Later you lead the army from here.', size: [80, 74] },
}
export const KINDS = Object.keys(BUILDS) as Kind[]
export const isKind = (kind: string): kind is Kind => kind in BUILDS
export const isBridge = (kind: string) => kind.startsWith('bridge_')
export const isService = (kind: string): kind is Service => kind in SERVICE.price
export const SERVICES = Object.keys(SERVICE.price) as Service[]
export const numbers = (kind: string): BuildNumbers => (isKind(kind) ? BUILD[kind] : { cost: 0, upkeep: 0 })

export interface Effects {
  upkeep: number
  income: number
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
/** The price of making a service one size bigger, or null when it cannot grow any more. */
export const biggerCost = (placed: Placed) => (isService(placed.kind) && sizeOf(placed) < SERVICE.serves.length ? serviceCost(placed.kind, sizeOf(placed) + 1) : null)

const known = new WeakMap<Placed[], Effects>()
/** Everything that the buildings of the player do for one city. */
export function effects(placed: Placed[]): Effects {
  let all = known.get(placed)
  if (all) return all
  all = { upkeep: 0, income: 0, perPerson: 0, tax: 0, jobs: 0, transport: 0, safety: 0, serves: Object.fromEntries(SERVICES.map((k) => [k, serves(k, 0)])) as Record<Service, number> }
  let bridges = 0
  for (const p of placed) {
    if (isService(p.kind)) {
      all.serves[p.kind] = serves(p.kind, sizeOf(p))
      all.upkeep += serviceUpkeep(p.kind, sizeOf(p))
      if (p.kind === 'factory') all.income += SERVICE.serves[sizeOf(p) - 1] * SERVICE.goods
      continue
    }
    const n = numbers(p.kind)
    all.upkeep += n.upkeep
    all.income += n.income ?? 0
    all.perPerson += n.perPerson ?? 0
    all.tax += n.tax ?? 0
    all.jobs += n.jobs ?? 0
    all.safety += n.safety ?? 0
    if (!isBridge(p.kind) || ++bridges <= SCORE.mostBridges) all.transport += n.transport ?? 0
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
  if (!isBridge(kind) && has(kind)) return 'Already built here.'
  if (kind === 'station' && !has('rail')) return 'Build a railway line first.'
  return ''
}
