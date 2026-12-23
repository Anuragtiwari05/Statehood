import { describe, expect, it } from 'vitest'
import { ARMY_BASE, DEMANDS, GOV, SERVICE, TIME, WEAR } from './balance'
import { effects, SERVICES } from './builds'
import { answer, letterOf, listen, wishes } from './demands'
import { advance, foundCity, makeBigger, newGame, passTimeAway, totalIncome, type City, type Game, type Placed } from './game'
import { borrow, happiness, moneyLines, payBack, printMoney, push, repairAll, rulesOf, setBudget, setInterest, setTax, statesOf, withGov } from './gov'
import { stateOf } from './growth'
import { billProblem, checkPromises, support, unfair, vote, wanted, type Bill } from './parliament'
import { upgrade } from './save'
import { buildWork, checkWork, DEPOSITS, gives, growWork, supply } from './works'

const thing = (kind: string, more: Partial<Placed> = {}): Placed => ({ kind, x: 0, z: 0, turn: 0, ...more })
const offices = ['parliament', 'office', 'bank', 'finance', 'revenue', 'court', 'defence'].map((k) => thing(k))
const everything = (size: number) => SERVICES.map((kind) => thing(kind, { size }))

function country(change: Partial<Game> = {}, placed: Placed[] = [...offices, ...everything(4)], population = 60_000): Game {
  const spots = [[8, 4], [-14, 6]]
  const cities = spots.map(([x, z], n): City => ({ id: n + 1, name: `City ${n}`, x, z, radius: 2, seed: n, population, foundedDay: 0, capital: n === 0, placed: n ? everything(4) : placed }))
  return { ...newGame(7), money: 100_000, day: 400, cities, nextId: 20, villages: 2_200_000, ...change }
}
const law = (id: Bill['law'], more: Partial<Bill> = {}): Bill => ({ kind: 'law', law: id, soft: false, promise: false, ...more })

describe('army bases', () => {
  it('train more soldiers when they are bigger, and cost more', () => {
    const run = (size: number) => {
      let game = country({ money: 1e6 }, [...offices, ...everything(4), thing('army', { size })])
      for (let d = 0; d < 260; d++) game = advance(game, 1)
      return game
    }
    const small = run(1)
    let big = country({ money: 1e6 }, [...offices, ...everything(4), thing('army')])
    big = makeBigger(big, 1, 'army')!
    expect(big.cities[0].placed.at(-1)).toMatchObject({ kind: 'army', size: 2 })
    expect(big.money).toBe(1e6 - ARMY_BASE.cost[1])
    const largest = run(ARMY_BASE.cost.length)
    expect(small.gov.soldiers).toBeCloseTo(GOV.army.start + ARMY_BASE.soldiers[0], -2)
    expect(largest.gov.soldiers).toBeCloseTo(GOV.army.start + ARMY_BASE.soldiers.at(-1)!, -2)
    expect(makeBigger(largest, 1, 'army')).toBeNull()
  })
})

describe('farms and mines', () => {
  it('stand on free land of the country, and mines on their coal, iron or oil', () => {
    const game = country()
    for (const d of DEPOSITS) expect(checkWork(game, d.kind, d.x, d.z).ok, `${d.kind} ${d.x} ${d.z}`).toBe(true)
    expect(buildWork(game, 'coal', 0, 5)).toBeNull()
    expect(checkWork(game, 'farm', 8, 4).ok).toBe(false)
    const farm = buildWork(game, 'farm', -2, 6)!
    expect(farm.works).toHaveLength(1)
    expect(farm.money).toBeLessThan(game.money)
    expect(checkWork(farm, 'farm', -2.5, 6).ok).toBe(false)
  })

  it('feed the cities, so that less food is bought abroad', () => {
    const hungry = country({ villages: 100_000 })
    const line = (g: Game, id: string) => moneyLines(g, () => 0).find((l) => l.id === id)?.amount ?? 0
    expect(line(hungry, 'buyfood')).toBeLessThan(-100)
    const farm = growWork(buildWork(hungry, 'farm', -2, 6)!, 20)!
    expect(gives(farm.works[0])).toBeGreaterThan(gives(buildWork(hungry, 'farm', -2, 6)!.works[0]) * 2)
    expect(line(farm, 'buyfood')).toBeGreaterThan(line(hungry, 'buyfood') + 50)
  })

  it('make factories earn more', () => {
    let game = country()
    const before = rulesOf(game).goods
    for (const d of [DEPOSITS[0], DEPOSITS[2], DEPOSITS[4]]) game = buildWork(game, d.kind, d.x, d.z)!
    expect(supply(game).share).toBeGreaterThan(0)
    expect(rulesOf(game).goods).toBeGreaterThan(before)
  })
})

