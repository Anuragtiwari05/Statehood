import { AIRPORT } from './balance'
import { sizeOf } from './builds'
import { COUNTRIES } from './countries'
import type { City, Game } from './game'
import { hash } from './noise'

const DAY = 1440
/** Far countries. Only the second terminal has planes that fly so far. */
const FAR = ['Samarpur', 'Noor Jazeera', 'Barfistan', 'Falaknuma', 'Sahra Bay', 'Gulabnagar', 'Koh-e-Door', 'Nakhlistan']
/** Minutes that a gate is empty between two planes. */
const EMPTY = 75
/** Minutes between two planes that leave. */
const APART = 10

export interface Flight {
  number: string
  to: string
  gate: number
  /** Minutes when the plane comes to the gate, and when it leaves. come can lie on the day before. */
  come: number
  leave: number
  /** Another country. */
  abroad: boolean
}

/** Where planes from this city can fly: own cities with an airport, and neighbours without a war. */
export function placesToFly(game: Pick<Game, 'cities' | 'world'>, city: City) {
  const open = (c: City) => c.placed.some((p) => p.kind === 'airport')
  return {
    home: game.cities.filter((c) => c.id !== city.id && open(c)).map((c) => c.name),
    near: COUNTRIES.slice(1).filter((_, n) => game.world.nations[n]?.war === null && game.world.nations[n]?.fallen === null).map((c) => c.name),
  }
}

/** All flights of one day, in order. Each gate has one plane at a time. */
export function flightPlan(game: Pick<Game, 'cities' | 'world'>, city: City): Flight[] {
  const airport = city.placed.find((p) => p.kind === 'airport')
  if (!airport) return []
  const level = sizeOf(airport)
  const { gates, flights } = AIRPORT.levels[level - 1]
  const { home, near } = placesToFly(game, city)
  // Own cities come twice as often as other countries.
  const usual = [...home, ...near, ...home].map((name) => ({ name, abroad: near.includes(name) }))
  if (!usual.length) usual.push({ name: FAR[0], abroad: true })
  const far = FAR.map((name) => ({ name, abroad: true }))
  const each = Math.round(flights / gates)
  const apart = DAY / each
  const letters = city.name.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase() || 'ST'
  const plan: Flight[] = []
  for (let gate = 1; gate <= gates; gate++) {
    const list = gate > 8 ? far : usual
    const first = Math.round((hash(gate, city.id * 3.1) * apart) / 5) * 5
    for (let k = 0; k < each; k++) {
      const leave = Math.round((first + k * apart) / 5) * 5
      const to = list[(gate * 3 + k * 2 + Math.floor(k / list.length)) % list.length]
      plan.push({ number: `${letters} ${gate * 100 + k * 7 + 4}`, to: to.name, abroad: to.abroad, gate, come: leave - apart + EMPTY, leave: leave % DAY })
    }
  }
  plan.sort((a, b) => a.leave - b.leave)
  // Two planes never start at the same moment.
  for (let i = 1; i < plan.length; i++) if (plan[i].leave < plan[i - 1].leave + APART) plan[i].leave = plan[i - 1].leave + APART
  return plan.filter((f) => f.leave < DAY - APART)
}

export type FlightState = 'On time' | 'Boarding' | 'Last call' | 'Closed' | 'Leaving'
/** What the board says. minutes: until it leaves. */
export const flightState = (minutes: number): FlightState => (minutes > 45 ? 'On time' : minutes > 12 ? 'Boarding' : minutes > 3 ? 'Last call' : minutes > 0 ? 'Closed' : 'Leaving')
