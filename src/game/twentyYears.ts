import { cityCapacity } from './area'
import { biggerCost, isService, SERVICES, type Service } from './builds'
import { advance, expandCity, foundCity, makeBigger, newGame, orderService, totalPopulation, type City, type Game } from './game'
import { dayOf, net, stateOf } from './growth'
import { bestRoute, buildRailway } from './railway'

/** How each of the five players in the test looks after a city. */
export interface Manager {
  name: string
  about: string
  site: { x: number; z: number; radius: number }
  /** Build a service bigger when less than this share of the need is met. */
  care: number
  /** Days between two looks at the city. */
  every: number
  kinds: Service[]
  station: boolean
  /** Stop looking after the city at the end of this year. */
  until?: number
}

export const MANAGERS: Manager[] = [
  { name: 'Khushabad', about: 'Always builds in time', site: { x: 8, z: 4, radius: 2 }, care: 1.15, every: 10, kinds: SERVICES, station: true },
  { name: 'Darmiana', about: 'Builds late', site: { x: -14, z: 6, radius: 2 }, care: 0.75, every: 90, kinds: SERVICES, station: true },
  { name: 'Karkhana', about: 'Only work, power and water', site: { x: 1, z: 13, radius: 2 }, care: 0.9, every: 60, kinds: ['factory', 'power', 'water'], station: false },
  { name: 'Bhoolpur', about: 'Never builds anything', site: { x: -13, z: -3, radius: 2 }, care: 0, every: 90, kinds: [], station: false },
  { name: 'Purana Nagar', about: 'Good for 4 years, then forgotten', site: { x: 12, z: 14, radius: 2 }, care: 1.1, every: 20, kinds: SERVICES, station: true, until: 4 },
]

const add = (game: Game, id: number, kind: string, cost: number): Game =>
  cost > game.money ? game : { ...game, money: game.money - cost, cities: game.cities.map((c) => (c.id === id ? { ...c, placed: [...c.placed, { kind, x: 0, z: 0, turn: 0, line: kind === 'rail' ? 'v2' : undefined }] } : c)) }

function look(game: Game, m: Manager, id: number): Game {
  const city = () => game.cities.find((c) => c.id === id)!
  const state = stateOf(game, city())
  for (const kind of [...m.kinds].sort((a, b) => state.has[a] / state.needs[a] - state.has[b] / state.needs[b])) {
    if (state.has[kind] >= state.needs[kind] * m.care) continue
    const built = city().placed.find((p) => p.kind === kind)
    if (built && !biggerCost(built)) continue
    game = (built ? makeBigger(game, id, kind) : orderService(game, id, kind)) ?? game
  }
  if (m.station && city().population > 15_000 && !city().placed.some((p) => p.kind === 'station')) game = add(add(game, id, 'rail', 200), id, 'station', 100)
  if (m.station && city().population > 120_000 && !city().placed.some((p) => p.kind === 'airport')) game = add(game, id, 'airport', 1500)
  if (city().population > cityCapacity(city().radius) * 0.8 && m.care > 0.8) game = expandCity(game, id) ?? game
  return game
}

export interface Row {
  day: number
  people: number[]
  scores: number[]
  /** Growth in one month. */
  growth: number[]
  villages: number
  total: number
  money: number
}

/** Play 20 years with five cities that are looked after in five different ways. */
export function twentyYears(years = 20, seed = 7, managers = MANAGERS, money = 12_000) {
  let game: Game = { ...newGame(seed), money }
  // Repairs run by themselves, so that only the care for services makes the difference.
  game = { ...game, gov: { ...game.gov, repairs: true } }
  for (const m of managers) game = foundCity(game, { ...m.site, name: m.name })!
  const rows: Row[] = []
  const has = (c: City) => c.placed.some((p) => p.kind === 'station')
  for (let day = 0; day <= years * 360; day++) {
    if (day % 30 === 0) {
      const today = dayOf(game)
      rows.push({
        day,
        people: game.cities.map((c) => c.population),
        scores: today.states.map((s) => s.score),
        growth: today.changes.map((c, n) => (net(c) * 30) / game.cities[n].population),
        villages: game.villages,
        total: totalPopulation(game) + game.villages,
        money: game.money,
      })
    }
    managers.forEach((m, n) => {
      if (m.care && day % m.every === 0 && !(m.until && day >= m.until * 360)) game = look(game, m, n + 1)
    })
    // One railway, between the two best cities.
    if (!game.railways.length && day % 30 === 0 && game.cities.length > 1 && has(game.cities[0]) && has(game.cities[1])) {
      const way = bestRoute(game.cities, game.cities[0], game.cities[1])
      if (way) game = buildRailway(game, 1, 2, way) ?? game
    }
    game = advance(game, 1)
  }
  return { rows, game, built: game.cities.map((c) => c.placed.filter((p) => isService(p.kind)).length) }
}
