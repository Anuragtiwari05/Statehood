import { GOV, LAWS, MONEY, POLITICS, RULES, TIME, WEAR, WORKS, type LawNumbers } from './balance'
import { effects, isKind, isService, numbers, serviceCost, sizeOf, trainedSoldiers } from './builds'
import { regionAt, STATES, type Region } from './countries'
import type { City, Game, Placed } from './game'
import { scores } from './growth'
import { firstMinisters, heldBack, ministersDay, type Minister } from './ministers'
import { tensionGoal, worldLines, type Rule } from './nations'
import { clamp } from './noise'
import { railwayMoney } from './timetable'
import type { Demand } from './demands'
import type { Promised } from './parliament'
import type { Election, Outcome } from './politics'
import { PLAIN, type Rules } from './rules'
import { supply, workCost, workUpkeep, type Supply } from './works'

export type Style = 'indian' | 'american' | 'british'
export type LawId = keyof typeof LAWS

/** How the money of a year is shared, in percent. Together 100. */
export interface Budget {
  health: number
  education: number
  railways: number
  army: number
}

/** Something that people feel for a while. */
export interface Push {
  what: 'mood' | 'living' | 'roads' | 'work' | 'prices'
  points: number
  until: number
  /** Only in this state or city. Everywhere when both are missing. */
  state?: number
  city?: number
}

export interface Note {
  day: number
  text: string
  good?: boolean
}

/** A state that the parliament made. Its city is its capital. */
export interface NewState extends Region {
  city: number
}

/** Everything about how the country is run. */
export interface Gov {
  /** Percent. */
  tax: number
  interest: number
  inflation: number
  /** Percent of inflation that comes from printed money. */
  printed: number
  loan: number
  budget: Budget | null
  /** Last game year with a budget day. */
  budgetYear: number
  /** Repair everything once a month without asking. */
  repairs: boolean
  style: Style
  /** Members of the player's party, out of 100. */
  seats: number
  laws: { id: LawId; soft: boolean; since: number }[]
  /** Happiness in each state, 0 to 100. */
  moods: number[]
  /** The chief minister of each state. */
  ministers: Minister[]
  pushes: Push[]
  states: NewState[]
  /** The city whose people wait for a vote about their own state. */
  wish: number | null
  demands: Demand[]
  lastLetter: number
  /** When each wish was answered last, so that nobody asks again too soon. */
  asked: Record<string, number>
  promises: Promised[]
  history: Note[]
  /** Bills that the court stopped. */
  blocked: Note[]
  soldiers: number
  /** Soldiers stand at the border with Sangistan. */
  guard: boolean
  /** Tension with each neighbour, 0 to 100. */
  tension: number[]
  /** Name of the country. */
  name: string
  rule: Rule
  election: Election | null
  /** The last vote, until the player has seen it. */
  outcome: Outcome | null
  nextElection: number
  /** Promises broken since the last election. */
  broken: number
  /** The party has no majority. No bill can pass until the next vote. */
  lost: boolean
  /** Days of anger under a dictator. */
  anger: number
  /** The day when people took the parliament, until the player has seen it. */
  revolt: number | null
}

export const newGov = (): Gov => ({
  tax: GOV.tax.normal,
  interest: GOV.interest.normal,
  inflation: GOV.inflation.normal,
  printed: 0,
  loan: 0,
  budget: null,
  budgetYear: -1,
  repairs: false,
  style: 'american',
  seats: GOV.own,
  laws: [],
  moods: STATES.map(() => GOV.mood.base),
  ministers: firstMinisters(STATES.length),
  pushes: [],
  states: [],
  wish: null,
  demands: [],
  lastLetter: 0,
  asked: {},
  promises: [],
  history: [{ day: 0, text: 'The empire left. The country is free.', good: true }],
  blocked: [],
  soldiers: GOV.army.start,
  guard: false,
  tension: [...GOV.army.tension],
  name: '',
  rule: 'democracy',
  election: null,
  outcome: null,
  nextElection: POLITICS.every,
  broken: 0,
  lost: false,
  anger: 0,
  revolt: null,
})

export const yearOf = (day: number) => Math.floor(day / TIME.daysPerYear)
export const capitalOf = (game: Pick<Game, 'cities'>) => game.cities.find((c) => c.capital)
/** Government buildings stand only in the capital. */
export const hasOffice = (game: Pick<Game, 'cities'>, kind: string) => !!capitalOf(game)?.placed.some((p) => p.kind === kind)