describe('repairs', () => {
  it('worn out buildings do less, and repairs make them new', () => {
    const worn = everything(4).map((p) => ({ ...p, worn: 1 }))
    expect(effects(worn).serves.water).toBeCloseTo(SERVICE.serves[3] * WEAR.worst)
    const game = country()
    const later = advance(game, WEAR.days)
    expect(later.cities[1].placed[0].worn).toBeGreaterThan(0.95)
    const fixed = repairAll(later)!
    expect(fixed.cities[1].placed[0].worn).toBe(0)
    expect(fixed.money).toBeLessThan(later.money)
    expect(totalIncome(fixed)).toBeGreaterThan(totalIncome(later))
  })

  it('can run by themselves', () => {
    const game = withGov(country(), { repairs: true })
    expect(advance(game, 500).cities[1].placed[0].worn).toBeLessThan(0.05)
  })
})

describe('government offices', () => {
  it('needs the building', () => {
    const bare = country({}, [])
    expect(setInterest(bare, 3)).toBeNull()
    expect(printMoney(bare, 100)).toBeNull()
    expect(billProblem(bare, law('meals'))).not.toBe('')
  })

  it('low interest brings growth and prices, high interest the opposite', () => {
    const [low, high] = [1, 12].map((p) => advance(setInterest(country(), p)!, 200))
    expect(low.gov.inflation).toBeGreaterThan(high.gov.inflation + 3)
    expect(rulesOf(setInterest(country(), 1)!).homes).toBeGreaterThan(rulesOf(setInterest(country(), 12)!).homes)
    expect(totalIncome(setInterest(country(), 1)!)).toBeGreaterThan(totalIncome(setInterest(country(), 12)!))
  })

  it('printed money is cash now and trouble for months', () => {
    const game = country()
    const rich = printMoney(printMoney(game, 500)!, 500)!
    expect(rich.money).toBeGreaterThan(game.money + 40_000)
    const [a, b] = [advance(game, 90), advance(rich, 90)]
    expect(b.gov.inflation).toBeGreaterThan(a.gov.inflation + 4)
    expect(happiness(b)).toBeLessThan(happiness(a) - 5)
    expect(advance(rich, 1500).gov.inflation).toBeLessThan(5)
  })

  it('a loan costs interest until it is paid back', () => {
    const game = country()
    const owed = borrow(game, 10_000, 500)!
    expect(owed.money).toBe(game.money + 10_000)
    expect(totalIncome(owed)).toBeLessThan(totalIncome(game))
    expect(payBack(owed, 10_000)!.gov.loan).toBe(0)
    expect(borrow(owed, 1e9, 500)).toBeNull()
  })

  it('more tax brings money and costs happiness, and needs a vote', () => {
    const free = country({}, everything(4))
    const taxed = setTax(free, 15)!
    expect(totalIncome(taxed)).toBeGreaterThan(totalIncome(free) * 1.2)
    expect(happiness(advance(taxed, 60))).toBeLessThan(happiness(advance(free, 60)) - 5)
    expect(setTax(country(), 15)).toBeNull()
    expect(setTax(country(), 8)!.gov.tax).toBe(8)
  })

  it('the budget helps where the money goes', () => {
    const game = country()
    const health = setBudget(game, { health: 55, education: 15, railways: 15, army: 15 })!
    expect(stateOf(health, health.cities[1]).parts.living).toBeGreaterThanOrEqual(stateOf(game, game.cities[1]).parts.living)
    expect(rulesOf(health).living).toBeGreaterThan(5)
    expect(totalIncome(health)).toBeLessThan(totalIncome(game))
    expect(setBudget(game, { health: 90, education: 15, railways: 15, army: 15 })).toBeNull()
  })
})

describe('parliament', () => {
  it('can say no, and says yes more often when the bill is softer and something is promised', () => {
    const game = country()
    const tax: Bill = { kind: 'tax', tax: 14, soft: false, promise: false }
    expect(support(game, tax)).toBeLessThan(50)
    expect(vote(game, tax)!.passed).toBe(false)
    expect(support(game, { ...tax, soft: true })).toBeGreaterThan(support(game, tax))
    expect(support(game, law('meals', { soft: true, promise: true }))).toBeGreaterThan(58)
    const yes = vote(game, law('meals', { soft: true, promise: true }))!
    expect(yes.passed).toBe(true)
    expect(yes.votes.filter(Boolean)).toHaveLength(yes.yes)
    expect(yes.game.gov.laws[0]).toMatchObject({ id: 'meals', soft: true })
  })

  it('the court stops unfair bills', () => {
    const loyal = withGov(country(), { seats: 95 })
    expect(unfair(loyal, law('land'))).not.toBe('')
    const result = vote(loyal, law('land', { promise: true, soft: true }))!
    expect(result.passed).toBe(true)
    expect(result.blocked).not.toBe('')
    expect(result.game.gov.laws).toHaveLength(0)
    const noCourt = { ...loyal, cities: loyal.cities.map((c) => ({ ...c, placed: c.placed.filter((p) => p.kind !== 'court') })) }
    expect(vote(noCourt, law('land', { promise: true, soft: true }))!.game.gov.laws).toHaveLength(1)
  })

  it('remembers promises, kept and broken', () => {
    const game = country({ cities: country().cities.map((c) => ({ ...c, placed: c.placed.filter((p) => p.kind !== 'hospital') })) })
    const promise = wanted(game)!
    expect(promise.text).toMatch(/hospital/)
    const said = withGov(game, { promises: [promise] })
    expect(checkPromises({ ...said, day: promise.by }).gov.seats).toBe(GOV.own - DEMANDS.lostSeats)
    const built = { ...said, cities: said.cities.map((c) => ({ ...c, placed: [...c.placed, thing('hospital')] })) }
    expect(checkPromises(built).gov.promises).toHaveLength(0)
    expect(checkPromises(built).gov.seats).toBe(GOV.own)
  })
})

