import { CITY, PEOPLE, SCORE, WEATHER } from './balance'
import { effects, type Service } from './builds'
import { COUNTRIES } from './countries'
import { cityCapacity } from './area'
import type { City, Game } from './game'
import { coastDistance, forest, landHeight, riverDistance } from './land'
import { clamp, smoothstep } from './noise'
import { rulesOf } from './gov'
import { PLAIN, type Rules } from './rules'
import { weatherAt, type Weather } from './weather'

export type Part = keyof typeof SCORE.parts
export const PARTS = Object.keys(SCORE.parts) as Part[]

/** What the place itself gives to a city. It never changes, except when the city gets more land. */
export interface Place {
  river: boolean
  coast: boolean
  hills: boolean
  /** 0 far from Sangistan, 1 right beside it. */
  tense: number
  score: number
}

const places = new Map<string, Place>()
export function placeOf({ x, z, radius }: Pick<City, 'x' | 'z' | 'radius'>): Place {
  const key = `${x},${z},${radius}`
  const old = places.get(key)
  if (old) return old
  let coast = false
  let woods = 0
  let hills = 0
  for (let i = 0; i < 24; i++) {
    const [c, s] = [Math.cos((i / 24) * Math.PI * 2), Math.sin((i / 24) * Math.PI * 2)]
    if (coastDistance(x + c * radius, z + s * radius) < 0) coast = true
    const [a, b] = [x + c * (radius + 1.5), z + s * (radius + 1.5)]
    const height = landHeight(a, b)
    if (forest(a, b, height) > 0.4) woods++
    if (height > 1.35) hills++
  }
  const river = riverDistance(x, z) < radius
  const [home, tense] = COUNTRIES
  // The border runs halfway between the middles of the two countries.
  const border = ((x - tense.x) ** 2 + (z - tense.z) ** 2 - (x - home.x) ** 2 - (z - home.z) ** 2) / (2 * Math.hypot(home.x - tense.x, home.z - tense.z))
  const L = SCORE.location
  const near = 1 - smoothstep(L.borderNear, L.borderFar, border - radius)
  const place = {
    river,
    coast,
    hills: hills >= 8,
    tense: near,
    score: clamp(L.base + (river ? L.river : 0) + (coast ? L.coast : 0) + (woods >= 5 ? L.forest : 0) + (hills >= 5 ? L.hills : 0) - near * L.border, 0, 100),
  }
  places.set(key, place)
  return place
}

export interface CityState {
  score: number
  parts: Record<Part, number>
  /** How much of each service the city has, and how much it needs, both counted in people. */
  has: Record<Service, number>
  needs: Record<Service, number>
  /** Share of each need that is met, 0 to 1. */
  met: Record<Service, number>
  jobs: number
  workers: number
  /** Points of living conditions lost because homes are crowded. */
  crowded: number
  traffic: number
  flood: boolean
  drought: boolean
  heat: boolean
  /** Share of the normal area that is used. */
  full: number
}

const points = (met: number) => 100 * met ** SCORE.short

type Scored = Pick<City, 'x' | 'z' | 'radius' | 'population' | 'placed'> & { id?: number }

/** Everything about how good life is in a city. links: other cities that people can reach by train. rules: what the government changes. */
export function cityState(city: Scored, weather: Weather, links = 0, rules: Rules = PLAIN): CityState {
  const { population } = city
  const e = effects(city.placed)
  const place = placeOf(city)
  const bad = (kind: string) => weather.now.some((w) => w.kind === kind)
  const [drought, heat, flood] = [bad('drought'), bad('heat'), bad('rain') && place.river]
  const people = Math.max(1, population)
  const full = population / cityCapacity(city.radius)

  const has = { ...e.serves }
  if (drought) has.water *= WEATHER.droughtWater[place.river ? 1 : 0]
  const needs = Object.fromEntries(Object.keys(has).map((k) => [k, people])) as Record<Service, number>
  needs.power *= heat ? WEATHER.heatPower : weather.season % 2 ? WEATHER.seasonPower : 1
  const met = Object.fromEntries(Object.keys(has).map((k) => [k, Math.min(1, has[k as Service] / needs[k as Service])])) as Record<Service, number>

  const workers = people * SCORE.workers
  // A factory of the right size gives work to everyone who finds none.
  const jobs = workers * SCORE.shopJobs + has.factory * SCORE.workers * (1 - SCORE.shopJobs) + e.jobs
  met.factory = Math.min(1, jobs / workers)

  const [weaker, stronger] = [points(Math.min(met.power, met.water)), points(Math.max(met.power, met.water))]
  const utilities = weaker * SCORE.weakerShare + stronger * (1 - SCORE.weakerShare)
  const crowded = SCORE.crowded * clamp((full - 1) / (CITY.tallest - 1))
  const safety = Math.min(100, points(met.police) + e.safety)
  const living = clamp((points(met.hospital) + points(met.school) + safety + points(met.cleaning)) / 4 - crowded - (flood ? WEATHER.floodLiving : 0) + rules.living + (rules.local.get(city.id ?? -1)?.living ?? 0), 0, 100)
  const traffic = SCORE.traffic * clamp(Math.log(people / SCORE.trafficFrom) / Math.log(SCORE.trafficTo / SCORE.trafficFrom))
  const transport = clamp(SCORE.roads - traffic + e.transport + Math.min(links, SCORE.mostRailLinks) * SCORE.railLink - (flood ? WEATHER.floodTransport : 0) + rules.transport, 0, 100)
  const comfort = (place.coast ? WEATHER.coast : place.hills ? WEATHER.hills : WEATHER.plain)[weather.season]

  const parts = {
    jobs: 100 * clamp((met.factory - SCORE.noJobs) / (1 - SCORE.noJobs)),
    utilities,
    living,
    transport,
    space: 100 * clamp((SCORE.spaceTo - full) / (SCORE.spaceTo - SCORE.spaceFrom)),
    location: place.score,
    weather: Math.max(0, comfort - (drought || heat || flood ? WEATHER.bad : 0)),
  }
  let score = PARTS.reduce((sum, k) => sum + parts[k] * SCORE.parts[k], 0)
  if (utilities < SCORE.badUtilities) score = Math.min(score, SCORE.limit)
  return { score, parts, has, needs, met, jobs, workers, crowded, traffic, flood, drought, heat, full }
}

