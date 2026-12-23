import { RAILWAY, STATION, TIMETABLE, TRAINS } from './balance'
import type { City, Game, Placed } from './game'
import { earning, numbersOf, sizeOf } from './builds'
import { hash } from './noise'
import { lineBetween, lineMoney, railwayRoute, type LineMoney, type Railway } from './railway'

/** A train that the player sends over the lines: from the first city to the last one and back, all day. */
export interface Train {
  id: number
  /** The cities where it stops, in order. Neighbours in this list are joined by a line. */
  stops: number[]
  /** Hours between two trains. */
  every: number
}

type Rails = Pick<Game, 'cities' | 'railways' | 'trains'>

/** Each new line gets a train that goes there and back. */
export const firstTrain = (line: Pick<Railway, 'id' | 'a' | 'b'>): Train => ({ id: line.id, stops: [line.a, line.b], every: TIMETABLE.normal })

const linesOf = (railways: Railway[], stops: number[]) => stops.slice(1).map((to, n) => lineBetween(railways, stops[n], to))
/** Trains that lost one of their lines stop running. */
export const stillRunning = (trains: Train[], railways: Railway[]) => trains.filter((t) => linesOf(railways, t.stops).every(Boolean))

const perDay = (t: Train) => 24 / t.every
/** More trains bring more passengers, up to a limit. */
const busy = (runs: number) => (runs ? Math.min(TIMETABLE.most, TIMETABLE.few + TIMETABLE.each * runs) : 0)

type Extra = Map<number, { passengers: number; tickets: number }>
let known: { game: Rails; extra: Extra } | null = null
/** People who travel through a city without changing trains, for each line on their way. */
function through(game: Rails): Extra {
  if (known && known.game.cities === game.cities && known.game.trains === game.trains && known.game.railways === game.railways) return known.extra
  const best = new Map<string, { lines: Railway[]; people: number }>()
  for (const t of game.trains) {
    const lines = linesOf(game.railways, t.stops)
    for (let i = 0; i < t.stops.length; i++) {
      for (let j = i + 2; j < t.stops.length; j++) {
        const [a, b] = [t.stops[i], t.stops[j]].map((id) => game.cities.find((c) => c.id === id)!)
        const way = lines.slice(i, j) as Railway[]
        const length = way.reduce((sum, r) => sum + railwayRoute(r).length, 0)
        const people = ((RAILWAY.passengers * Math.sqrt(a.population * b.population)) / (1 + length / RAILWAY.farAway)) * TIMETABLE.through * busy(perDay(t))
        const key = [a.id, b.id].sort((x, y) => x - y).join()
        if (people > (best.get(key)?.people ?? 0)) best.set(key, { lines: way, people })
      }
    }
  }
  const extra: Extra = new Map()
  for (const { lines, people } of best.values()) {
    for (const r of lines) {
      const e = extra.get(r.id) ?? { passengers: 0, tickets: 0 }
      extra.set(r.id, { passengers: e.passengers + people, tickets: e.tickets + people * RAILWAY.ticket * TIMETABLE.throughTicket })
    }
  }
  known = { game, extra }
  return extra
}

/** The station of a city, or a small one when there is none. */
const stationOf = (city: City): Pick<Placed, 'kind' | 'size' | 'upgrade'> => city.placed.find((p) => p.kind === 'station') ?? { kind: 'station' }
/** Better stations bring more passengers. During building work fewer come. */
const draw = (city: City) => {
  const s = stationOf(city)
  return STATION.levels[sizeOf(s) - 1].draw * earning(s)
}

