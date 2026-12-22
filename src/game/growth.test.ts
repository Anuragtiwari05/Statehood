import { describe, expect, it } from 'vitest'
import { PEOPLE, SCORE, SERVICE, TIME, WEATHER } from './balance'
import { SERVICES } from './builds'
import { advance, foundCity, gain, makeBigger, newGame, orderService, passTimeAway, settleWaiting, totalPopulation, type City, type Game, type Placed } from './game'
import { cityState, dayOf, nextDay, problems, stateOf, villageScore } from './growth'
import { upgrade } from './save'
import { MANAGERS, twentyYears } from './twentyYears'
import { weatherAt, yearEvents, type Weather } from './weather'

const calm: Weather = { season: 0, now: [], soon: [] }
const everything = (size: number): Placed[] => SERVICES.map((kind) => ({ kind, x: 0, z: 0, turn: 0, size }))
const station: Placed = { kind: 'station', x: 0, z: 0, turn: 0 }

/** A country with these cities, far from any bad weather. */
function country(cities: { population: number; placed?: Placed[]; radius?: number }[], railways: [number, number][] = [], villages = 0): Game {
  const spots = [[8, 4], [-14, 6], [1, 13], [-13, -3], [12, 14]]
  return {
    ...newGame(7),
    villages,
    cities: cities.map((c, n): City => ({ id: n + 1, name: `City ${n}`, x: spots[n][0], z: spots[n][1], radius: c.radius ?? 2, seed: n, population: c.population, foundedDay: 0, capital: n === 0, placed: c.placed ?? [] })),
    railways: railways.map(([a, b], n) => ({ id: n + 10, a, b, points: [[0, 0], [1, 0]] as [number, number][], paid: 0, day: 0 })),
    nextId: 20,
  }
}
const people = (g: Game) => totalPopulation(g) + g.villages

describe('city score', () => {
  it('has shares that make 100, and stays between 0 and 100', () => {
    expect(Object.values(SCORE.parts).reduce((a, b) => a + b)).toBeCloseTo(1)
    for (const population of [300, 5000, 90_000, 2_000_000]) {
      for (const placed of [[], everything(3), [...everything(8), station]]) {
        const s = cityState({ x: 8, z: 4, radius: 2, population, placed }, calm, 3)
        expect(s.score).toBeGreaterThanOrEqual(0)
        expect(s.score).toBeLessThanOrEqual(100)
        for (const v of Object.values(s.parts)) expect(v >= 0 && v <= 100).toBe(true)
      }
    }
  })

  it('cannot go above 40 without power or water', () => {
    const all = [...everything(5), station]
    const city = { x: 8, z: 4, radius: 2, population: 100_000 }
    expect(cityState({ ...city, placed: all }, calm).score).toBeGreaterThan(75)
    for (const kind of ['power', 'water']) {
      const s = cityState({ ...city, placed: all.filter((p) => p.kind !== kind) }, calm)
      expect(s.parts.utilities).toBeLessThan(SCORE.badUtilities)
      expect(s.score).toBe(SCORE.limit)
    }
  })

  it('falls while the city grows and nothing new is built', () => {
    const placed = everything(3)
    const scores = [20_000, 40_000, 60_000, 90_000, 150_000].map((population) => cityState({ x: 8, z: 4, radius: 2, population, placed }, calm).score)
    for (let n = 1; n < scores.length; n++) expect(scores[n]).toBeLessThan(scores[n - 1])
    expect(scores[0] - scores.at(-1)!).toBeGreaterThan(30)
  })

  it('names the biggest problems in simple words', () => {
    const texts = (city: { population: number; placed: Placed[] }, w = calm) => {
      const full = { x: 8, z: 4, radius: 2, ...city }
      return problems(full, cityState(full, w)).map((p) => p.text)
    }
    expect(texts({ population: 60_000, placed: everything(4).filter((p) => p.kind !== 'water') })[0]).toBe('Not enough water')
    expect(texts({ population: 60_000, placed: everything(4).filter((p) => p.kind !== 'hospital') })[0]).toBe('No hospital')
    expect(texts({ population: 60_000, placed: everything(4).map((p) => (p.kind === 'factory' ? { ...p, size: 1 } : p)) })[0]).toBe('Not enough jobs')
    expect(texts({ population: 1200, placed: [] })).toHaveLength(0 + texts({ population: 1200, placed: [] }).filter((t) => t === 'Not enough jobs').length)
  })

  it('tells what a new or bigger service would change', () => {
    const game = country([{ population: 60_000, placed: everything(3) }])
    expect(gain(game, game.cities[0], 'station').score).toBeGreaterThanOrEqual(15 * SCORE.parts.transport)
    // Water alone helps a little while power is short too. The second of the two helps a lot.
    const water = gain(game, game.cities[0], 'water', 4).score
    expect(water).toBeGreaterThan(1)
    const more = { ...game, money: 1e6 }
    expect(gain(makeBigger(more, 1, 'water')!, makeBigger(more, 1, 'water')!.cities[0], 'power', 4).score).toBeGreaterThan(water * 3)
    expect(gain(game, game.cities[0], 'factory', 4).jobs).toBeGreaterThan(5000)
    expect(gain(game, game.cities[0], 'hospital', 4).money).toBeLessThan(0)
  })
})

