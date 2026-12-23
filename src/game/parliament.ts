import { DEMANDS, GOV, LAWS, MINISTERS, SERVICE, type LawNumbers } from './balance'
import { BUILDS, sizeOf, type Service } from './builds'
import type { City, Game } from './game'
import { happiness, hasOffice, push, remember, stateOfCity, statesOf, withGov, type LawId } from './gov'
import { problems, stateOf } from './growth'
import { favour, newMinister, votesFrom } from './ministers'
import { changeRule } from './politics'
import { clamp, hash } from './noise'

export const OPPOSITION = 'Nawab Sikandar'

/** Something the player said they would do. */
export interface Promised {
  text: string
  kind: 'service' | 'train' | 'tax' | 'state'
  city?: number
  service?: Service
  size?: number
  tax?: number
  since: number
  by: number
}

export const LAW_TEXT: Record<LawId, { name: string; about: string }> = {
  meals: { name: 'Free school meals', about: 'Children learn better and families are happier. It costs money every day.' },
  hours: { name: 'Eight-hour working day', about: 'People are much happier, but the country earns a little less tax.' },
  homes: { name: 'Cheap homes', about: 'New homes go up faster, so cities grow faster. It costs money every day.' },
  buses: { name: 'City buses', about: 'Less traffic in every city. It costs money every day.' },
  rivers: { name: 'Clean rivers', about: 'Factories must clean their water. Life is healthier, factories earn less.' },
  farmers: { name: 'Fair prices for farmers', about: 'Farms grow more food, but food costs more in the cities.' },
  troops: { name: 'Bigger army', about: 'Each army base can train half as many soldiers again. Neighbours do not like it.' },
  silence: { name: 'Ban on protests', about: 'Nobody may protest, and fewer people write to you. People hate it.' },
  land: { name: 'Take land without paying', about: 'New land for cities costs half. The owners get nothing, and people hate it.' },
}

/** What the player brings to parliament. */
export interface Bill {
  kind: 'law' | 'end' | 'tax' | 'state' | 'rule'
  law?: LawId
  /** The new tax in percent. */
  tax?: number
  /** Capital and name of the new state. */
  city?: number
  name?: string
  /** Made softer: it does less, but more members like it. */
  soft: boolean
  /** The player promises what the opposition asks for. */
  promise: boolean
}

export const softTax = (game: Game, b: Bill) => (b.soft ? Math.round(game.gov.tax + (b.tax! - game.gov.tax) * GOV.soft) : b.tax!)

export function billName(game: Game, b: Bill) {
  if (b.kind === 'tax') return `Tax of ${softTax(game, b)}%`
  if (b.kind === 'state') return `New state: ${b.name || 'no name yet'}`
  if (b.kind === 'rule') return game.gov.rule === 'socialist' ? 'Back to the free market' : 'A socialist country'
  return b.kind === 'end' ? `End the law: ${LAW_TEXT[b.law!].name}` : LAW_TEXT[b.law!].name
}

/** From -1 to 1. */
export function popular(game: Game, b: Bill) {
  if (b.kind === 'tax') return clamp((game.gov.tax - b.tax!) * 0.15, -1, 1)
  if (b.kind === 'state') return -0.15
  if (b.kind === 'rule') return game.gov.rule === 'socialist' ? 0 : 0.12
  return LAWS[b.law!].popular * (b.kind === 'end' ? -1 : 1)
}

/** Why the Supreme court would stop this, or an empty text. */
export function unfair(game: Game, b: Bill) {
  if (b.kind === 'tax' && softTax(game, b) > GOV.tax.fair) return `More than ${GOV.tax.fair}% tax takes too much from poor families.`
  if (b.kind !== 'law' || !(LAWS[b.law!] as LawNumbers).unfair) return ''
  return b.law === 'silence' ? 'Everybody has the right to say what they think.' : 'Nobody may take land without paying for it.'
}

/** What the opposition says. It looks at what is wrong in the country right now. */
export function objection(game: Game, b: Bill) {
  const { gov } = game
  if (b.kind === 'state') return 'If one city gets its own state, every city will want one. Who pays for all these offices?'
  if (b.kind === 'tax') return gov.inflation > 6 ? 'Prices go up every month, and now you want more tax as well?' : game.money > 50_000 ? 'The country has plenty of money. Why do you need more from the people?' : 'You ask people to pay more. First show us what they got for the last tax.'
  if (b.kind === 'rule') return gov.rule === 'socialist' ? 'And who pays for the hospital when a poor family is sick?' : 'The state will own every factory, and they will all lose money. Is that your plan?'
  if (b.kind === 'end') return 'People got used to this law. Many of them will be angry.'
  const law = LAWS[b.law!] as LawNumbers
  if (law.unfair) return 'This is not a law, this is stealing from our own people. We will fight it.'
  if (b.law === 'troops') return 'You buy soldiers while our cities need schools and hospitals.'
  if (law.person && game.money < 3000) return 'The country has no money for this. Who will pay?'
  if (law.prices) return gov.inflation > 5 ? 'Food is too expensive already, and you make it worse.' : 'People in the cities will pay for this at the market.'
  if (law.goods) return 'Factories will earn less, and then they will send workers home.'
  if (law.tax) return 'If people work less, the country earns less. Did you count that?'
  return happiness(game) < 45 ? 'People have bigger worries than this. You do not listen to them.' : 'A nice idea, but it costs money every single day.'
}

