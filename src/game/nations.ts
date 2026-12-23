import { GOV, RULES, WAR, WORLD } from './balance'
import { COUNTRIES } from './countries'
import type { Game } from './game'
import type { Gov } from './gov'
import { NEIGHBOUR_TOWNS } from './land'
import { clamp } from './noise'
import type { Dam } from './river'

/** The rules of the three ways to govern. */
export type Rule = keyof typeof RULES

/** What a leader remembers about the player. */
export interface Memory {
  day: number
  text: string
  good: boolean
}

/** One neighbour. Its number is its place in COUNTRIES. */
export interface Nation {
  trust: number
  hp: number
  soldiers: number
  deal: boolean
  ally: boolean
  /** Who stops the trade. */
  sanction: 'us' | 'them' | null
  loan: { sum: number; by: number } | null
  memory: Memory[]
  /** When the player last spoke with them about something. */
  talked: Record<string, number>
  /** The day of the last visit. After it their real strength is known. */
  visited: number | null
  /** A deal with this country that nobody told the player about. */
  secret: number | null
  /** Day when the war began. */
  war: number | null
  /** No new war before this day. */
  truce: number
  /** The player holds the whole land since this day. */
  fallen: number | null
  /** How quiet people are there, 0 to 100. */
  calm: number
  /** They have their own small government. */
  free: boolean
}

export interface Army {
  id: number
  owner: number
  men: number
  full: number
  x: number
  z: number
  /** The place or army it goes to. */
  target: string | null
  /** Fighting right now, for the picture. */
  busy?: boolean
}

export interface Strike {
  id: number
  from: { x: number; z: number }
  to: { x: number; z: number }
  owner: number
  start: number
}

/** Something that happened outside and waits for a decision. */
export interface News {
  id: number
  kind: 'insult' | 'rival' | 'spies' | 'flood' | 'secret' | 'debt' | 'demand' | 'peace' | 'port' | 'rebels' | 'join' | 'dam' | 'water'
  /** The neighbour. */
  from: number
  /** Another country in the story. */
  with?: number
  sum?: number
  city?: number
  day: number
}

export interface World {
  nations: Nation[]
  /** Health of the player's country, 0 to 100. */
  hp: number
  /** What the far countries think of the player. */
  respect: number
  news: News[]
  lastNews: number
  /** Decisions in a row that the player did not take. */
  silent: number
  /** 0 is the player. null means that the world council keeps it. */
  port: number | null
  /** Sangistan's dam on the shared river. */
  dam: Dam | null
  /** The player lets more water through to Zarkhez until this day. */
  shares: number
  trip: { to: number; until: number } | null
  /** The day of the last vote in the world council. */
  council: number
  armies: Army[]
  strikes: Strike[]
  planes: number
  /** Damage of places: what is left in percent, and when it is repaired. */
  hurt: Record<string, { hp: number; until: number }>
  /** The country that took the player's capital and won. */
  lost: number | null
}

export const newWorld = (): World => ({
  nations: WORLD.trust.map((trust, n) => ({ trust, hp: 100, soldiers: GOV.army.power[n], deal: false, ally: false, sanction: null, loan: null, memory: [], talked: {}, visited: null, secret: null, war: null, truce: 0, fallen: null, calm: 100, free: false })),
  hp: 100,
  respect: WORLD.respect,
  news: [],
  lastNews: 0,
  silent: 0,
  port: null,
  dam: null,
  shares: 0,
  trip: null,
  council: -999,
  armies: [],
  strikes: [],
  planes: 0,
  hurt: {},
  lost: null,
})

export const nation = (game: Pick<Game, 'world'>, n: number) => game.world.nations[n - 1]
export const leaderOf = (n: number) => COUNTRIES[n].leader
export const countryName = (game: { gov: Pick<Gov, 'name'> }, n: number) => (n ? COUNTRIES[n].name : game.gov.name || 'your country')
export const peopleOf = (n: number) => NEIGHBOUR_TOWNS.reduce((sum, t) => sum + (t.country === n ? t.population : 0), 0)
export const atWar = (game: Pick<Game, 'world'>) => game.world.nations.some((n) => n.war !== null)
/** Neighbours that still rule themselves. */
export const free = (game: Pick<Game, 'world'>) => [1, 2, 3, 4].filter((n) => nation(game, n).fallen === null)

