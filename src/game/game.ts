import { areaKm2, cityCapacity } from './area'
import { BRIDGE, CITY, LEVELS, LOCAL, MONEY, PEOPLE, PLACING, TIME } from './balance'
import { allBridges, bridgeName, designOf, differences, isAnyBridge, newDesigns, RAIL_TYPES, typeOf, type BridgeMark } from './bridges'
import { biggerCost, buildCost, BUILDS, groundOf, isBridge, isKind, isService, isStop, levelsOf, sizeOf, whyNot } from './builds'
import { overlap, siteShape } from './cityLines'
import { COUNTRIES, insideRegion, regionAt, STATES } from './countries'
import { cityMoney as moneyOf, govDay, landPrice, moneyLines, newGov, remember, rulesOf, statePart, type Gov } from './gov'
import { nextDay, stateOf } from './growth'
import { newWorld, type World } from './nations'
import { coastDistance, landHeight, riverDistance } from './land'
import type { Railway } from './railway'
import { PLAIN, type Rules } from './rules'
import type { Train } from './timetable'
import { WORK_NAMES, type Work } from './works'

export { areaKm2, cityCapacity }
export const SAVE_VERSION = 1

/** Something the player built inside a city. x and z are metres from its middle. */
export interface Placed {
  kind: string
  x: number
  z: number
  turn: number
  /** For a railway line or bridge: the line of the city plan or the river crossing it stands on. */
  line?: string
  /** What was paid for it. */
  paid?: number
  /** Population on that day. Houses that were there already stay where they are. */
  people?: number
  /** Services can be made bigger. 1 is the smallest. */
  size?: number
  /** Paid for on the map. It gets its place when the player enters the city. */
  waiting?: boolean
  /** 0 is new, 1 is worn out. */
  worn?: number
  /** The style of the parliament. */
  look?: string
  /** New houses are built near it first. */
  draws?: boolean
  /** The design and the name of a bridge. */
  bridge?: BridgeMark
  /** Work on the next level of a station or airport: the first day, and the day it is ready. */
  upgrade?: { size: number; began: number; ready: number }
}

export interface City {
  id: number
  name: string
  x: number
  z: number
  /** Size of the area, in map units. */
  radius: number
  /** The same seed always grows the same streets and houses. */
  seed: number
  population: number
  /** The most people that ever lived here. Their houses stay when they leave. */
  peak?: number
  foundedDay: number
  capital: boolean
  /** How much people have learned, 0 to 1. Better workers pay more tax. */
  skill?: number
  placed: Placed[]
  /** Radius on the day it was founded. The marked places for airport and port were chosen then. */
  firstRadius?: number
}

export interface Game {
  version: number
  /** Days since independence. */
  day: number
  money: number
  cities: City[]
  railways: Railway[]
  trains: Train[]
  nextId: number
  /** People who live in villages, outside all cities. */
  villages: number
  /** Decides the weather of this country. */
  seed: number
  /** Farms, mines and oil wells. */
  works: Work[]
  gov: Gov
  world: World
}

export const newGame = (seed = 1): Game => ({ version: SAVE_VERSION, day: 0, money: MONEY.start, cities: [], railways: [], trains: [], nextId: 1, villages: PEOPLE.villages, seed, works: [], gov: newGov(), world: newWorld() })

// Cities

export const cityCost = (radius: number) => Math.round((CITY.costBase + areaKm2(radius) * CITY.costPerKm2) / 10) * 10
export const cityUpkeep = (radius: number) => CITY.upkeepBase + areaKm2(radius) * CITY.upkeepPerKm2
type Earning = Pick<City, 'population' | 'radius'> & { id?: number; placed?: Placed[]; skill?: number }
/** Money in and money out in one day. */
export const cityMoney = (city: Earning, rules?: Rules) => moneyOf(city, cityUpkeep(city.radius), rules)
export function cityIncome(city: Earning, rules: Rules = PLAIN) {
  const { earned, spent } = cityMoney(city, rules)
  return earned - spent
}
export const cityLevel = (population: number) => LEVELS.findLastIndex((l) => population >= l.from)

export const totalPopulation = (game: Game) => game.cities.reduce((sum, c) => sum + c.population, 0)
/** Where the money of one day comes from and where it goes. */
export const budgetLines = (game: Game) => moneyLines(game, cityUpkeep)
export const totalIncome = (game: Game) => budgetLines(game).reduce((sum, l) => sum + l.amount, 0)

