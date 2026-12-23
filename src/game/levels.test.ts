import { describe, expect, it } from 'vitest'
import { AIRPORT, STATION, UPGRADE } from './balance'
import { effects, groundOf, levelsOf, numbersOf, type Stop } from './builds'
import { cityGround } from './cityLand'
import { overlap } from './cityLines'
import { growCity, planCity } from './cityPlan'
import { advance, finishUpgrades, foundCity, newGame, placeBuilding, startUpgrade, whyNoUpgrade, type City, type Game, type Placed } from './game'
import { whyNoLine } from './railway'
import { upgrade } from './save'
import { cityPassengers, railwayMoney, stationFacts } from './timetable'

const station = (more: Partial<Placed> = {}): Placed => ({ kind: 'station', x: 0, z: 0, turn: 0, size: 1, ...more })
const city = (id: number, x: number, placed: Placed[] = [station()]): City => ({ id, name: `City ${id}`, x, z: 5, radius: 1.5, seed: id * 77, population: 60_000, foundedDay: 0, capital: id === 1, placed: [{ kind: 'rail', x: 0, z: 0, turn: 0, line: 'v2' }, ...placed] })
const game = (cities: City[], lines: [number, number][] = [], money = 1e6): Game => ({
  ...newGame(7),
  money,
  cities,
  railways: lines.map(([a, b], n) => ({ id: 100 + n, a, b, points: [a, b].map((id) => [cities.find((c) => c.id === id)!.x, 5]) as [number, number][], paid: 0, day: 0 })),
  trains: lines.map(([a, b], n) => ({ id: 100 + n, stops: [a, b], every: 2 })),
})