describe('growth in one month', () => {
  const months = (game: Game, n: number) => advance(game, n * 30)

  it('makes a good city grow', () => {
    const game = country([{ population: 50_000, placed: [...everything(5), station] }], [], 1_000_000)
    expect(months(game, 6).cities[0].population).toBeGreaterThan(80_000)
    // Also without anybody from outside, because more are born than die.
    const alone = country([{ population: 50_000, placed: [...everything(5), station] }])
    expect(months(alone, 12).cities[0].population).toBeGreaterThan(51_000)
  })

  it('makes a bad city shrink', () => {
    const game = country([{ population: 50_000, placed: [] }, { population: 50_000, placed: [...everything(6), station] }])
    const later = months(game, 6)
    expect(later.cities[0].population).toBeLessThan(48_000)
    expect(later.cities[1].population).toBeGreaterThan(50_000)
    expect(later.cities[0].peak).toBe(50_000)
  })

  it('counts births and deaths like the plan says', () => {
    const game = country([{ population: 50_000, placed: everything(4) }])
    const { states, changes } = dayOf(game)
    expect(changes[0].born * 30).toBeCloseTo(((states[0].parts.living - 40) / 60) * 0.005 * 50_000)
  })

  it('moves nobody when no place is 10 points better', () => {
    const game = country([{ population: 50_000, placed: everything(4) }, { population: 52_000, placed: everything(4) }])
    expect(dayOf(game).moves).toHaveLength(0)
  })

  it('moves the right number, never more than 2% a month, and faster by rail', () => {
    const bad = { population: 60_000, placed: [...everything(3), station] }
    const good = { population: 400_000, placed: [...everything(8), station], radius: 3 }
    const { states, changes } = dayOf(country([bad, good]))
    const gap = states[1].score - states[0].score
    expect(gap).toBeGreaterThan(10)
    expect(changes[0].go * 30).toBeCloseTo(60_000 * PEOPLE.leave * (gap - 10))
    const train = dayOf(country([bad, good], [[1, 2]]))
    const nearer = train.states[1].score - train.states[0].score
    expect(train.changes[0].go * 30).toBeCloseTo(60_000 * PEOPLE.leave * (nearer - 10) * 1.5)
    // A town without anything, joined by rail to a very good city, still keeps 98 of 100 people each month.
    const worst = dayOf(country([{ population: 300_000, placed: [station], radius: 1 }, good], [[1, 2]]))
    expect(worst.changes[0].go * 30).toBeCloseTo(300_000 * 0.02)
  })

  it('shares the people between all better cities', () => {
    const game = country([{ population: 80_000, placed: [] }, { population: 300_000, placed: everything(7), radius: 3 }, { population: 300_000, placed: everything(7), radius: 3 }])
    const { changes, moves, villages } = dayOf(game)
    // Some go back to the villages, where there is a lot of free land.
    expect(moves.map((m) => [m.from, m.to])).toEqual([[1, 2], [1, 3], [1, 0]])
    expect(changes[1].come + changes[2].come + villages.come).toBeCloseTo(changes[0].go)
    expect(Math.min(changes[1].come, changes[2].come)).toBeGreaterThan(0)
  })

  it('never makes or loses people by moving', () => {
    let game = country([{ population: 80_000 }, { population: 200_000, placed: everything(6), radius: 3 }, { population: 5000, placed: everything(2) }, { population: 150_000, placed: everything(3) }], [[1, 2], [2, 4]], 900_000)
    for (let day = 0; day < 720; day++) {
      const { changes, villages } = dayOf(game)
      const sum = (k: 'born' | 'come' | 'go' | 'abroad') => changes.reduce((s, c) => s + c[k], 0)
      expect(sum('come') + villages.come - sum('go') - villages.go).toBeCloseTo(0, 6)
      const before = people(game)
      game = nextDay({ ...game, day })
      expect(people(game) - before).toBeCloseTo(sum('born') - sum('abroad'), 4)
    }
  })

  it('lets nobody move in before there is a home', () => {
    const game = country([{ population: 20_000, placed: everything(6) }], [], 2_000_000)
    expect(dayOf(game).changes[0].come).toBeCloseTo(PEOPLE.homes + 20_000 * PEOPLE.homesShare)
    expect(villageScore(PEOPLE.villages)).toBe(PEOPLE.villageScore)
    expect(villageScore(0)).toBe(PEOPLE.villageScore + PEOPLE.villageBetter)
  })

  it('makes people leave the country when every city is hopeless', () => {
    // Nobody lives in the villages, so nobody can hide there.
    const game = country([{ population: 900_000, radius: 1 }, { population: 800_000, radius: 1 }], [], PEOPLE.villages)
    const { states, changes } = dayOf(game)
    for (const s of states) expect(s.score).toBeLessThan(PEOPLE.hopeless)
    for (const c of changes) expect(c.abroad).toBeGreaterThan(0)
    const better = country([{ population: 900_000, radius: 1 }, { population: 50_000, placed: everything(5) }])
    expect(dayOf(better).changes[0].abroad).toBe(0)
  })
})