// Choosing a site

export type SiteCheck = { ok: true } | { ok: false; reason: string }
const no = (reason: string): SiteCheck => ({ ok: false, reason })

/** Can a city with this area stand here? The reason is written for the player. */
export function checkSite({ cities, works = [] }: { cities: City[]; works?: Work[] }, x: number, z: number, radius: number): SiteCheck {
  if (coastDistance(x, z) < 0.15) return no('This is water. Choose a place on land.')
  const owner = regionAt(COUNTRIES, x, z)
  if (owner !== 0) return no(`This land belongs to ${COUNTRIES[owner].name}.`)
  if (landHeight(x, z) > CITY.mountainHeight) return no('The mountains are too steep here.')
  if (riverDistance(x, z) < 0.3) return no('This is in the river. Choose a place beside it.')

  for (const c of cities) {
    if (Math.hypot(c.x - x, c.z - z) < c.radius + radius + CITY.gap) return no(`Too close to ${c.name}.`)
  }
  for (const w of works) if (Math.hypot(w.x - x, w.z - z) < radius + 0.6) return no(`Your ${WORK_NAMES[w.kind].toLowerCase()} is in the way.`)
  let points = 0
  let water = 0
  let mountain = 0
  for (let ring = 1; ring <= 5; ring++) {
    const r = (radius * ring) / 5
    const count = ring * 8
    for (let i = 0; i < count; i++) {
      const px = x + Math.cos((i / count) * Math.PI * 2) * r
      const pz = z + Math.sin((i / count) * Math.PI * 2) * r
      points++
      const coast = coastDistance(px, pz)
      if (coast < 0) {
        water++
        continue
      }
      if (insideRegion(COUNTRIES, 0, px, pz) < 0) return no('The area crosses your border. Make it smaller or move it.')
      if (landHeight(px, pz, coast) > CITY.mountainHeight) mountain++
    }
  }
  if (water / points > CITY.maxWater) return no('Too much of the area is water.')
  if (mountain / points > CITY.maxMountain) return no('Too much of the area is mountain.')
  return { ok: true }
}

/** A good free place for a new city: open land near water and near the middle of the country. */
export function suggestSite(game: { cities: City[]; works?: Work[] }, radius = CITY.startRadius) {
  const { cities } = game
  const spots: { x: number; z: number; score: number }[] = []
  for (let x = -26; x <= 26; x += 2) {
    for (let z = -14; z <= 28; z += 2) {
      if (regionAt(COUNTRIES, x, z) !== 0) continue
      const water = Math.min(Math.abs(riverDistance(x, z) - radius - 0.5), 6)
      const near = Math.min(12, ...cities.map((c) => Math.hypot(c.x - x, c.z - z)))
      spots.push({ x, z, score: water + Math.hypot(x, z - 5) * 0.25 - near * 0.5 })
    }
  }
  spots.sort((a, b) => a.score - b.score)
  return spots.find((s) => checkSite(game, s.x, s.z, radius).ok) ?? null
}

/** What the player gains from a site, in a few words. */
export function siteFeatures(x: number, z: number, radius: number) {
  let coast = false
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    if (coastDistance(x + Math.cos(a) * radius, z + Math.sin(a) * radius) < 0) coast = true
  }
  return { state: STATES[regionAt(STATES, x, z)].name, coast, river: riverDistance(x, z) < radius }
}

export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, 24)

/** Pay for a new city and put it on the map. Returns null when the rules say no. */
export function foundCity(game: Game, site: { x: number; z: number; radius: number; name: string }): Game | null {
  const name = cleanName(site.name)
  const cost = cityCost(site.radius)
  if (!name || cost > game.money || site.radius < CITY.minRadius || site.radius > CITY.maxRadius) return null
  if (game.cities.some((c) => c.name.toLowerCase() === name.toLowerCase())) return null
  if (!checkSite(game, site.x, site.z, site.radius).ok) return null
  const city: City = {
    id: game.nextId,
    name,
    x: site.x,
    z: site.z,
    radius: site.radius,
    seed: (Math.imul(Math.round(site.x * 100), 73856093) ^ Math.imul(Math.round(site.z * 100), 19349663) ^ game.nextId) >>> 0,
    population: CITY.startPopulation,
    peak: CITY.startPopulation,
    foundedDay: game.day,
    capital: game.cities.length === 0,
    placed: [],
    firstRadius: site.radius,
  }
  const next = { ...game, money: game.money - cost, cities: [...game.cities, city], nextId: game.nextId + 1, villages: game.villages - CITY.startPopulation }
  return remember(next, city.capital ? `${name} is founded. It is the capital.` : `${name} is founded.`, true)
}