/** What a line brings in one day, with the trains that run on it. */
export function railwayMoney(game: Rails, r: Railway): LineMoney {
  const [a, b] = [r.a, r.b].map((id) => game.cities.find((c) => c.id === id)!)
  const { length, upkeep } = railwayRoute(r)
  const all = lineMoney(a, b, length, upkeep)
  const runs = game.trains.reduce((sum, t) => sum + (linesOf(game.railways, t.stops).includes(r) ? perDay(t) : 0), 0)
  const more = through(game).get(r.id)
  const come = (draw(a) + draw(b)) / 2
  const passengers = (all.passengers * busy(runs) + (more?.passengers ?? 0)) * come
  const tickets = (all.tickets * busy(runs) + (more?.tickets ?? 0)) * come
  const freight = runs ? all.freight : 0
  const cost = upkeep + (runs - 24 / TIMETABLE.normal) * length * TIMETABLE.run
  return { passengers, tickets, freight, upkeep: cost, profit: tickets + freight - cost }
}
export const railMoney = (game: Rails) => game.railways.reduce((sum, r) => sum + railwayMoney(game, r).profit, 0)

const linesAt = (game: Rails, city: number) => game.railways.filter((r) => r.a === city || r.b === city)
/** Passengers in one day on all lines of a city. */
export const cityPassengers = (game: Rails, id: number) => linesAt(game, id).reduce((sum, r) => sum + railwayMoney(game, r).passengers, 0)

// Routes

/** The ways by rail from one city to another, the shortest first. */
export function ways(game: Rails, from: number, to: number): number[][] {
  const found: { stops: number[]; length: number }[] = []
  const go = (stops: number[], length: number) => {
    const here = stops.at(-1)!
    if (here === to) return void found.push({ stops, length })
    if (stops.length >= TIMETABLE.stops) return
    for (const r of linesAt(game, here)) {
      const next = r.a === here ? r.b : r.a
      if (!stops.includes(next)) go([...stops, next], length + railwayRoute(r).length)
    }
  }
  if (from !== to) go([from], 0)
  return found.sort((a, b) => a.length - b.length).slice(0, TIMETABLE.ways).map((w) => w.stops)
}

/** Why this train cannot run, or an empty text. */
export function whyNoTrain(game: Rails, stops: number[]) {
  if (stops.length < 2 || new Set(stops).size !== stops.length) return 'Choose where the train should go.'
  if (stops.length > TIMETABLE.stops) return `A train stops in ${TIMETABLE.stops} cities at most.`
  if (!linesOf(game.railways, stops).every(Boolean)) return 'These cities are not joined by rail.'
  const [there, back] = [stops.join(), [...stops].reverse().join()]
  if (game.trains.some((t) => t.stops.join() === there || t.stops.join() === back)) return 'This train runs already. Change how often it runs instead.'
  return ''
}

export const startTrain = (game: Game, stops: number[], every: number): Game | null =>
  whyNoTrain(game, stops) || !TIMETABLE.every.includes(every) ? null : { ...game, trains: [...game.trains, { id: game.nextId, stops, every }], nextId: game.nextId + 1 }
export const changeTrain = (game: Game, id: number, every: number): Game | null =>
  TIMETABLE.every.includes(every) && game.trains.some((t) => t.id === id) ? { ...game, trains: game.trains.map((t) => (t.id === id ? { ...t, every } : t)) } : null
export const stopTrain = (game: Game, id: number): Game | null => (game.trains.some((t) => t.id === id) ? { ...game, trains: game.trains.filter((t) => t.id !== id) } : null)

export const trainsAt = (game: Rails, city: number) => game.trains.filter((t) => t.stops.includes(city))
const nameOf = (game: Rails, id: number) => game.cities.find((c) => c.id === id)?.name ?? ''
/** "sahilganj via tajik", seen from one of its cities. */
export function routeText(game: Rails, stops: number[]) {
  const via = stops.slice(1, -1).map((id) => nameOf(game, id))
  return nameOf(game, stops.at(-1)!) + (via.length ? ` via ${via.join(' and ')}` : '')
}