describe('levels of stations and airports', () => {
  it('cost what the plan says, and give more on every level', () => {
    expect(STATION.levels.map((l) => l.cost)).toEqual([100, 300, 700, 1500])
    expect(STATION.levels.map((l) => l.platforms)).toEqual([2, 3, 4, 6])
    expect(AIRPORT.levels.map((l) => l.cost)).toEqual([800, 1500, 3000, 6000])
    expect(AIRPORT.levels.map((l) => l.gates)).toEqual([2, 4, 8, 12])
    for (const kind of ['station', 'airport'] as Stop[]) {
      levelsOf(kind).slice(1).forEach((l, n) => {
        const before = levelsOf(kind)[n]
        expect(l.transport!).toBeGreaterThan(before.transport!)
        expect(l.upkeep).toBeGreaterThan(before.upkeep)
        expect(l.days).toBeGreaterThan(before.days)
        // It never loses ground.
        const [a, b] = [n + 1, n + 2].map((size) => groundOf({ kind, x: 0, z: 0, turn: 0, size }))
        expect(b.w * b.d).toBeGreaterThanOrEqual(a.w * a.d)
      })
    }
    expect(STATION.levels[3].draw).toBeGreaterThan(STATION.levels[2].draw)
    expect(numbersOf(station({ size: 3 })).upkeep).toBe(STATION.levels[2].upkeep)
  })

  it('open only when the work is done, and earn 30% less until then', () => {
    const start = game([city(1, 0), city(2, 8)], [[1, 2]])
    const before = railwayMoney(start, start.railways[0]).tickets
    const busy = startUpgrade(startUpgrade(start, 1, 'station')!, 2, 'station')!
    expect(busy.money).toBe(start.money - 600)
    expect(railwayMoney(busy, busy.railways[0]).tickets).toBeCloseTo(before * (1 - UPGRADE.less), 6)
    expect(stationFacts(busy, busy.cities[0]).level).toBe(1)
    expect(whyNoUpgrade(busy, busy.cities[0], busy.cities[0].placed[1])).toContain('already')
    expect(finishUpgrades({ ...busy, day: 19 })).toEqual({ ...busy, day: 19 })
    const done = advance(busy, 20)
    expect(done.cities[0].placed[1]).toMatchObject({ size: 2 })
    expect(done.cities[0].placed[1].upgrade).toBeUndefined()
    expect(done.gov.history.some((h) => h.text.includes('reaches level 2'))).toBe(true)
    expect(cityPassengers(done, 1)).toBeGreaterThan(cityPassengers(start, 1))
    const air = (upgrade?: Placed['upgrade']) => effects([{ kind: 'airport', x: 0, z: 0, turn: 0, size: 2, upgrade }]).perPerson
    expect(air({ size: 3, began: 0, ready: 60 })).toBeCloseTo(air() * 0.7, 9)
  })

  it('a line needs a free platform at both ends', () => {
    const cities = [city(1, 0), city(2, 8), city(3, -8), city(4, 16), city(5, -16)]
    const full = game(cities, [[1, 2], [1, 3]])
    expect(whyNoLine(full, 1, 4)).toContain('Upgrade its station')
    expect(whyNoLine(full, 4, 1)).toContain('City 1')
    expect(whyNoLine(full, 4, 5)).toBe('')
    const busy = startUpgrade(full, 1, 'station')!
    expect(whyNoLine(busy, 1, 4)).toContain('not ready')
    expect(whyNoLine(advance(busy, 20), 1, 4)).toBe('')
  })

  it('old countries keep the platforms and the airport they had', () => {
    const old = game([city(1, 0, [station({ size: undefined }), { kind: 'airport', x: 900, z: 0, turn: 0 }]), city(2, 8), city(3, -8), city(4, 16)], [[1, 2], [1, 3], [1, 4]])
    const now = upgrade(old)
    expect(now.cities[0].placed.map((p) => p.size)).toEqual([undefined, 2, 2])
    expect(numbersOf(now.cities[0].placed[2])).toMatchObject({ perPerson: 0.0035, upkeep: 12, transport: 12 })
    expect(upgrade(now)).toEqual(now)
  })

  it('new ones begin at level 1, and need their ground and their money', () => {
    const start = foundCity(newGame(3), { x: 4, z: 4, radius: 1.5, name: 'Test' })!
    const rich = { ...start, money: 1e5 }
    const built = placeBuilding(rich, 1, { kind: 'airport', x: 800, z: 0, turn: 0 }, 800)!
    const airport = built.cities[0].placed[0]
    expect(airport.size).toBe(1)
    const blocked = { ...built.cities[0], placed: [airport, { kind: 'school', x: 800, z: -120, turn: 0 }] }
    expect(whyNoUpgrade(built, blocked, airport)).toBe('')
    const second = { ...airport, size: 2 }
    expect(whyNoUpgrade(built, { ...blocked, placed: [second, blocked.placed[1]] }, second)).toContain('school')
    expect(whyNoUpgrade({ ...built, money: 10 }, built.cities[0], airport)).toContain('more money')
  })

  it('a larger station makes room on the other side of its tracks', () => {
    const at = { x: 4, z: 4, radius: 2, seed: 4321, firstRadius: 2 }
    const lines = planCity({ ...at, placed: [] }, cityGround({ ...at, placed: [] }))
    const [x, z] = lines.at(40, 86 * 2 - 28.5)
    const placed = (size: number): Placed[] => [{ kind: 'rail', x: 0, z: 0, turn: 0, line: 'v2' }, station({ x, z, turn: lines.turnAt(40, 172), size, people: 30_000 })]
    const houses = [1, 4].map((size) => {
      const c = { ...at, placed: placed(size) }
      const plan = planCity(c, cityGround(c))
      const grown = growCity(plan, 40_000, at.seed)
      for (const s of plan.sites) for (const q of grown.ground.keys()) expect([s.shape, ...s.throat].some((shape) => overlap(shape, plan.shapes.get(q)!)) && s.shape.length === 0).toBe(false)
      return { ground: plan.sites[0], quarters: grown.ground.size, plan, grown }
    })
    const [small, large] = houses
    for (const q of large.grown.ground.keys()) for (const shape of large.ground.throat) expect(overlap(shape, large.plan.shapes.get(q)!)).toBe(false)
    expect(small.ground.throat).toHaveLength(0)
    expect(large.ground.throat).toHaveLength(2)
  })
})