/** Price of making the area one step bigger, or null when it cannot grow any more. */
export function expandCost(city: Pick<City, 'radius'>, price = 1) {
  const next = Math.min(CITY.maxRadius, city.radius + CITY.expandStep)
  if (next - city.radius < 0.01) return null
  return Math.round(((areaKm2(next) - areaKm2(city.radius)) * CITY.costPerKm2 * CITY.expandPrice * price) / 10) * 10
}

export function checkExpand({ cities, works }: Pick<Game, 'cities' | 'works'>, id: number): SiteCheck {
  const city = cities.find((c) => c.id === id)
  if (!city || expandCost(city) === null) return no('This city has reached its largest size.')
  return checkSite({ cities: cities.filter((c) => c.id !== id), works }, city.x, city.z, Math.min(CITY.maxRadius, city.radius + CITY.expandStep))
}

export function expandCity(game: Game, id: number): Game | null {
  const city = game.cities.find((c) => c.id === id)
  const cost = city && expandCost(city, landPrice(game))
  if (!city || !cost || cost > game.money || !checkExpand(game, id).ok) return null
  const radius = Math.min(CITY.maxRadius, city.radius + CITY.expandStep)
  return { ...game, money: game.money - cost, cities: game.cities.map((c) => (c.id === id ? { ...c, radius, firstRadius: c.firstRadius ?? c.radius } : c)) }
}

// Building inside a city

/** Pay for something in a city. Where it may stand is checked by checkPlace. */
export function placeBuilding(game: Game, id: number, placed: Placed, cost: number): Game | null {
  const city = game.cities.find((c) => c.id === id)
  if (!city || !isKind(placed.kind) || whyNot(placed.kind, city) || cost < buildCost(placed.kind)) return null
  cost = Math.round(cost * statePart(game, placed.kind))
  if (cost > game.money) return null
  if ((isBridge(placed.kind) || placed.kind === 'rail_bridge') && city.placed.some((p) => p.line === placed.line)) return null
  const mark = isAnyBridge(placed.kind) ? markFor(game, placed) : undefined
  if (mark === null) return null
  const thing: Placed = { ...placed, ...(mark && { bridge: mark }), ...(placed.kind === 'parliament' && { look: game.gov.style }), ...(isStop(placed.kind) && { size: 1 }), ...(placed.kind in LOCAL.draws && { draws: true }), paid: cost, people: Math.round(city.peak ?? city.population) }
  const next = { ...game, money: game.money - cost, cities: game.cities.map((c) => (c.id === id ? { ...c, firstRadius: c.firstRadius ?? c.radius, placed: [...c.placed, thing] } : c)) }
  const { group, name } = BUILDS[placed.kind]
  if (mark) return remember(next, `${mark.name} crosses the river in ${city.name}.`, true)
  return group === 'government' || placed.kind === 'airport' || placed.kind === 'port' ? remember(next, `${name} opened in ${city.name}.`, true) : next
}

/** The chosen design, or a new one. Null when it looks too much like another bridge. */
function markFor(game: Game, placed: Placed): BridgeMark | null {
  const others = allBridges(game)
  const { bridge } = placed
  if (!bridge) {
    const seed = Math.round(Math.abs(placed.x * 13 + placed.z * 7)) + game.seed
    const [design] = newDesigns(others, typeOf(placed), seed, 1)
    return { type: design.type, seed: design.seed, name: bridgeName(game, seed) }
  }
  if (placed.kind === 'rail_bridge' ? !RAIL_TYPES.includes(bridge.type) : placed.kind !== `bridge_${bridge.type}`) return null
  if (others.some((o) => differences(designOf(bridge), o).length < BRIDGE.different)) return null
  return { ...bridge, name: bridge.name.trim().slice(0, BRIDGE.name) || bridgeName(game, bridge.seed) }
}

