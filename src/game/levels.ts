import { AIRPORT, STATION } from './balance'
import { effects, isStop, levelsOf, numbersOf, sizeOf } from './builds'
import type { City, Game, Placed } from './game'
import { stationFacts } from './timetable'

export interface StopFacts {
  level: number
  /** Platforms or gates. */
  places: number
  /** Platforms without a line. */
  free: number
  passengers: number
  money: number
  upkeep: number
  /** Points for the Transport part of the city score. */
  transport: number
}

/** The numbers on the card of a station or an airport. */
export function stopFacts(game: Pick<Game, 'cities' | 'railways' | 'trains'>, city: City, placed: Placed): StopFacts {
  const level = sizeOf(placed)
  const { upkeep, transport = 0 } = numbersOf(placed)
  if (placed.kind === 'station') {
    const facts = stationFacts(game, city)
    return { level, places: STATION.levels[level - 1].platforms, free: facts.free, passengers: facts.passengers, money: facts.money, upkeep, transport }
  }
  const { perPerson, income } = effects([placed])
  const visitors = city.population * perPerson
  return { level, places: AIRPORT.levels[level - 1].gates, free: 0, passengers: visitors / AIRPORT.ticket, money: visitors + income - upkeep, upkeep, transport }
}

/** The same numbers after the work on the next level. */
export function nextFacts(game: Pick<Game, 'cities' | 'railways' | 'trains'>, city: City, placed: Placed): StopFacts | null {
  if (!isStop(placed.kind) || !levelsOf(placed.kind)[sizeOf(placed)]) return null
  const after: Placed = { ...placed, size: sizeOf(placed) + 1, upgrade: undefined }
  const grown = { ...city, placed: city.placed.map((p) => (p === placed ? after : p)) }
  return stopFacts({ ...game, cities: game.cities.map((c) => (c.id === city.id ? grown : c)) }, grown, after)
}

/** What people see on each level. */
export const LEVEL_TEXT = {
  station: ['2 platforms and a simple roof.', '3 platforms, a longer roof and a footbridge.', '4 platforms under one roof, and an upper floor with a waiting hall and a food court.', '6 platforms under a grand glass roof, and two upper floors.'],
  airport: ['1 runway, 2 gates, one floor.', '4 gates, and an upper floor for departures.', '8 gates, a second runway and a bigger roof.', '12 gates, a second terminal and flights to far countries.'],
}