describe('time', () => {
  const start = () => {
    let game: Game = { ...newGame(7), money: 1e6 }
    for (const m of MANAGERS.slice(0, 3)) game = foundCity(game, { ...m.site, name: m.name })!
    for (const kind of SERVICES) game = makeBigger(orderService(game, 1, kind)!, 1, kind)!
    return game
  }

  it('gives the same result when playing and when away', () => {
    const seconds = 90 * 24 * 3600
    const days = seconds / TIME.secondsPerDayAway
    const away = passTimeAway(start(), seconds).game
    // Playing: five pictures in a second, at three different speeds.
    let play = start()
    let n = 0
    while (play.day < days - 1e-6) play = advance(play, Math.min(days - play.day, [0.04, 0.08, 0.12][n++ % 3]))
    expect(play.day).toBeCloseTo(away.day)
    play.cities.forEach((c, i) => expect(c.population).toBe(away.cities[i].population))
    expect(play.villages).toBe(away.villages)
    expect(play.money / away.money).toBeCloseTo(1, 6)
    expect(days).toBeGreaterThan(10_000)
  })

  it('stays fast after a year away', () => {
    const before = performance.now()
    passTimeAway(start(), 365 * 24 * 3600)
    expect(performance.now() - before).toBeLessThan(5000)
  })
})

describe('weather', () => {
  it('always comes with a warning, and is the same every time', () => {
    let seen = 0
    for (let day = 0; day < 360 * 20; day++) {
      const w = weatherAt(3, day)
      for (const e of w.now) {
        seen++
        if (day > e.from) continue
        for (let d = 1; d <= WEATHER.warning; d++) expect(weatherAt(3, e.from - d).soon.some((s) => s.kind === e.kind)).toBe(true)
      }
    }
    expect(seen).toBeGreaterThan(200)
    expect(yearEvents(3, 5)).toEqual(yearEvents(3, 5))
    for (let seed = 0; seed < 40; seed++) expect(yearEvents(seed, 0).some((e) => e.kind === 'drought')).toBe(false)
  })

  it('cuts water in a drought, needs more power in the heat, and floods cities at a river', () => {
    const now = (kind: 'drought' | 'heat' | 'rain'): Weather => ({ season: 1, now: [{ kind, from: 0, to: 9 }], soon: [] })
    const dry = { x: 8, z: 4, radius: 2, population: 38_000, placed: everything(3) }
    const river = { ...dry, x: -6, z: 7 }
    const before = cityState(dry, { ...calm, season: 1 })
    expect(cityState(dry, now('drought')).has.water).toBeLessThan(before.has.water * 0.7)
    expect(cityState(river, now('drought')).has.water).toBeGreaterThan(cityState(dry, now('drought')).has.water)
    expect(cityState(dry, now('heat')).needs.power).toBeGreaterThan(before.needs.power * 1.1)
    expect(cityState(dry, now('rain')).flood).toBe(false)
    expect(cityState(river, now('rain')).parts.transport).toBeLessThan(cityState(river, calm).parts.transport - 30)
  })
})