/** Give a bridge another name. */
export function renameBridge(game: Game, id: number, placed: Placed, name: string): Game | null {
  const text = name.trim().slice(0, BRIDGE.name)
  if (!placed.bridge || !text) return null
  return withPlaced(game, id, (all) => all.map((p) => (p.line === placed.line && p.kind === placed.kind ? { ...p, bridge: { ...placed.bridge!, name: text } } : p)))
}

const withPlaced = (game: Game, id: number, change: (placed: Placed[]) => Placed[], money = 0): Game => ({
  ...game,
  money: game.money + money,
  cities: game.cities.map((c) => (c.id === id ? { ...c, placed: change(c.placed) } : c)),
})

/** Pay for a service on the map. It gets its place when the player enters the city. */
export function orderService(game: Game, id: number, kind: string): Game | null {
  const city = game.cities.find((c) => c.id === id)
  if (!city || !isService(kind) || whyNot(kind, city)) return null
  const cost = Math.round(buildCost(kind) * statePart(game, kind))
  if (cost > game.money) return null
  return withPlaced(game, id, (all) => [...all, { kind, x: 0, z: 0, turn: 0, paid: cost, waiting: true }], -cost)
}

/** Make a service one size bigger. */
export function makeBigger(game: Game, id: number, kind: string): Game | null {
  const placed = game.cities.find((c) => c.id === id)?.placed.find((p) => p.kind === kind)
  const cost = placed && Math.round((biggerCost(placed) ?? 0) * statePart(game, kind))
  if (!placed || !cost || cost > game.money) return null
  return withPlaced(game, id, (all) => all.map((p) => (p === placed ? { ...p, size: sizeOf(p) + 1, paid: (p.paid ?? 0) + cost } : p)), -cost)
}

// Levels of stations and airports

/** Price and building time of the next level, or null at the top. */
export function nextLevel(game: Game, placed: Placed) {
  const next = isStop(placed.kind) ? levelsOf(placed.kind)[sizeOf(placed)] : undefined
  return next ? { size: sizeOf(placed) + 1, cost: Math.round(next.cost * statePart(game, placed.kind)), days: next.days } : null
}

/** Why work on the next level cannot begin, or an empty text. */
export function whyNoUpgrade(game: Game, city: City, placed: Placed) {
  const next = nextLevel(game, placed)
  if (!next) return 'This is the highest level.'
  if (placed.upgrade) return 'Work goes on here already.'
  const g = groundOf({ ...placed, size: next.size })
  const shape = siteShape(g.x, g.z, g.turn, g.w - 4, g.d - 4)
  for (const o of city.placed) {
    if (o === placed || o.waiting || !isKind(o.kind) || !BUILDS[o.kind].size) continue
    const f = groundOf(o)
    if (overlap(shape, siteShape(f.x, f.z, f.turn, f.w - 4, f.d - 4))) return `It needs more ground, and the ${BUILDS[o.kind].name.toLowerCase()} is in the way.`
  }
  return next.cost > game.money ? `You need ${Math.ceil(next.cost - game.money).toLocaleString('en')} more money.` : ''
}

/** Begin to build the next level. The old one stays open, but earns less. */
export function startUpgrade(game: Game, id: number, kind: string): Game | null {
  const city = game.cities.find((c) => c.id === id)
  const placed = city?.placed.find((p) => p.kind === kind)
  if (!city || !placed || whyNoUpgrade(game, city, placed)) return null
  const { size, cost, days } = nextLevel(game, placed)!
  const began = Math.floor(game.day)
  return withPlaced(game, id, (all) => all.map((p) => (p === placed ? { ...p, paid: (p.paid ?? 0) + cost, upgrade: { size, began, ready: began + days } } : p)), -cost)
}

/** Every night: open the new levels that are ready. */
export function finishUpgrades(game: Game): Game {
  let now = game
  for (const c of game.cities) {
    for (const p of c.placed) {
      if (!p.upgrade || p.upgrade.ready > game.day) continue
      const { upgrade, ...done } = p
      now = withPlaced(now, c.id, (all) => all.map((o) => (o === p ? { ...done, size: upgrade.size } : o)))
      now = remember(now, `The ${BUILDS[p.kind as keyof typeof BUILDS].name.toLowerCase()} of ${c.name} reaches level ${upgrade.size}.`, true)
    }
  }
  return now
}