/** What the opposition wants for its votes: the worst thing that can really be fixed. */
export function wanted(game: Game): Promised | null {
  const by = Math.floor(game.day) + GOV.promiseDays
  const since = Math.floor(game.day)
  const open = (p: Promised) => !game.gov.promises.some((o) => o.kind === p.kind && o.city === p.city && o.service === p.service)
  const list: (Promised & { points: number })[] = []
  for (const c of game.cities) {
    for (const p of problems(c, stateOf(game, c))) {
      if (!p.service || p.points < 1.5) continue
      const built = c.placed.find((x) => x.kind === p.service)
      const size = built ? sizeOf(built) + 1 : 1
      if (size > SERVICE.serves.length) continue
      const thing = BUILDS[p.service].name.toLowerCase()
      list.push({ kind: 'service', city: c.id, service: p.service, size, since, by, points: p.points + 2, text: built ? `Make the ${thing} in ${c.name} bigger` : `Build a ${thing} in ${c.name}` })
    }
    const alone = !game.railways.some((r) => r.a === c.id || r.b === c.id)
    if (alone && game.cities.length > 1 && c.population > DEMANDS.trainPeople) list.push({ kind: 'train', city: c.id, since, by, points: 2, text: `Bring the railway to ${c.name}` })
  }
  if (game.gov.tax > GOV.tax.least + 1) list.push({ kind: 'tax', tax: game.gov.tax - 1, since, by, points: game.gov.tax > GOV.tax.normal ? 6 : 0.5, text: `Bring the tax down to ${game.gov.tax - 1}%` })
  const best = list.filter(open).sort((a, b) => b.points - a.points)[0]
  if (!best) return null
  const { points, ...promise } = best
  return promise
}

export function kept(game: Game, p: Promised) {
  if (p.kind === 'tax') return game.gov.tax <= p.tax!
  if (p.kind === 'state') return game.gov.states.some((s) => s.city === p.city)
  if (p.kind === 'train') return game.railways.some((r) => r.a === p.city || r.b === p.city)
  const built = game.cities.find((c) => c.id === p.city)?.placed.find((x) => x.kind === p.service)
  return !!built && sizeOf(built) >= p.size!
}

/** Chance that a member of the own party, and of the opposition, says yes. */
function chances(game: Game, b: Bill) {
  const V = GOV.vote
  const like = popular(game, b)
  const promise = b.promise && !(b.kind === 'tax' && b.tax! > game.gov.tax && wanted(game)?.kind === 'tax')
  const states = votesFrom(game.gov)
  return {
    own: clamp(V.own + states.own + (happiness(game) - 50) * V.happy + like * V.popularOwn + (b.soft ? V.softOwn : 0) + (promise ? V.promiseOwn : 0), 0.05, 0.98),
    other: clamp(V.other + states.other + like * V.popularOther + (b.soft ? V.softOther : 0) + (promise ? V.promiseOther : 0), 0.01, 0.95),
  }
}

/** How many members will say yes, more or less. */
export function support(game: Game, b: Bill) {
  const c = chances(game, b)
  return Math.round(c.own * game.gov.seats + c.other * (GOV.seats - game.gov.seats))
}

/** Every member votes. The first ones are the player's own party. */
export function votes(game: Game, b: Bill): boolean[] {
  const c = chances(game, b)
  const day = Math.floor(game.day) + game.gov.history.length * 131
  return Array.from({ length: GOV.seats }, (_, n) => hash(n * 3 + 1, day, (b.law?.length ?? 0) + (b.tax ?? 0) + (b.city ?? 0)) < (n < game.gov.seats ? c.own : c.other))
}

export function billProblem(game: Game, b: Bill) {
  if (!hasOffice(game, 'parliament')) return 'Build a parliament in your capital first.'
  if (game.gov.lost) return 'Your party has no majority. No bill passes until people vote again.'
  if (b.kind === 'state') {
    if (!b.name?.trim()) return 'Give the new state a name.'
    if (statesOf(game.gov).some((s) => s.name.toLowerCase() === b.name!.trim().toLowerCase())) return 'There is a state with this name already.'
  }
  if (b.kind === 'tax' && b.tax === game.gov.tax) return 'This is the tax that you have now.'
  return ''
}