export const statesOf = (gov: Pick<Gov, 'states'>): Region[] => (gov.states.length ? [...STATES, ...gov.states] : STATES)
/** The last answer for each list of states and each place. This is asked many times for every day. */
const where = new WeakMap<object, Map<number, { z: number; index: number }>>()
export function stateOfCity(gov: Pick<Gov, 'states'>, { x, z }: Pick<City, 'x' | 'z'>) {
  let list = where.get(gov.states)
  if (!list) where.set(gov.states, (list = new Map()))
  const old = list.get(x)
  if (old?.z === z) return old.index
  const index = regionAt(statesOf(gov), x, z)
  list.set(x, { z, index })
  return index
}

export const withGov = (game: Game, change: Partial<Gov>, money = 0): Game => ({ ...game, money: game.money + money, gov: { ...game.gov, ...change } })
/** Write something into the history book. */
export const remember = (game: Game, text: string, good?: boolean): Game => withGov(game, { history: [...game.gov.history, { day: Math.floor(game.day), text, good }].slice(-80) })
export const push = (game: Game, ...pushes: Push[]): Game => withGov(game, { pushes: [...game.gov.pushes, ...pushes] })

/** What all laws together change. */
export const lawSum = (gov: Pick<Gov, 'laws'>, key: Exclude<keyof LawNumbers, 'unfair'>) =>
  gov.laws.reduce((sum, l) => sum + ((LAWS[l.id] as LawNumbers)[key] ?? 0) * (l.soft ? GOV.soft : 1), 0)
const pushed = (gov: Gov, day: number, what: Push['what'], fits: (p: Push) => boolean = () => true) => gov.pushes.reduce((sum, p) => sum + (p.what === what && p.until > day && fits(p) ? p.points : 0), 0)

/** Happiness of the whole country, 0 to 100. */
export function happiness({ gov, cities, villages }: Pick<Game, 'gov' | 'cities' | 'villages'>) {
  const people = gov.moods.map(() => villages / gov.moods.length)
  for (const c of cities) people[stateOfCity(gov, c)] += c.population
  const all = people.reduce((a, b) => a + b, 0)
  return all ? gov.moods.reduce((sum, m, n) => sum + m * people[n], 0) / all : GOV.mood.base
}

/** People stop work and block streets when prices or life are too bad. */
export const protesting = (game: Pick<Game, 'gov' | 'cities' | 'villages'>) =>
  game.cities.length > 0 && !game.gov.laws.some((l) => l.id === 'silence') && (game.gov.inflation > GOV.inflation.limit || happiness(game) < GOV.protest.happy)

let known: { gov: Gov; cities: City[]; works: Game['works']; day: number; rules: Rules } | null = null
/** What the government changes for every city today. */
export function rulesOf(game: Pick<Game, 'gov' | 'cities' | 'villages' | 'works' | 'day'>): Rules {
  const { gov } = game
  const day = Math.floor(game.day)
  if (known?.gov === gov && known.cities === game.cities && known.works === game.works && known.day === day) return known.rules
  const b = (k: keyof Budget) => (gov.budget ? gov.budget[k] - GOV.budget.even : null)
  const budget = (k: keyof Budget, each: number) => (b(k) === null ? 0 : GOV.budget.base + b(k)! * each)
  const protest = protesting(game)
  const local: Rules['local'] = new Map()
  for (const p of gov.pushes) {
    if (p.city === undefined || p.until <= day || (p.what !== 'work' && p.what !== 'living')) continue
    const old = local.get(p.city) ?? { work: 0, living: 0 }
    local.set(p.city, { ...old, [p.what]: old[p.what] + p.points })
  }
  // A chief minister who is against the player holds back a part of the money.
  for (const c of game.cities) {
    const share = heldBack(gov.ministers[stateOfCity(gov, c)])
    if (!share) continue
    const old = local.get(c.id) ?? { work: 0, living: 0 }
    local.set(c.id, { ...old, work: old.work + share })
  }
  const rules: Rules = {
    tax:
      (gov.tax / GOV.tax.normal) *
      (1 + (GOV.interest.normal - gov.interest) * GOV.interest.business) *
      (0.9 + happiness(game) / 500) *
      (1 + lawSum(gov, 'tax') + RULES[gov.rule].tax + (b('education') ?? 0) * GOV.budget.tax) *
      (protest ? 1 - GOV.protest.work : 1),
    goods: goodsShare(supply(game).share) * (1 + lawSum(gov, 'goods') + RULES[gov.rule].goods),
    costs: 1 + Math.max(0, gov.inflation - GOV.inflation.normal) * GOV.inflation.costs,
    homes: Math.max(0.2, 1 + (GOV.interest.normal - gov.interest) * GOV.interest.homes + lawSum(gov, 'homes')),
    living: budget('health', GOV.budget.living) + lawSum(gov, 'living') + pushed(gov, day, 'living', (p) => p.city === undefined),
    transport: budget('railways', GOV.budget.transport) + lawSum(gov, 'transport') - pushed(gov, day, 'roads') - (protest ? GOV.protest.transport : 0),
    local,
  }
  known = { gov, cities: game.cities, works: game.works, day, rules }
  return rules
}
const goodsShare = (share: number) => WORKS.poorGoods + share * WORKS.richGoods