describe('demands', () => {
  const sick = () => country({ cities: country().cities.map((c) => ({ ...c, placed: c.placed.filter((p) => p.kind !== 'hospital') })) })

  it('come only from real problems', () => {
    const fine = country({ villages: 2_400_000, railways: [{ id: 9, a: 1, b: 2, points: [[0, 0], [1, 0]], paid: 0, day: 0 }] })
    expect(wishes(fine).filter((w) => w.kind !== 'state')).toEqual([])
    expect(listen(sick()).gov.demands[0]).toMatchObject({ kind: 'service', service: 'hospital' })
    expect(listen(fine).gov.demands.filter((d) => d.kind === 'service')).toHaveLength(0)
  })

  it('yes costs money and makes people happy, no makes them angry', () => {
    const game = listen(sick())
    const d = game.gov.demands[0]
    const { cost } = letterOf(game, d)
    const [yes, no] = [answer(game, d.id, true)!, answer(game, d.id, false)!]
    expect(yes.money).toBe(game.money - cost)
    expect(stateOf(yes, yes.cities.find((c) => c.id === d.city)!).met.hospital).toBe(1)
    expect(happiness(advance(yes, 40))).toBeGreaterThan(happiness(advance(no, 40)) + 4)
    expect(answer({ ...game, money: 0 }, d.id, true)).toBeNull()
    // The same people do not ask again at once.
    expect(wishes({ ...no, day: no.day + 30 }).some((w) => w.kind === 'service' && w.city === d.city && w.service === 'hospital')).toBe(false)
  })

  it('never more than a few letters at once, and a silent player says no', () => {
    let game = country({ cities: country().cities.map((c) => ({ ...c, placed: [] })) })
    let most = 0
    for (let n = 0; n < 200; n++) {
      game = listen({ ...advance(game, 1) })
      most = Math.max(most, game.gov.demands.length)
    }
    expect(most).toBe(DEMANDS.most)
    expect(game.gov.history.some((h) => h.text.includes('You said no'))).toBe(true)
  })

  it('a new state needs a vote, and appears after it', () => {
    let game = withGov(country(), { seats: 80, demands: [{ id: 50, kind: 'state', city: 2, day: 400 }] })
    game = answer(game, 50, true)!
    expect(game.gov.wish).toBe(2)
    const result = vote(game, { kind: 'state', city: 2, name: 'Naya Suba', soft: false, promise: true })!
    expect(result.passed).toBe(true)
    expect(statesOf(result.game.gov).at(-1)!.name).toBe('Naya Suba')
    expect(checkPromises(result.game).gov.promises.some((p) => p.kind === 'state')).toBe(false)
  })
})

describe('time and saves', () => {
  it('time away gives the same as playing', () => {
    const game = push(withGov(country(), { laws: [{ id: 'buses', soft: false, since: 0 }], budget: { health: 25, education: 25, railways: 25, army: 25 } }), { what: 'mood', points: -10, until: 430 })
    const away = passTimeAway(game, 100 * TIME.secondsPerDayAway).game
    let play = game
    for (let n = 0; n < 400; n++) play = advance(play, 0.25)
    expect(away.money).toBeCloseTo(play.money, 4)
    expect(away.gov.inflation).toBeCloseTo(play.gov.inflation, 9)
    expect(happiness(away)).toBeCloseTo(happiness(play), 9)
  })

  it('old saves get a government and a history book', () => {
    const { gov, works, ...old } = foundCity(newGame(1), { x: 8, z: 4, radius: 1, name: 'Purana' })!
    const game = upgrade(old as Game)
    expect(game.gov.seats).toBe(GOV.own)
    expect(game.gov.history.some((h) => h.text.includes('Purana'))).toBe(true)
    expect(advance(game, 5).gov.inflation).toBeGreaterThan(0)
  })
})