export interface Result {
  game: Game
  votes: boolean[]
  yes: number
  passed: boolean
  /** The court stopped it. */
  blocked: string
}

/** The vote, and everything that follows from it. */
export function vote(game: Game, b: Bill): Result | null {
  if (billProblem(game, b)) return null
  // A dictator only signs.
  if (game.gov.rule === 'dictator') return { game: remember(enact(game, b), `You signed: ${billName(game, b)}. Nobody was asked.`), votes: Array(GOV.seats).fill(true), yes: GOV.seats, passed: true, blocked: '' }
  const list = votes(game, b)
  const yes = list.filter(Boolean).length
  const passed = yes > GOV.seats / 2
  const name = billName(game, b)
  let now = game
  // The promise counts even when the vote is lost.
  const promise = b.promise ? wanted(game) : null
  if (promise) now = withGov(now, { promises: [...now.gov.promises, promise] })
  if (!passed) {
    now = remember(push(now, { what: 'mood', points: -GOV.failMood, until: game.day + 60 }), `Parliament said no: ${name}. ${yes} of ${GOV.seats} votes.`, false)
    return { game: now, votes: list, yes, passed, blocked: '' }
  }
  const why = hasOffice(game, 'court') ? unfair(game, b) : ''
  if (why) {
    const note = { day: Math.floor(game.day), text: `${name}. ${why}`, good: false }
    now = remember(withGov(now, { blocked: [...now.gov.blocked, note].slice(-12) }), `The Supreme court stopped a bill: ${name}.`, false)
    return { game: now, votes: list, yes, passed, blocked: why }
  }
  return { game: remember(enact(now, b), `Parliament said yes: ${name}. ${yes} of ${GOV.seats} votes.`, true), votes: list, yes, passed, blocked: '' }
}

function enact(game: Game, b: Bill): Game {
  const { gov } = game
  if (b.kind === 'tax') return withGov(game, { tax: clamp(softTax(game, b), GOV.tax.least, GOV.tax.most) })
  if (b.kind === 'law') return withGov(game, { laws: [...gov.laws.filter((l) => l.id !== b.law), { id: b.law!, soft: b.soft, since: Math.floor(game.day) }] })
  if (b.kind === 'rule') return changeRule(game, gov.rule === 'socialist' ? 'democracy' : 'socialist')
  if (b.kind === 'end') return withGov(game, { laws: gov.laws.filter((l) => l.id !== b.law) })
  const city = game.cities.find((c) => c.id === b.city)
  if (!city) return game
  const old = stateOfCity(gov, city)
  const next = withGov(game, { states: [...gov.states, { name: b.name!.trim().slice(0, 18), x: city.x, z: city.z, city: city.id }], moods: [...gov.moods, gov.moods[old]], ministers: [...gov.ministers, { ...newMinister(gov.moods.length, game.day, true, gov.ministers), support: 72, favour: MINISTERS.kept }], wish: gov.wish === city.id ? null : gov.wish })
  return push(next, { what: 'mood', points: DEMANDS.yes * 2, until: game.day + 360, state: next.gov.moods.length - 1 })
}

/** Cities that could be the capital of a new state. */
export const stateCities = (game: Game) => game.cities.filter((c: City) => !c.capital && !game.gov.states.some((s) => s.city === c.id))

/** Kept and broken promises. */
export function checkPromises(game: Game): Game {
  let now = game
  for (const p of game.gov.promises) {
    const done = kept(now, p)
    if (!done && game.day < p.by) continue
    now = withGov(now, { promises: now.gov.promises.filter((o) => o !== p) })
    const state = p.city ? stateOfCity(now.gov, now.cities.find((c) => c.id === p.city)!) : undefined
    if (state !== undefined) now = favour(now, state, done ? MINISTERS.kept : MINISTERS.notKept)
    now = done
      ? remember(push(now, { what: 'mood', points: DEMANDS.yes, until: game.day + DEMANDS.moodDays, state }), `You kept your promise: ${p.text}.`, true)
      : remember(withGov(push(now, { what: 'mood', points: DEMANDS.no * 1.4, until: game.day + DEMANDS.moodDays * 1.5, state }), { seats: Math.max(GOV.leastOwn, now.gov.seats - DEMANDS.lostSeats), broken: now.gov.broken + 1 }), `You broke your promise: ${p.text}. Your party lost ${DEMANDS.lostSeats} seats.`, false)
  }
  return now
}