/** Give a place to what was paid for on the map. */
export function settleWaiting(game: Game, id: number, found: Placed[]): Game {
  const city = game.cities.find((c) => c.id === id)
  if (!city || !found.length) return game
  const people = Math.round(city.peak ?? city.population)
  // They stand last in the row, because the houses around them were there before.
  const done = new Set(found.map((f) => f.kind))
  return withPlaced(game, id, (all) => [
    ...all.filter((p) => !p.waiting || !done.has(p.kind)),
    ...found.flatMap((f) => all.filter((p) => p.waiting && p.kind === f.kind).map(({ waiting, ...p }) => ({ ...p, x: f.x, z: f.z, turn: f.turn, people }))),
  ])
}

/** What one more building, or a bigger one, changes in a city: money in a day, points of the city score, and work. */
export function gain(game: Game, city: City, kind: string, size = 1) {
  const placed = size > 1 ? city.placed.map((p) => (p.kind === kind ? { ...p, size } : p)) : [...city.placed, { kind, x: 0, z: 0, turn: 0 }]
  const more = { ...city, placed }
  const [now, then] = [stateOf(game, city), stateOf(game, more)]
  const rules = rulesOf(game)
  return { money: cityIncome(more, rules) - cityIncome(city, rules), score: then.score - now.score, jobs: then.jobs - now.jobs }
}

export const refund = (placed: Placed) => Math.round((placed.paid ?? 0) * PLACING.refund)

/** Why something must stay, or an empty text. */
export function whyKeep(city: City, placed: Placed, railways: Railway[] = []) {
  if (placed.kind === 'station' && railways.some((r) => r.a === city.id || r.b === city.id)) return 'A railway to another city uses this station.'
  if (placed.kind === 'rail' && city.placed.some((p) => p.kind === 'station')) return 'The station needs this line.'
  if (placed.kind === 'rail' && city.placed.some((p) => p.kind === 'rail_bridge')) return 'Take the railway bridge away first.'
  if (isBridge(placed.kind)) return 'People live on both sides now, so the bridge stays.'
  if (placed.upgrade) return 'Wait until the work is done.'
  return ''
}

/** Take something away and get part of the money back. */
export function removeBuilding(game: Game, id: number, placed: Placed): Game | null {
  const city = game.cities.find((c) => c.id === id)
  if (!city || !city.placed.includes(placed) || whyKeep(city, placed, game.railways)) return null
  return { ...game, money: game.money + refund(placed), cities: game.cities.map((c) => (c.id === id ? { ...c, placed: c.placed.filter((p) => p !== placed) } : c)) }
}

/** Names of what stands in a city, for its card on the map. */
export const builtNames = (city: City) => [...new Set(city.placed.filter((p) => isKind(p.kind)).map((p) => BUILDS[p.kind as keyof typeof BUILDS].name))]

// Time

/** Let time pass. People come and go once a day, so it does not matter how long the steps are. */
export function advance(game: Game, days: number, each?: (now: Game, step: number) => void): Game {
  if (days <= 0) return game
  let now = game
  let left = days
  let income = totalIncome(now)
  while (left > 1e-9) {
    const next = Math.floor(now.day + 1e-7) + 1
    const step = Math.min(left, next - now.day)
    left -= step
    each?.(now, step)
    const midnight = now.day + step > next - 1e-7
    now = { ...now, money: now.money + income * step, day: midnight ? next : now.day + step }
    if (!midnight) break
    now = finishUpgrades(govDay(nextDay(now)))
    income = totalIncome(now)
  }
  return now
}

export interface AwayReport {
  days: number
  earned: number
  spent: number
  people: number
}

/** What happened while the game was closed. */
export function passTimeAway(game: Game, seconds: number): { game: Game; report: AwayReport } {
  // One real year is plenty, and keeps a wrong device clock from freezing the game.
  const days = Math.min(Math.max(0, seconds) / TIME.secondsPerDayAway, 52_560)
  let earned = 0
  let spent = 0
  const now = advance(game, days, (g, step) => {
    for (const l of budgetLines(g)) {
      if (l.amount > 0) earned += l.amount * step
      else spent -= l.amount * step
    }
  })
  return { game: now, report: { days, earned, spent, people: totalPopulation(now) - totalPopulation(game) } }
}

export function dateText(day: number) {
  const whole = Math.floor(day)
  return `Year ${Math.floor(whole / TIME.daysPerYear) + 1}, day ${(whole % TIME.daysPerYear) + 1}`
}
