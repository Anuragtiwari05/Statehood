import { CITY, LAND, LEVELS, MONEY, TIME } from './balance'
import { COUNTRIES, insideRegion, regionAt, STATES } from './countries'
import { coastDistance, landHeight, riverDistance } from './land'

export const SAVE_VERSION = 1

/** Something the player builds inside a city, from step 3 on. */
export interface Placed {
  kind: string
  x: number
  z: number
  turn: number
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
  foundedDay: number
  capital: boolean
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
  nextId: number
}

export const newGame = (): Game => ({ version: SAVE_VERSION, day: 0, money: MONEY.start, cities: [], nextId: 1 })

// Cities

export const areaKm2 = (radius: number) => Math.PI * (radius * LAND.kmPerUnit) ** 2
export const cityCost = (radius: number) => Math.round((CITY.costBase + areaKm2(radius) * CITY.costPerKm2) / 10) * 10
export const cityUpkeep = (radius: number) => CITY.upkeepBase + areaKm2(radius) * CITY.upkeepPerKm2
export const cityCapacity = (radius: number) => areaKm2(radius) * CITY.peoplePerKm2
export const cityIncome = (city: Pick<City, 'population' | 'radius'>) =>
  city.population * MONEY.taxPerPerson - cityUpkeep(city.radius)
export const cityLevel = (population: number) => LEVELS.findLastIndex((l) => population >= l.from)

export const totalPopulation = (game: Game) => game.cities.reduce((sum, c) => sum + c.population, 0)
export const totalIncome = (game: Game) => game.cities.reduce((sum, c) => sum + cityIncome(c), 0)

// Choosing a site

export type SiteCheck = { ok: true } | { ok: false; reason: string }
const no = (reason: string): SiteCheck => ({ ok: false, reason })

/** Can a city with this area stand here? The reason is written for the player. */
export function checkSite(cities: City[], x: number, z: number, radius: number): SiteCheck {
  if (coastDistance(x, z) < 0.15) return no('This is water. Choose a place on land.')
  const owner = regionAt(COUNTRIES, x, z)
  if (owner !== 0) return no(`This land belongs to ${COUNTRIES[owner].name}.`)
  if (landHeight(x, z) > CITY.mountainHeight) return no('The mountains are too steep here.')
  if (riverDistance(x, z) < 0.3) return no('This is in the river. Choose a place beside it.')

  for (const c of cities) {
    if (Math.hypot(c.x - x, c.z - z) < c.radius + radius + CITY.gap) return no(`Too close to ${c.name}.`)
  }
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
export function suggestSite(cities: City[], radius = CITY.startRadius) {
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
  return spots.find((s) => checkSite(cities, s.x, s.z, radius).ok) ?? null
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
  if (!checkSite(game.cities, site.x, site.z, site.radius).ok) return null
  const city: City = {
    id: game.nextId,
    name,
    x: site.x,
    z: site.z,
    radius: site.radius,
    seed: (Math.imul(Math.round(site.x * 100), 73856093) ^ Math.imul(Math.round(site.z * 100), 19349663) ^ game.nextId) >>> 0,
    population: CITY.startPopulation,
    foundedDay: game.day,
    capital: game.cities.length === 0,
    placed: [],
    firstRadius: site.radius,
  }
  return { ...game, money: game.money - cost, cities: [...game.cities, city], nextId: game.nextId + 1 }
}

/** Price of making the area one step bigger, or null when it cannot grow any more. */
export function expandCost(city: Pick<City, 'radius'>) {
  const next = Math.min(CITY.maxRadius, city.radius + CITY.expandStep)
  if (next - city.radius < 0.01) return null
  return Math.round(((areaKm2(next) - areaKm2(city.radius)) * CITY.costPerKm2 * CITY.expandPrice) / 10) * 10
}

export function checkExpand(cities: City[], id: number): SiteCheck {
  const city = cities.find((c) => c.id === id)
  if (!city || expandCost(city) === null) return no('This city has reached its largest size.')
  return checkSite(cities.filter((c) => c.id !== id), city.x, city.z, Math.min(CITY.maxRadius, city.radius + CITY.expandStep))
}

export function expandCity(game: Game, id: number): Game | null {
  const city = game.cities.find((c) => c.id === id)
  const cost = city && expandCost(city)
  if (!city || !cost || cost > game.money || !checkExpand(game.cities, id).ok) return null
  const radius = Math.min(CITY.maxRadius, city.radius + CITY.expandStep)
  return { ...game, money: game.money - cost, cities: game.cities.map((c) => (c.id === id ? { ...c, radius, firstRadius: c.firstRadius ?? c.radius } : c)) }
}

// Time

/** Population after some days. Settlers rush in at first, and growth slows when the area is full. */
export function growPopulation(population: number, radius: number, days: number) {
  const full = population / cityCapacity(radius)
  const rate = CITY.monthlyGrowth / 30 + CITY.settlersPerDay / (1 + population / CITY.settlersFade)
  // Free land fills quickly. After that, growth comes from taller buildings.
  const room = Math.max(1 - full, Math.max(0, 1 - full / CITY.tallest) * CITY.fullGrowth)
  return population * (1 + rate * room * days)
}

/** Let time pass. Long stretches are taken one day at a time, so the result is the same as playing them. */
export function advance(game: Game, days: number): Game {
  if (days <= 0) return game
  let { money } = game
  let cities = game.cities
  let left = days
  while (left > 1e-9) {
    const step = Math.min(1, left)
    left -= step
    for (const c of cities) money += cityIncome(c) * step
    cities = cities.map((c) => ({ ...c, population: growPopulation(c.population, c.radius, step) }))
  }
  return { ...game, day: game.day + days, money, cities }
}

export interface AwayReport {
  days: number
  earned: number
  spent: number
  people: number
}

/** What happened while the game was closed. */
export function passTimeAway(game: Game, seconds: number): { game: Game; report: AwayReport } {
  // Ten real years is plenty, and keeps a wrong device clock from freezing the game.
  const days = Math.min(Math.max(0, seconds) / TIME.secondsPerDayAway, 525_600)
  let earned = 0
  let spent = 0
  let now = game
  let left = days
  while (left > 1e-9) {
    const step = Math.min(1, left)
    left -= step
    earned += totalPopulation(now) * MONEY.taxPerPerson * step
    spent += now.cities.reduce((sum, c) => sum + cityUpkeep(c.radius), 0) * step
    now = advance(now, step)
  }
  return { game: now, report: { days, earned, spent, people: totalPopulation(now) - totalPopulation(game) } }
}

export function dateText(day: number) {
  const whole = Math.floor(day)
  return `Year ${Math.floor(whole / TIME.daysPerYear) + 1}, day ${(whole % TIME.daysPerYear) + 1}`
}