/** Life in the villages gets better when many have left. */
export const villageScore = (villages: number) => PEOPLE.villageScore + PEOPLE.villageBetter * clamp(1 - villages / PEOPLE.villages)

/** What happens to one city in one day. */
export interface Change {
  /** Births minus deaths. */
  born: number
  come: number
  go: number
  abroad: number
}

export interface Move {
  /** Id of a city, or 0 for the villages. */
  from: number
  to: number
  count: number
}

export interface Day {
  states: CityState[]
  changes: Change[]
  /** People who leave the villages, and people who come back. */
  villages: { come: number; go: number }
  moves: Move[]
}

type Country = Pick<Game, 'cities' | 'railways' | 'villages' | 'seed' | 'day' | 'gov' | 'works'>

/** Cities that a train can reach from each city, also with a change of trains. */
function groups(game: Country) {
  const group = new Map(game.cities.map((c) => [c.id, c.id]))
  for (const r of game.railways) {
    const [a, b] = [group.get(r.a), group.get(r.b)]
    if (a === undefined || b === undefined || a === b) continue
    for (const [id, g] of group) if (g === b) group.set(id, a)
  }
  return group
}

/** How good life is in one city today, also for a city that is not built like this yet. */
export function stateOf(game: Country, city: City): CityState {
  const group = groups(game)
  const mine = group.get(city.id)
  return cityState(city, weatherAt(game.seed, game.day), [...group.values()].filter((g) => g === mine).length - 1, rulesOf(game))
}

/** Births, deaths and moving on one day. Moving inside the country never makes or loses anybody. */
export function dayOf(game: Country): Day {
  const { cities } = game
  const weather = weatherAt(game.seed, game.day)
  const group = groups(game)
  const size = new Map<number, number>()
  for (const g of group.values()) size.set(g, (size.get(g) ?? 0) + 1)
  const rules = rulesOf(game)
  const states = cities.map((c) => cityState(c, weather, size.get(group.get(c.id)!)! - 1, rules))
  const changes: Change[] = cities.map((c, n) => ({ born: (((states[n].parts.living - PEOPLE.even) / 60) * PEOPLE.births * c.population) / 30, come: 0, go: 0, abroad: 0 }))

  // The villages stand at the end of the row.
  const all = cities.length
  const scores = [...states.map((s) => s.score), villageScore(game.villages)]
  const people = [...cities.map((c) => c.population), game.villages]
  const flow = scores.map((own, i) => {
    const out = scores.map(() => 0)
    const gap = Math.max(...scores) - own
    if (gap <= PEOPLE.gap) return out
    let [plain, total] = [0, 0]
    scores.forEach((score, j) => {
      const more = score - own - PEOPLE.gap
      if (more <= 0) return
      const linked = i < all && j < all && group.get(cities[i].id) === group.get(cities[j].id)
      out[j] = more * (linked ? PEOPLE.rail : 1)
      plain += more
      total += out[j]
    })
    const share = Math.min(PEOPLE.mostLeave, PEOPLE.leave * (gap - PEOPLE.gap) * (total / plain)) / 30
    const leave = Math.min(people[i] * share, Math.max(0, people[i] - (i < all ? PEOPLE.fewest : 0)))
    return out.map((w) => (w / total) * leave)
  })
  // Nobody can move in before there is a home.
  cities.forEach((c, j) => {
    const want = flow.reduce((sum, row) => sum + row[j], 0)
    if (!want) return
    const room = clamp((CITY.tallest - states[j].full) / (CITY.tallest - 1))
    const part = Math.min(1, ((PEOPLE.homes + c.population * PEOPLE.homesShare) * room * rules.homes) / want)
    if (part < 1) for (const row of flow) row[j] *= part
  })

  const moves: Move[] = []
  const villages = { come: 0, go: 0 }
  flow.forEach((row, i) =>
    row.forEach((count, j) => {
      if (count <= 0) return
      moves.push({ from: cities[i]?.id ?? 0, to: cities[j]?.id ?? 0, count })
      if (i < all) changes[i].go += count
      else villages.go += count
      if (j < all) changes[j].come += count
      else villages.come += count
    }),
  )
  if (all && states.every((s) => s.score < PEOPLE.hopeless)) {
    cities.forEach((c, i) => {
      const share = Math.min(PEOPLE.mostLeave, PEOPLE.abroad * (PEOPLE.hopeless - states[i].score)) / 30
      changes[i].abroad = Math.min(c.population * share, Math.max(0, c.population - PEOPLE.fewest - changes[i].go))
    })
  }
  return { states, changes, villages, moves }
}