export const withWorld = (game: Game, change: Partial<World>, money = 0): Game => ({ ...game, money: game.money + money, world: { ...game.world, ...change } })
export const withNation = (game: Game, n: number, change: Partial<Nation>): Game => withWorld(game, { nations: game.world.nations.map((o, i) => (i === n - 1 ? { ...o, ...change } : o)) })

/** A leader likes the player more or less, and may remember why. */
export function trust(game: Game, n: number, points: number, why?: string): Game {
  const o = nation(game, n)
  return withNation(game, n, { trust: clamp(o.trust + points, 0, 100), memory: why ? [...o.memory, { day: Math.floor(game.day), text: why, good: points >= 0 }].slice(-8) : o.memory })
}
export const tense = (game: Game, n: number, points: number): Game => ({ ...game, gov: { ...game.gov, tension: game.gov.tension.map((t, i) => (i === n - 1 ? clamp(t + points, 0, 100) : t)) } })
export const respect = (game: Game, points: number): Game => withWorld(game, { respect: clamp(game.world.respect + points, 0, 100) })

/** Where the tension with a neighbour goes by itself. */
export function tensionGoal(game: Game, n: number) {
  const o = nation(game, n)
  const T = WORLD.tension
  if (o.war !== null) return T.war
  if (o.fallen !== null) return 0
  return clamp(
    GOV.army.tension[n - 1] + (WORLD.trust[n - 1] - o.trust) * T.trust + (o.deal ? T.trade : 0) + (o.ally ? T.ally : 0) + (o.sanction ? T.sanction : 0) + (n === 1 && game.gov.guard ? T.guard : 0) + (game.world.port === 0 && n < 3 ? T.port : 0),
    0,
    100,
  )
}

/** Everything abroad costs more for a big country, and brings more. */
export const worth = (game: Pick<Game, 'cities'>, sum: number) => Math.round((sum * Math.max(1, game.cities.reduce((all, c) => all + c.population, 0) / WORLD.people)) / 10) * 10

/** Money in one day from trade with a neighbour. */
export function tradeWith(game: Pick<Game, 'cities' | 'world'>, n: number) {
  const people = game.cities.reduce((sum, c) => sum + c.population, 0)
  return Math.min(WORLD.trade.most, people * WORLD.trade.person) * WORLD.rich[n - 1]
}
/** Tax from captured land. */
export function landTax(game: Pick<Game, 'world'>, n: number) {
  const o = nation(game, n)
  return o.fallen === null ? 0 : (peopleOf(n) * WAR.land.tax * o.calm * (o.free ? 0.5 : 1)) / 100
}
/** Money of the world, for the list of income. */
export function worldLines(game: Pick<Game, 'cities' | 'world'>) {
  const all = [1, 2, 3, 4]
  const trade = all.reduce((sum, n) => sum + (nation(game, n).deal && !nation(game, n).sanction && nation(game, n).war === null ? tradeWith(game, n) : 0), 0)
  return [
    { id: 'trade', name: 'Trade with neighbours', amount: trade },
    { id: 'noor', name: WORLD.port.name, amount: game.world.port === 0 && !(game.world.hurt.noor?.hp === 0) ? worth(game, WORLD.port.money) : 0 },
    { id: 'lands', name: 'Tax from captured land', amount: all.reduce((sum, n) => sum + landTax(game, n), 0) },
  ]
}

/** What a leader would answer with, compared with the player's army. */
export const strength = (game: Pick<Game, 'gov' | 'world'>, n: number) => game.gov.soldiers / Math.max(1, nation(game, n).soldiers)
/** What the player knows about the army of a neighbour. */
export function knownArmy(game: Game, n: number) {
  const o = nation(game, n)
  if (o.visited !== null && game.day - o.visited < 720) return Math.round(o.soldiers / 100) * 100
  // Spies only guess.
  return Math.round((o.soldiers * [0.75, 1.2, 0.8, 0.6][n - 1]) / 1000) * 1000
}