/** Where the trains of a city go, and in which direction they leave. */
export const cityLinks = (game: Rails, id: number) => {
  const here = game.cities.find((c) => c.id === id)!
  return trainsAt(game, id).flatMap((t) => {
    const at = t.stops.indexOf(id)
    return [t.stops.slice(at), t.stops.slice(0, at + 1).reverse()]
      .filter((s) => s.length > 1)
      .map((stops) => {
        const next = game.cities.find((c) => c.id === stops[1])!
        return { name: routeText(game, stops), x: next.x - here.x, z: next.z - here.z }
      })
  })
}

// Stations

export interface StationFacts {
  level: number
  /** The city at the other end of the line of each platform. Empty platforms wait for a new line. */
  platforms: { line: number; city: string; x: number; z: number }[]
  free: number
  passengers: number
  money: number
}

/** The lowest level with a platform for each of these lines. */
export const levelFor = (lines: number) => STATION.levels.findIndex((l) => l.platforms >= lines) + 1 || STATION.levels.length

export function stationFacts(game: Rails, city: City): StationFacts {
  const lines = linesAt(game, city.id)
  const station = stationOf(city)
  const level = sizeOf(station)
  const platforms = lines.map((r) => {
    const other = game.cities.find((c) => c.id === (r.a === city.id ? r.b : r.a))!
    return { line: r.id, city: other.name, x: other.x - city.x, z: other.z - city.z }
  })
  return {
    level,
    platforms,
    free: Math.max(0, STATION.levels[level - 1].platforms - lines.length),
    passengers: cityPassengers(game, city.id),
    // Each line belongs to the stations at both ends.
    money: lines.reduce((sum, r) => sum + railwayMoney(game, r).profit / 2, 0) - numbersOf(station).upkeep,
  }
}

/** One train at the platform. Times are minutes of the day. */
export interface Departure {
  train: number
  platform: number
  to: string
  via: string
  from: string
  /** Minutes when it leaves. */
  leave: number
  /** The directions it comes from and goes to. */
  come: { x: number; z: number }
  go: { x: number; z: number }
}

/** All trains of one day in one station, in order. A platform has one train at a time, so some leave a little later. */
export function dayPlan(game: Rails, city: City): Departure[] {
  const { platforms } = stationFacts(game, city)
  const wanted: Departure[] = []
  for (const t of trainsAt(game, city.id)) {
    const at = t.stops.indexOf(city.id)
    const [before, after] = [t.stops.slice(0, at + 1).reverse(), t.stops.slice(at)]
    const trips = !at || at === t.stops.length - 1 ? [[at ? before : after, at ? before : after]] : [[before, after], [after, before]]
    trips.forEach(([from, to], n) => {
      const line = (stops: number[]) => platforms.find((p) => p.line === lineBetween(game.railways, city.id, stops[1])?.id)
      const [come, go] = [line(from), line(to)]
      if (!come || !go) return
      const step = t.every * 60
      const first = Math.floor(hash(t.id * 3.7 + n * 11.3, city.id * 1.9) * (step / 5)) * 5
      for (let minute = first; minute < 1440; minute += step) {
        wanted.push({ train: t.id, platform: platforms.indexOf(go) + 1, to: nameOf(game, to.at(-1)!), via: to.slice(1, -1).map((id) => nameOf(game, id)).join(', '), from: nameOf(game, from.at(-1)!), leave: minute, come, go })
      }
    })
  }
  wanted.sort((a, b) => a.leave - b.leave)
  const free = new Map<number, number>()
  const plan: Departure[] = []
  for (const d of wanted) {
    const leave = Math.max(d.leave, free.get(d.platform) ?? 0)
    if (leave > 1440 - TRAINS.apart) continue
    free.set(d.platform, leave + TRAINS.apart)
    plan.push({ ...d, leave })
  }
  return plan.sort((a, b) => a.leave - b.leave)
}

export const clockText = (minute: number) => {
  const m = Math.floor(((minute % 1440) + 1440) % 1440)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
