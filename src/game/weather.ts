import { WEATHER } from './balance'
import { hash } from './noise'

export type Bad = 'drought' | 'heat' | 'rain'
export interface WeatherEvent {
  kind: Bad
  from: number
  to: number
}

const YEAR = WEATHER.seasonDays * 4
const KINDS: Bad[] = ['drought', 'heat', 'rain']
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter']

/** 0 is spring, 3 is winter. */
export const seasonAt = (day: number) => Math.floor((Math.floor(day) % YEAR) / WEATHER.seasonDays)

/** The bad weather of one year. The same country always gets the same weather. */
export function yearEvents(seed: number, year: number): WeatherEvent[] {
  return KINDS.flatMap((kind, n) => {
    const w = WEATHER[kind]
    const luck = (k: number) => hash(year * 7 + k, n * 5 + 1, seed)
    // Nobody can be ready for a drought in the first year.
    if (luck(1) > w.chance || (year === 0 && kind === 'drought')) return []
    const from = year * YEAR + Math.round(w.from + luck(2) * (w.to - w.from))
    return [{ kind, from, to: from + Math.round(w.days[0] + luck(3) * (w.days[1] - w.days[0])) }]
  })
}

export interface Weather {
  season: number
  /** What is happening today. */
  now: WeatherEvent[]
  /** What comes in the next days. */
  soon: WeatherEvent[]
}

let last: { seed: number; day: number; weather: Weather } | null = null
export function weatherAt(seed: number, day: number): Weather {
  const today = Math.floor(day)
  if (last && last.seed === seed && last.day === today) return last.weather
  const events = yearEvents(seed, Math.floor(today / YEAR))
  const weather = {
    season: seasonAt(today),
    now: events.filter((e) => today >= e.from && today < e.to),
    soon: events.filter((e) => today < e.from && today >= e.from - WEATHER.warning),
  }
  last = { seed, day: today, weather }
  return weather
}
