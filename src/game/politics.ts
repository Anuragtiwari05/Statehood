import { GOV, POLITICS, RULES } from './balance'
import type { Game } from './game'
import { capitalOf, happiness, push, remember, statesOf, stateOfCity, withGov } from './gov'
import { chosenBy, ownPeople } from './ministers'
import { respect, trust, type Rule } from './nations'
import { clamp, hash } from './noise'
import { checkPromises, OPPOSITION, wanted, type Promised } from './parliament'

/** What the player said to one state before an election. */
export interface Speech {
  state: number
  about: 'record' | 'promise'
  text: string
}
/** The weeks before a vote. */
export interface Election {
  day: number
  speeches: Speech[]
}
export interface Outcome {
  day: number
  seats: number
  /** Seats won and all seats of each state. */
  states: { name: string; won: number; all: number }[]
  end: 'won' | 'coalition' | 'lost'
  /** What the helpers of a coalition want. */
  asks: Promised | null
}

export const RULE_TEXT: Record<Rule, { name: string; good: string; bad: string }> = {
  democracy: { name: 'Democracy', good: 'People are happier and pay more tax.', bad: 'Every bill needs votes.' },
  socialist: { name: 'Socialist', good: 'Hospitals and schools cost 30% less.', bad: 'Factories earn 15% less.' },
  dictator: { name: 'Dictatorship', good: 'Bills pass at once, and the army is cheap.', bad: 'People are unhappy and can rise against you.' },
}
export const ruleOf = (game: Pick<Game, 'gov'>) => RULES[game.gov.rule]
/** Nobody listens to a government that lost, until people vote again. */
export const weakGov = (game: Pick<Game, 'gov'>) => game.gov.lost
export const daysToVote = (game: Game) => (game.gov.election ? Math.max(0, Math.ceil(game.gov.election.day - game.day)) : null)