// Money

export interface Line {
  id: string
  name: string
  amount: number
}

/** Money of one city in one day. */
export function cityMoney(city: Pick<City, 'population'> & { id?: number; placed?: Placed[]; skill?: number }, land: number, rules: Rules = PLAIN) {
  const e = effects(city.placed ?? [])
  const work = 1 - (rules.local.get(city.id ?? -1)?.work ?? 0)
  const people = Math.max(1, city.population)
  const tax = city.population * MONEY.taxPerPerson * (1 + e.tax) * (1 + (city.skill ?? 0) * GOV.skill.tax) * rules.tax * work
  const visitors = (city.population * e.perPerson + e.income) * work
  // Factories stand still when there is not enough power.
  const goods = e.goods * rules.goods * Math.min(1, e.serves.power / people) * work
  return { tax, visitors, goods, earned: tax + visitors + goods, spent: (land + e.upkeep) * rules.costs }
}

/** Where the money comes from and where it goes, in one day. */
export function moneyLines(game: Game, land: (radius: number) => number): Line[] {
  const { gov, cities } = game
  const rules = rulesOf(game)
  const sum = { tax: 0, visitors: 0, goods: 0, cities: 0 }
  for (const c of cities) {
    const m = cityMoney(c, land(c.radius), rules)
    sum.tax += m.tax
    sum.visitors += m.visitors
    sum.goods += m.goods
    sum.cities += m.spent
  }
  const rail = { in: 0, out: 0 }
  for (const r of game.railways) {
    const m = railwayMoney(game, r)
    rail.in += m.tickets + m.freight
    rail.out += m.upkeep
  }
  const s = supply(game, 1 + lawSum(gov, 'food'))
  const trade = tradeOf(s)
  const people = cities.reduce((n, c) => n + c.population, 0)
  const earned = sum.tax + sum.visitors + sum.goods + rail.in
  const lines: Line[] = [
    { id: 'tax', name: `Tax from people, ${gov.tax}%`, amount: sum.tax },
    { id: 'visitors', name: 'Visitors and ports', amount: sum.visitors },
    { id: 'goods', name: 'Goods from factories', amount: sum.goods },
    { id: 'rail', name: 'Train tickets and freight', amount: rail.in },
    { id: 'food', name: 'Food sold abroad', amount: trade.sold },
    { id: 'raw', name: 'Coal, iron and oil sold', amount: trade.raw },
    ...worldLines(game),
    { id: 'cities', name: 'Cities and their services', amount: -sum.cities },
    { id: 'railcost', name: 'Railway repairs', amount: -rail.out },
    { id: 'works', name: 'Farms and mines', amount: -game.works.reduce((n, w) => n + workUpkeep(w), 0) },
    { id: 'buyfood', name: 'Food bought abroad', amount: -trade.bought },
    { id: 'laws', name: 'Laws', amount: -people * lawSum(gov, 'person') },
    { id: 'budget', name: 'Yearly budget', amount: gov.budget ? -earned * GOV.budget.share : 0 },
    { id: 'army', name: 'Army', amount: -Math.max(0, gov.soldiers - GOV.army.start) * GOV.army.cost * RULES[gov.rule].army },
    { id: 'loan', name: 'Interest on the loan', amount: (-gov.loan * (gov.interest + GOV.loan.extra)) / 100 / TIME.daysPerYear },
  ]
  return lines.filter((l) => Math.abs(l.amount) > 0.0001)
}

/** Money that the country earns in one day, before it spends any. */
export const totalMoney = (game: Game) => moneyLines(game, () => 0).reduce((sum, l) => sum + Math.max(0, l.amount), 0)

/** In a socialist country the state pays a part of hospitals and schools. */
export const statePart = (game: Pick<Game, 'gov'>, kind: string) => (kind === 'hospital' || kind === 'school' ? RULES[game.gov.rule].services : 1)

function tradeOf(s: Supply) {
  const over = Math.max(0, s.food - s.eat)
  return {
    // Villages keep what they do not sell in the cities. Only farms sell abroad.
    sold: Math.min(over, s.farms) * WORKS.sellFood,
    bought: Math.max(0, s.eat - s.food) * WORKS.buyFood,
    raw: Object.values(s.raw).reduce((n, v) => n + Math.max(0, v - s.need), 0) * WORKS.sellGoods,
  }
}

