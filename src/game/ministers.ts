import { GOV, MINISTERS as M } from './balance'
import type { Game } from './game'
import { hasOffice, push, remember, stateOfCity, statesOf, withGov, type Gov } from './gov'
import { clamp, hash } from './noise'
import { promiseFor } from './politics'

/** Rules one state. */
export interface Minister {
  name: string
  /** Decides the face. */
  face: number
  /** From the player's own party. */
  own: boolean
  /** From 0, fights the player, to 100, stands beside the player. */
  support: number
  /** What the player did for the state or against it. It is forgotten slowly. */
  favour: number
  since: number
  /** Day of the last money from the player. */
  paid?: number
}
export type Stance = 'friend' | 'waits' | 'enemy'

/** The first six have the face of a woman, the others of a man. */
const FIRST = ['Rukhsana', 'Zainab', 'Nargis', 'Shabnam', 'Firoza', 'Mehrunnisa', 'Haider', 'Kamran', 'Faisal', 'Waqar', 'Sohail', 'Tariq']
const LAST = ['Qureshi', 'Mirza', 'Ansari', 'Rathore', 'Bukhari', 'Lodhi', 'Siddiqui', 'Chaudhry']

export function newMinister(state: number, day: number, own: boolean, others: Minister[] = []): Minister {
  const used = new Set(others.flatMap((m) => m.name.split(' ')))
  let [name, face] = ['', 0]
  for (let k = 0; k < 40 && (!name || name.split(' ').some((w) => used.has(w))); k++) {
    face = Math.floor(hash(state * 3 + k, day, 17) * FIRST.length)
    name = `${FIRST[face]} ${LAST[Math.floor(hash(state + 9, day + k * 5, 23) * LAST.length)]}`
  }
  return { name, face, own, support: own ? M.start.own : M.start.other, favour: 0, since: Math.floor(day) }
}
/** One for each state, for a new country and for old saves. */
export function firstMinisters(count: number, day = 0, have: Minister[] = []) {
  const all = have.slice(0, count)
  while (all.length < count) all.push({ ...newMinister(all.length, day, all.length % 3 !== 2, all), since: 0 })
  return all
}

export const stanceOf = (m: Minister): Stance => (m.support >= M.friend ? 'friend' : m.support <= M.enemy ? 'enemy' : 'waits')
const SIGN: Record<Stance, number> = { friend: 1, waits: 0, enemy: -1 }
/** From -1, every chief minister is against the player, to 1. */
export const backing = (gov: Pick<Gov, 'ministers'>) => (gov.ministers.length ? gov.ministers.reduce((s, m) => s + SIGN[stanceOf(m)], 0) / gov.ministers.length : 0)
/** Share of its money that a state holds back. Below 0 it gives more. */
export const heldBack = (m?: Minister) => (m ? (stanceOf(m) === 'enemy' ? M.holds : stanceOf(m) === 'friend' ? -M.gives : 0) : 0)

/** Where the support goes, when nothing else happens. */
export const supportGoal = (gov: Gov, n: number) => {
  const m = gov.ministers[n]
  return clamp(50 + ((gov.moods[n] ?? 50) - M.mood) * M.follows + (m.own || gov.rule === 'dictator' ? M.party : -M.party) + m.favour - gov.broken * M.broken, 0, 100)
}
export const ministersDay = (gov: Gov): Minister[] => gov.ministers.map((m, n) => ({ ...m, support: m.support + (supportGoal(gov, n) - m.support) * M.drift, favour: Math.abs(m.favour) < 0.1 ? 0 : m.favour * M.forget }))

const change = (game: Game, n: number, more: Partial<Minister>) => withGov(game, { ministers: game.gov.ministers.map((m, i) => (i === n ? { ...m, ...more } : m)) })
/** A chief minister likes the player more or less, at once and for some months. */
export function favour(game: Game, n: number, points: number): Game {
  const m = game.gov.ministers[n]
  return m ? change(game, n, { support: clamp(m.support + points / 2, 0, 100), favour: clamp(m.favour + points, -M.mostFavour, M.mostFavour) }) : game
}

/** People in the cities of a state. */
const townsfolk = (game: Game, n: number) => game.cities.reduce((s, c) => s + (stateOfCity(game.gov, c) === n ? c.population : 0), 0)
/** All people of a state, villages included. */
export const peopleIn = (game: Game, n: number) => townsfolk(game, n) + game.villages / statesOf(game.gov).length
export const grantCost = (game: Game, n: number) => Math.max(M.grant.least, Math.round((townsfolk(game, n) * M.grant.person) / 100) * 100)

// What the player can do