let known: { cities: City[]; railways: Game['railways']; gov: Game['gov']; works: Game['works']; day: number; result: Day } | null = null
/** The same as dayOf, but remembered until the next day or until something is built. For the screen. */
export function today(game: Country): Day {
  const day = Math.floor(game.day)
  if (known?.cities !== game.cities || known.railways !== game.railways || known.gov !== game.gov || known.works !== game.works || known.day !== day) known = { cities: game.cities, railways: game.railways, gov: game.gov, works: game.works, day, result: dayOf(game) }
  return known.result
}

export const net = (c: Change) => c.born + c.come - c.go - c.abroad

const lastScores = new WeakMap<City[], number[]>()
/** City scores of the day that has just ended. */
export const scores = (cities: City[]) => lastScores.get(cities)

/** The country one day later. */
export function nextDay<T extends Country>(game: T): T {
  if (!game.cities.length) return game
  const { states, changes, villages } = dayOf(game)
  const cities = game.cities.map((c, n) => {
    const population = Math.max(PEOPLE.fewest, c.population + net(changes[n]))
    return { ...c, population, peak: Math.max(c.peak ?? c.population, population) }
  })
  lastScores.set(cities, states.map((s) => s.score))
  return { ...game, villages: game.villages + villages.come - villages.go, cities }
}

// Words for the player

export interface Problem {
  text: string
  /** Points of the city score that it costs. */
  points: number
  /** The service that would help. */
  service?: Service
}

/** What holds this city back, the worst first. */
export function problems(city: Scored, s: CityState): Problem[] {
  const w = SCORE.parts
  const list: Problem[] = []
  const has = (kind: string) => city.placed.some((p) => p.kind === kind)
  const add = (points: number, text: string, service?: Service) => points >= 0.8 && list.push({ text, points, service })
  const lost = (k: Service) => 100 - points(s.met[k])
  // The weaker one of power and water counts most.
  const weak = (k: 'power' | 'water', other: 'power' | 'water') => lost(k) * w.utilities * (s.met[k] <= s.met[other] ? SCORE.weakerShare : 1 - SCORE.weakerShare) + (s.parts.utilities < SCORE.badUtilities ? 5 : 0) * (s.met[k] < 1 ? 1 : 0)
  add(weak('water', 'power'), s.drought ? 'Drought: not enough water' : 'Not enough water', 'water')
  add(weak('power', 'water'), s.heat ? 'Heat: not enough power' : 'Not enough power', 'power')
  add((100 - s.parts.jobs) * w.jobs, 'Not enough jobs', 'factory')
  const quarter = w.living / 4
  add(lost('hospital') * quarter, has('hospital') ? 'The hospital is too small' : 'No hospital', 'hospital')
  add(lost('school') * quarter, has('school') ? 'The school is too small' : 'No school', 'school')
  add(Math.max(0, lost('police') - effects(city.placed).safety) * quarter, has('police') ? 'Not enough police' : 'No police station', 'police')
  add(lost('cleaning') * quarter, 'Dirty streets', 'cleaning')
  add(s.crowded * w.living, 'Homes are too crowded')
  const station = has('station')
  if (s.flood) add(WEATHER.floodTransport * w.transport + WEATHER.floodLiving * w.living, 'The river has flooded the streets')
  else if (s.traffic > 12) add((s.traffic - 6) * w.transport, station ? 'Too much traffic' : 'Too much traffic, and no railway station')
  else if (!station && city.population > SCORE.trafficFrom / 2) add(15 * w.transport, 'No railway station')
  add((60 - s.parts.space) * w.space, 'Not enough free land')
  add(placeOf(city).tense * SCORE.location.border * w.location, 'Close to the border with Sangistan')
  add((55 - s.parts.weather) * w.weather, s.drought ? 'The drought makes life hard' : s.heat ? 'It is too hot' : 'The weather is bad now')
  return list.sort((a, b) => b.points - a.points)
}

/** Services that will soon be too small, before the player feels it. */
export const soonFull = (s: CityState) => (Object.keys(s.has) as Service[]).filter((k) => k !== 'factory' && s.met[k] === 1 && s.has[k] < s.needs[k] * 1.12)