// One day

/** Prices, happiness, soldiers and worn buildings, one day later. */
export function govDay(game: Game): Game {
  const { gov, cities } = game
  if (!cities.length) return game
  const { day } = game
  const s = supply(game, 1 + lawSum(gov, 'food'))
  const short = s.eat ? Math.max(0, 1 - s.food / s.eat) : 0
  const I = GOV.inflation
  const goal = clamp(I.normal + (GOV.interest.normal - gov.interest) * GOV.interest.prices + gov.printed + short * I.food + lawSum(gov, 'prices') + pushed(gov, day, 'prices'), 0, I.most)
  const inflation = gov.inflation + (goal - gov.inflation) * I.drift

  // Happiness in each state follows life in its cities.
  const life = scores(cities)
  const everywhere =
    (GOV.tax.normal - gov.tax) * GOV.tax.mood - Math.max(0, gov.inflation - I.normal - 1) * I.mood + lawSum(gov, 'mood') + RULES[gov.rule].mood + (gov.budget ? GOV.budget.mood : 0) + pushed(gov, day, 'mood', (p) => p.state === undefined && p.city === undefined)
  const moods = gov.moods.map((mood, n) => {
    let [sum, people] = [0, 0]
    cities.forEach((c, i) => {
      if (stateOfCity(gov, c) !== n) return
      sum += (life?.[i] ?? 50) * c.population
      people += c.population
    })
    const target = GOV.mood.base + ((people ? sum / people : GOV.mood.village) - 50) * GOV.mood.score + everywhere + pushed(gov, day, 'mood', (p) => p.state === n)
    return mood + (clamp(target, 0, 100) - mood) * GOV.mood.drift
  })

  const A = GOV.army
  const trained = trainedSoldiers(cities)
  const most = A.start + trained * (gov.budget ? gov.budget.army / GOV.budget.even : 1) * (1 + lawSum(gov, 'army'))
  const soldiers = gov.soldiers + clamp(most - gov.soldiers, -A.leave, trained / A.days)
  const tension = gov.tension.map((t, n) => t + (clamp(tensionGoal(game, n + 1) + lawSum(gov, 'army') * 10, 0, 100) - t) * A.drift)

  const pushes = gov.pushes.some((p) => p.until <= day) ? gov.pushes.filter((p) => p.until > day) : gov.pushes
  // Workers learn at school, a little every day.
  const speed = (2 * (1 + lawSum(gov, 'skill'))) / GOV.skill.days
  const taught = cities.map((c) => ({ ...c, skill: clamp((c.skill ?? 0) + (Math.min(1, effects(c.placed).serves.school / Math.max(1, c.population)) - 0.5) * speed) }))
  let now: Game = { ...game, cities: taught, gov: { ...gov, inflation, printed: gov.printed * GOV.print.fade, moods, ministers: ministersDay(gov), soldiers, tension, pushes } }
  if (day % 30 === 0) {
    const more = 30 / WEAR.days
    const older = <T extends { worn?: number }>(t: T): T => ({ ...t, worn: Math.min(1, (t.worn ?? 0) + more) })
    now = { ...now, cities: now.cities.map((c) => (c.placed.length ? { ...c, placed: c.placed.map(older) } : c)), works: now.works.map(older) }
    if (gov.repairs) now = repairAll(now) ?? now
  }
  return now
}

/** Price of new land for a city, compared with the normal one. */
export const landPrice = (game: Pick<Game, 'gov'>) => 1 - lawSum(game.gov, 'land')

// Repairs

const listPrice = (p: Placed) => (isService(p.kind) ? serviceCost(p.kind, sizeOf(p)) : Math.max(p.paid ?? 0, isKind(p.kind) ? numbers(p.kind).cost : 0))
export const repairCost = (p: Placed) => Math.ceil(listPrice(p) * (p.worn ?? 0) * WEAR.price)
export const cityRepairs = (city: City) => city.placed.reduce((sum, p) => sum + repairCost(p), 0)
export const workRepairs = (w: Game['works'][number]) => Math.ceil(workCost(w.kind, w.size)! * w.worn * WEAR.price)
export const allRepairs = (game: Game) => game.cities.reduce((sum, c) => sum + cityRepairs(c), 0) + game.works.reduce((sum, w) => sum + workRepairs(w), 0)
/** How worn the buildings of a city are, 0 to 1. Bigger ones count more. */
export function wornShare(city: City) {
  const all = city.placed.reduce((sum, p) => sum + listPrice(p), 0)
  return all ? city.placed.reduce((sum, p) => sum + listPrice(p) * (p.worn ?? 0), 0) / all : 0
}