export function whyNoGrant(game: Game, n: number) {
  const wait = (game.gov.ministers[n].paid ?? -9999) + M.grant.again - game.day
  return wait > 0 ? `You gave money a short time ago. Wait ${Math.ceil(wait)} days.` : game.money < grantCost(game, n) ? 'You do not have enough money.' : ''
}
export function giveGrant(game: Game, n: number): Game | null {
  if (whyNoGrant(game, n)) return null
  const cost = grantCost(game, n)
  const now = favour(change(withGov(game, {}, -cost), n, { paid: Math.floor(game.day) }), n, M.grant.favour)
  return remember(push(now, { what: 'mood', points: M.grant.mood, until: game.day + M.grant.days, state: n }), `You gave ${cost.toLocaleString('en')} to the state of ${statesOf(game.gov)[n].name}.`, true)
}
export function whyNoPromise(game: Game, n: number) {
  return promiseFor(game, n) ? '' : 'The state needs nothing right now that you have not promised yet.'
}
export function promiseTo(game: Game, n: number): Game | null {
  const p = promiseFor(game, n)
  if (!p) return null
  return remember(favour(withGov(game, { promises: [...game.gov.promises, p] }), n, M.promise), `You promised ${game.gov.ministers[n].name}: ${p.text}.`)
}
export function whyNoDismiss(game: Game, n: number) {
  const { gov } = game
  if (gov.lost) return 'Your party has no majority, so you cannot do this.'
  if (gov.rule === 'dictator') return ''
  const wait = gov.ministers[n].since + M.dismiss.after - game.day
  if (wait > 0) return `People chose them only a short time ago. Wait ${Math.ceil(wait)} days.`
  if (hasOffice(game, 'court') && (gov.moods[n] ?? 50) >= M.dismiss.court) return 'The Supreme court would stop you. People in the state are not unhappy enough.'
  return ''
}
/** Send a chief minister home and put somebody of the own party there. */
export function dismiss(game: Game, n: number): Game | null {
  if (whyNoDismiss(game, n)) return null
  const old = game.gov.ministers[n]
  const next = newMinister(n, Math.floor(game.day) + 1, true, game.gov.ministers)
  const state = statesOf(game.gov)[n].name
  let now = withGov(game, { ministers: game.gov.ministers.map((m, i) => (i === n ? next : m)) })
  if (game.gov.rule !== 'dictator') {
    now = push(now, { what: 'mood', points: -M.dismiss.mood, until: game.day + M.dismiss.days, state: n })
    // The others wonder who is next.
    game.gov.ministers.forEach((m, i) => (now = i === n || m.own ? now : favour(now, i, -M.dismiss.others)))
  }
  return remember(now, `You sent ${old.name} home. ${next.name} is chief minister of ${state} now.`, false)
}

/** After an election every state may get somebody new. */
export function chosenBy(gov: Gov, states: { won: number; all: number }[], day: number): Minister[] {
  const all: Minister[] = []
  states.forEach((s, n) => {
    const own = s.all > 0 ? s.won / s.all >= 0.5 : (gov.moods[n] ?? 50) >= 50
    const old = gov.ministers[n]
    all.push(old && old.own === own ? old : newMinister(n, day, own, [...all, ...gov.ministers]))
  })
  return all
}
/** Everybody who listens to one person only. */
export const ownPeople = (gov: Gov, day: number) => gov.ministers.map((m, n) => (m.own ? m : newMinister(n, day, true, gov.ministers)))

/** What they say when the player calls. */
export function says(game: Game, n: number): string {
  const m = game.gov.ministers[n]
  const mood = game.gov.moods[n] ?? 50
  const p = promiseFor(game, n)
  const wish = p ? `${p.text}, and I will not forget it.` : 'We have all that we need for now.'
  const state = statesOf(game.gov)[n].name
  switch (stanceOf(m)) {
    case 'friend':
      return mood >= 55 ? `People in ${state} are happy with you, and so am I. ${wish}` : `I stand beside you, but people here lose patience. ${wish}`
    case 'waits':
      return `I am not your enemy. But ${state} comes first for me. ${wish}`
    case 'enemy':
      return mood < 45 ? `Look at the streets of ${state}! People are angry, and I am with them. ${p ? `${p.text}. Then we can talk.` : 'Words are not enough.'}` : `Why should I help you? You only call before an election. ${p ? `${p.text}. Then we can talk.` : ''}`
  }
}
export const STANCES: Record<Stance, string> = { friend: 'supports you', waits: 'waits and sees', enemy: 'is against you' }
/** What the chief ministers change in parliament, in shares of the votes. */
export const votesFrom = (gov: Pick<Gov, 'ministers'>) => ({ own: backing(gov) * M.votes.own, other: backing(gov) * M.votes.other })
export const seatsFrom = (gov: Pick<Gov, 'ministers' | 'seats'>) => Math.round(votesFrom(gov).own * gov.seats + votesFrom(gov).other * (GOV.seats - gov.seats))