/** People and seats of each state. */
function statePeople(game: Game) {
  const states = statesOf(game.gov)
  const people = states.map(() => game.villages / states.length)
  for (const c of game.cities) people[stateOfCity(game.gov, c)] += c.population
  const all = people.reduce((a, b) => a + b, 0) || 1
  const exact = people.map((p) => (p / all) * GOV.seats)
  const seats = exact.map(Math.floor)
  // The seats that are left go to the largest rests.
  exact.map((e, n) => ({ n, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest).slice(0, GOV.seats - seats.reduce((a, b) => a + b, 0)).forEach((r) => seats[r.n]++)
  return states.map((s, n) => ({ name: s.name, people: people[n], seats: seats[n] }))
}

/** Share of the votes that the player's party gets in one state. */
export function shareIn(game: Game, state: number) {
  const P = POLITICS
  const mood = game.gov.moods[state] ?? 50
  const speech = (game.gov.election?.speeches ?? []).filter((s) => s.state === state).reduce((sum, s) => sum + (s.about === 'promise' ? P.promise : (mood - 48) * P.record * 2 + P.speech / 2), 0)
  return clamp(P.share + (mood - 50) * P.mood + speech - game.gov.broken * P.broken, P.least, P.most)
}
/** What the papers expect today. */
export const forecast = (game: Game) => statePeople(game).map((s, n) => ({ name: s.name, all: s.seats, won: Math.round(s.seats * shareIn(game, n)) }))

/** Something real that the player can promise to a state: the worst problem of its cities. */
export function promiseFor(game: Game, state: number): Promised | null {
  const cities = game.cities.filter((c) => stateOfCity(game.gov, c) === state)
  const p = cities.length ? wanted({ ...game, cities, gov: { ...game.gov, tax: GOV.tax.least } }) : null
  if (p) return { ...p, by: Math.floor(game.day) + GOV.promiseDays * 2 }
  const lower = game.gov.tax - 1
  const taken = game.gov.promises.some((o) => o.kind === 'tax')
  return lower >= GOV.tax.least && !taken ? { kind: 'tax', tax: lower, since: Math.floor(game.day), by: Math.floor(game.day) + GOV.promiseDays * 2, text: `Bring the tax down to ${lower}%` } : null
}

export function speak(game: Game, state: number, about: Speech['about']): Game | null {
  const e = game.gov.election
  if (!e || e.speeches.length >= POLITICS.speeches || e.speeches.some((s) => s.state === state && s.about === about)) return null
  const promise = about === 'promise' ? promiseFor(game, state) : null
  if (about === 'promise' && !promise) return null
  const speech: Speech = { state, about, text: promise?.text ?? 'What we have done' }
  return withGov(game, { election: { ...e, speeches: [...e.speeches, speech] }, promises: promise ? [...game.gov.promises, promise] : game.gov.promises })
}

/** The day of the vote. */
export function holdElection(game: Game): Game {
  const luck = (n: number) => (hash(n * 11 + 3, Math.floor(game.day), game.seed % 997) - 0.5) * 0.06
  const states = statePeople(game).map((s, n) => ({ name: s.name, all: s.seats, won: Math.round(s.seats * clamp(shareIn(game, n) + luck(n), POLITICS.least, POLITICS.most)) }))
  const seats = states.reduce((sum, s) => sum + s.won, 0)
  const end = seats >= POLITICS.win ? 'won' : seats >= POLITICS.coalition ? 'coalition' : 'lost'
  const outcome: Outcome = { day: Math.floor(game.day), seats, states, end, asks: end === 'coalition' ? wanted(game) : null }
  let now = withGov(game, { election: null, outcome, broken: 0, seats, lost: end !== 'won', ministers: chosenBy(game.gov, states, game.day) })
  if (end === 'won') return remember(push(withGov(now, { nextElection: game.day + POLITICS.every }), { what: 'mood', points: 5, until: game.day + 120 }), `You won the election with ${seats} of ${GOV.seats} seats.`, true)
  now = withGov(now, { nextElection: game.day + POLITICS.again })
  return remember(now, end === 'lost' ? `You lost the election. Your party has only ${seats} seats. ${OPPOSITION} blocks every bill until people vote again.` : `No party won the election. You have ${seats} seats and need helpers.`, false)
}

/** Say yes or no to the small party that wants to help. */
export function coalition(game: Game, yes: boolean): Game | null {
  const o = game.gov.outcome
  if (o?.end !== 'coalition' || !game.gov.lost) return null
  if (!yes) return withGov(game, { outcome: { ...o, end: 'lost' } })
  const now = withGov(game, { lost: false, seats: Math.min(GOV.seats, o.seats + POLITICS.helpers), nextElection: game.day + POLITICS.every, outcome: null, promises: o.asks ? [...game.gov.promises, { ...o.asks, by: Math.floor(game.day) + GOV.promiseDays }] : game.gov.promises })
  return remember(now, `A small party helps you to govern.${o.asks ? ` You promised: ${o.asks.text}.` : ''}`, true)
}

/** Rule without a vote, or give the power back. */
export function changeRule(game: Game, rule: Rule): Game {
  const old = game.gov.rule
  if (rule === old) return game
  let now = withGov(game, { rule, anger: 0 })
  if (rule === 'dictator') {
    now = withGov(now, { election: null, lost: false, outcome: null, ministers: ownPeople(now.gov, game.day) })
    now = push(now, { what: 'mood', points: POLITICS.seize.mood, until: game.day + POLITICS.seize.days })
    for (const n of [2, 3, 4]) now = trust(now, n, -POLITICS.seize.trust, 'You took power without a vote.')
    now = respect(trust(now, 1, POLITICS.seize.trust / 2, 'You took power with a strong hand.'), -18)
    return remember(now, 'You took all the power. There are no more elections.', false)
  }
  if (old === 'dictator') {
    now = push(withGov(now, { nextElection: game.day + POLITICS.campaign }), { what: 'mood', points: 13, until: game.day + 240 })
    return remember(respect(now, 12), 'You gave the power back to the people. They will vote soon.', true)
  }
  return remember(now, rule === 'socialist' ? 'The country is socialist from today.' : 'The country is a free market again from today.', true)
}

/** Elections and anger, one day later. Only while the player is here. */
export function politicsDay(game: Game): Game {
  const { gov } = game
  if (!game.cities.length) return game
  if (gov.rule === 'dictator') {
    const R = POLITICS.revolt
    const anger = clamp(gov.anger + (happiness(game) < R.happy ? 1 : -1), 0, R.days)
    if (anger < R.days) return anger === gov.anger ? game : withGov(game, { anger })
    let now = withGov(game, { rule: 'democracy', anger: 0, seats: R.seats, lost: true, nextElection: game.day + POLITICS.again, outcome: null, revolt: Math.floor(game.day) }, -Math.max(0, game.money) * R.money)
    now = push(now, { what: 'mood', points: 14, until: game.day + 200 }, { what: 'work', points: 0.3, until: game.day + 20, city: capitalOf(game)?.id })
    return remember(now, 'The people rose against you and took the parliament. You are only one of many again.', false)
  }
  if (!gov.election) {
    // A vote is never held while the player was away.
    if (game.day < gov.nextElection - POLITICS.campaign) return game
    return withGov(game, { election: { day: Math.max(gov.nextElection, Math.floor(game.day) + POLITICS.campaign), speeches: [] }, outcome: null })
  }
  return game.day >= gov.election.day ? holdElection(checkPromises(game)) : game
}