const fresh = (all: Placed[]) => all.map((p) => (p.worn ? { ...p, worn: 0 } : p))
export function repairCity(game: Game, id: number): Game | null {
  const city = game.cities.find((c) => c.id === id)
  const cost = city ? cityRepairs(city) : 0
  if (!city || !cost || cost > game.money) return null
  return { ...game, money: game.money - cost, cities: game.cities.map((c) => (c === city ? { ...c, placed: fresh(c.placed) } : c)) }
}
export function repairBuilding(game: Game, id: number, placed: Placed): Game | null {
  const cost = repairCost(placed)
  if (!cost || cost > game.money || !game.cities.some((c) => c.id === id && c.placed.includes(placed))) return null
  return { ...game, money: game.money - cost, cities: game.cities.map((c) => (c.id === id ? { ...c, placed: c.placed.map((p) => (p === placed ? { ...p, worn: 0 } : p)) } : c)) }
}
export function repairWork(game: Game, id: number): Game | null {
  const work = game.works.find((w) => w.id === id)
  const cost = work ? workRepairs(work) : 0
  if (!work || !cost || cost > game.money) return null
  return { ...game, money: game.money - cost, works: game.works.map((w) => (w === work ? { ...w, worn: 0 } : w)) }
}
export function repairAll(game: Game): Game | null {
  const cost = allRepairs(game)
  if (!cost || cost > game.money) return null
  return { ...game, money: game.money - cost, cities: game.cities.map((c) => ({ ...c, placed: fresh(c.placed) })), works: game.works.map((w) => ({ ...w, worn: 0 })) }
}

// Central bank

export const setInterest = (game: Game, percent: number): Game | null => (hasOffice(game, 'bank') ? withGov(game, { interest: clamp(Math.round(percent * 2) / 2, GOV.interest.least, GOV.interest.most) }) : null)
export const printAmount = (income: number) => Math.round(Math.max(GOV.print.least, income * GOV.print.days) / 100) * 100
export function printMoney(game: Game, income: number): Game | null {
  if (!hasOffice(game, 'bank')) return null
  const sum = printAmount(income)
  const next = withGov(game, { printed: game.gov.printed + GOV.print.prices }, sum)
  return remember(push(next, { what: 'mood', points: -GOV.print.mood, until: game.day + GOV.print.moodDays }), `The bank printed ${sum.toLocaleString('en')} of new money.`, false)
}
export const loanLimit = (income: number) => Math.round(Math.max(GOV.loan.least, income * GOV.loan.days) / 100) * 100
export function borrow(game: Game, sum: number, income: number): Game | null {
  if (!hasOffice(game, 'bank') || sum <= 0 || game.gov.loan + sum > loanLimit(income)) return null
  return withGov(game, { loan: game.gov.loan + sum }, sum)
}
export function payBack(game: Game, sum: number): Game | null {
  const pay = Math.min(sum, game.gov.loan)
  if (pay <= 0 || pay > game.money) return null
  return withGov(game, { loan: game.gov.loan - pay }, -pay)
}

// Revenue office, finance ministry, defence

/** Lower taxes at once. More tax needs a vote as soon as there is a parliament. */
export function setTax(game: Game, percent: number): Game | null {
  if (percent > game.gov.tax && hasOffice(game, 'parliament')) return null
  return withGov(game, { tax: clamp(Math.round(percent), GOV.tax.least, GOV.tax.most) })
}
export const budgetDue = (game: Game) => hasOffice(game, 'finance') && game.gov.budgetYear < yearOf(game.day)
export function setBudget(game: Game, budget: Budget): Game | null {
  if (!hasOffice(game, 'finance') || Math.round(budget.health + budget.education + budget.railways + budget.army) !== 100) return null
  return remember(withGov(game, { budget, budgetYear: yearOf(game.day) }), `Budget day. Health ${budget.health}%, education ${budget.education}%, railways ${budget.railways}%, army ${budget.army}%.`)
}
/** The design of the parliament. It changes only how it looks. */
export const setStyle = (game: Game, style: Style): Game => {
  const next = withGov(game, { style })
  return { ...next, cities: next.cities.map((c) => (c.capital ? { ...c, placed: c.placed.map((p) => (p.kind === 'parliament' ? { ...p, look: style } : p)) } : c)) }
}
export const setGuard = (game: Game, guard: boolean): Game | null => (hasOffice(game, 'defence') ? withGov(game, { guard }) : null)