describe('services', () => {
  it('are paid on the map, get bigger, and find their place later', () => {
    let game = { ...country([{ population: 20_000 }]), money: 5000 }
    game = orderService(game, 1, 'water')!
    expect(game.money).toBe(5000 - SERVICE.cost[0])
    expect(orderService(game, 1, 'water')).toBeNull()
    expect(orderService(game, 1, 'parliament')).toBeNull()
    game = makeBigger(game, 1, 'water')!
    expect(stateOf(game, game.cities[0]).has.water).toBe(SERVICE.serves[1])
    expect(makeBigger({ ...game, money: 10 }, 1, 'water')).toBeNull()
    game = settleWaiting(game, 1, [{ kind: 'water', x: 50, z: 60, turn: 1 }])
    expect(game.cities[0].placed).toEqual([{ kind: 'water', x: 50, z: 60, turn: 1, size: 2, paid: SERVICE.cost[0] + SERVICE.cost[1], people: 20_000 }])
  })

  it('are a gift for cities from old saves', () => {
    const game = country([{ population: 112_000, placed: [station] }, { population: 1500 }])
    const { villages, seed, ...old } = game
    const next = upgrade(old as Game)
    expect(next.villages).toBe(PEOPLE.villages - 113_500)
    expect(next.cities[0].placed).toHaveLength(1 + SERVICES.length)
    expect(next.cities[1].placed).toHaveLength(0)
    const s = stateOf(next, next.cities[0])
    for (const k of SERVICES) expect(s.met[k]).toBe(1)
    expect(s.score).toBeGreaterThan(65)
    expect(upgrade(next)).toEqual(next)
  })
})

describe('20 years with 5 cities', () => {
  const { rows } = twentyYears()
  const last = rows.at(-1)!
  if (process.env.SHOW) {
    const line = (cells: (string | number)[]) => cells.map((c) => String(c).padEnd(16)).join('')
    console.log(line(['Year', ...MANAGERS.map((m) => m.name), 'Villages']) + '\n' + rows.filter((r) => r.day % 720 === 0).map((r) => line([r.day / 360, ...r.people.map((p, n) => `${Math.round(p).toLocaleString('en')} (${Math.round(r.scores[n])})`), Math.round(r.villages).toLocaleString('en')])).join('\n'))
  }

  it('lets no city die and no city grow forever', () => {
    for (const r of rows) for (const p of r.people) expect(p).toBeGreaterThanOrEqual(PEOPLE.fewest)
    // In the last year nobody grows by more than a few people in a hundred.
    const before = rows.at(-13)!
    last.people.forEach((p, n) => expect(p / before.people[n]).toBeLessThan(1.04))
    const long = twentyYears(40).rows
    long.at(-1)!.people.forEach((p, n) => expect(p / long.at(-61)!.people[n]).toBeLessThan(1.03))
  })

  it('rewards good care', () => {
    const [good, late, work, none, forgotten] = last.people
    expect(good).toBeGreaterThan(late)
    expect(late).toBeGreaterThan(work)
    expect(work).toBeGreaterThan(none)
    expect(good).toBeGreaterThan(forgotten * 1.3)
    // The city that nobody looks after loses 4 of 10 people.
    expect(none).toBeLessThan(Math.max(...rows.map((r) => r.people[3])) * 0.6)
  })

  it('works with other weather too', () => {
    for (const seed of [1, 2, 3]) {
      const end = twentyYears(20, seed).rows.at(-1)!
      expect(Math.min(...end.people)).toBeGreaterThan(PEOPLE.fewest)
      expect(end.people[0]).toBeGreaterThan(500_000)
    }
  })

  it('can be paid by a new player with one city', () => {
    const one = twentyYears(3, 7, [{ ...MANAGERS[0], site: { ...MANAGERS[0].site, radius: 1.5 } }], 2000).rows
    for (const r of one) expect(r.money).toBeGreaterThan(0)
    expect(one.at(-1)!.people[0]).toBeGreaterThan(200_000)
  })
})
