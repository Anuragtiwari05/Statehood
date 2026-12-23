import { RIVER } from './balance'
import type { Game } from './game'
import { RIVERS, LAKE } from './land'
import { nation, withWorld } from './nations'
import { smoothstep } from './noise'
import type { Work } from './works'

/** The river that Sangistan, the player and Zarkhez share: from the mountains into the lake, and out of it to the sea. */
export const SHARED = [RIVERS[4], RIVERS[0]]

/** General Varko's dam above the player's farms. */
export interface Dam {
  since: number
  /** The day when it is ready. */
  done: number
  /** Share of the water that it keeps. */
  takes: number
  /** He lets the water through until this day. */
  deal: number
  /** The player knows that it is ready. */
  told?: boolean
}

type Country = Partial<Pick<Game, 'world' | 'day'>>
/** Share of the river that is missing now, 0 to 1. */
export function missing({ world, day = 0 }: Country) {
  const dam = world?.dam
  if (!dam || day < dam.done || nation({ world: world! }, 1).fallen !== null) return 0
  // In a war no deal counts.
  return dam.deal > day && nation({ world: world! }, 1).war === null ? 0 : dam.takes
}

const near = new WeakMap<Work, number>()
/** How much a farm lives from the shared river, 0 to 1. */
export function onRiver(w: Work) {
  let all = near.get(w)
  if (all === undefined) {
    let d = Math.hypot(w.x - LAKE.x, w.z - LAKE.z) - LAKE.radius
    for (const river of SHARED) for (const p of river.points) d = Math.min(d, Math.hypot(p.x - w.x, p.z - w.z))
    near.set(w, (all = w.kind === 'farm' ? 1 - smoothstep(RIVER.reach * 0.4, RIVER.reach, d) : 0))
  }
  return all
}
/** What is left of the food of a farm. */
export function watered(w: Work, game: Country) {
  const gone = missing(game) * RIVER.hurts + ((game.world?.shares ?? 0) > (game.day ?? 0) ? RIVER.shared : 0)
  return gone ? 1 - onRiver(w) * Math.min(1, gone) : 1
}
export const riverFarms = (game: Pick<Game, 'works'>) => game.works.filter((w) => onRiver(w) > 0.3)

export const startDam = (game: Game, takes: number, deal = 0): Game => withWorld(game, { dam: { since: Math.floor(game.day), done: Math.floor(game.day) + RIVER.dam.days, takes, deal } })
export const damText = (game: Game) => {
  const dam = game.world.dam
  if (!dam) return ''
  const day = Math.floor(game.day)
  if (nation(game, 1).fallen !== null) return 'The dam is yours now. All of the water comes down.'
  if (day < dam.done) return `General Varko builds it. It is ready in ${dam.done - day} days, and then it keeps ${Math.round(dam.takes * 100)}% of the water.`
  if (missing(game) === 0) return `The gates are open for you for ${dam.deal - day} more days.`
  return `It keeps ${Math.round(dam.takes * 100)}% of the water. Your farms along the river grow up to ${Math.round(dam.takes * RIVER.hurts * 100)}% less.`
}
