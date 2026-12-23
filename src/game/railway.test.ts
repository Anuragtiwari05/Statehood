import { describe, expect, it } from 'vitest'
import { advance, newGame, removeBuilding, totalIncome, whyKeep, type City, type Game } from './game'
import { bestRoute, buildRailway, checkRoute, closeRailway, drawnRoute, lineMoney, reachableByRail, whyNoLine } from './railway'
import { railwayMoney } from './timetable'

const rail = { kind: 'rail', x: 0, z: 0, turn: 0, line: 'v2' }
const station = { kind: 'station', x: 50, z: 0, turn: 0 }
const city = (id: number, name: string, x: number, z: number, population = 50_000, placed: City['placed'] = [rail, station]): City => ({
  id, name, x, z, radius: 1.5, seed: id * 7919, population, foundedDay: 0, capital: id === 1, placed,
})
/** The places of real cities in the player's country. */
const game: Game = {
  ...newGame(),
  money: 50_000,
  cities: [city(1, 'Shahbad', -5.4, 7.7), city(2, 'Sahilganj', 25.7, 21.3), city(3, 'Meheer', -18, 8.6), city(4, 'Tajik', 20.9, 14.7, 12_000, []), city(5, 'Barfan', 6, -8, 9000)],
  nextId: 6,
}
const at = (id: number) => game.cities.find((c) => c.id === id)!

describe('railways', () => {
  it('finds a dry way inside the country between any two cities', () => {
    for (const a of game.cities) {
      for (const b of game.cities) {
        if (a.id >= b.id) continue
        const way = bestRoute(game.cities, a, b)
        expect(way, `${a.name} ${b.name}`).not.toBeNull()
        const check = checkRoute(way!)
        expect(check.text, `${a.name} ${b.name}`).toBe('')
        const straight = Math.hypot(a.x - b.x, a.z - b.z)
        expect(check.length).toBeGreaterThan(straight * 0.9)
        expect(check.length).toBeLessThan(straight * 1.7 + 6)
      }
    }
  }, 20_000)

  it('crosses a river on a bridge and pays for it', () => {
    const check = checkRoute(bestRoute(game.cities, at(1), at(3))!)
    expect(check.bridges).toBe(1)
    expect(check.cost).toBeGreaterThan(check.length * 20)
  })

  it('refuses water and other countries, and says why', () => {
    expect(checkRoute([[-5, 8], [40, 20]]).text).toContain('water')
    expect(checkRoute([[-18, 8], [-48, 2]]).text).toContain('country')
    expect(buildRailway(game, 1, 2, [[-5, 8], [40, 20]])).toBeNull()
  })

  it('costs more through mountains', () => {
    const [plain, high] = [checkRoute([[-16, 8], [-10, 8]]), checkRoute([[-20, -17.5], [-14, -17.5]])]
    expect(high.parts.mountain).toBeGreaterThan(2)
    expect(high.cost).toBeGreaterThan(plain.cost * 2)
  })

  it('follows a line drawn by hand', () => {
    const drawn: [number, number][] = Array.from({ length: 40 }, (_, k) => [-5.4 - k * 0.32, 7.7 + Math.sin((k / 39) * Math.PI) * 6])
    const way = drawnRoute(at(1), at(3), drawn)
    expect(checkRoute(way).ok).toBe(true)
    expect(Math.max(...way.map((p) => p[1]))).toBeGreaterThan(12)
    // A longer way than needed costs more.
    expect(checkRoute(way).cost).toBeGreaterThan(checkRoute(bestRoute(game.cities, at(1), at(3))!).cost)
  })

  it('joins only cities with a station, and only once', () => {
    expect(whyNoLine(game, 1, 4)).toBe('Tajik has no station yet.')
    const way = bestRoute(game.cities, at(1), at(3))!
    const next = buildRailway(game, 1, 3, way)!
    expect(next.money).toBe(game.money - checkRoute(way).cost)
    expect(whyNoLine(next, 3, 1)).toContain('already')
    expect(buildRailway(next, 3, 1, way)).toBeNull()
    expect(buildRailway({ ...game, money: 10 }, 1, 3, way)).toBeNull()
    // Its station cannot be taken away now.
    expect(whyKeep(next.cities[0], station, next.railways)).not.toBe('')
    expect(removeBuilding(next, 1, next.cities[0].placed[1])).toBeNull()
  })

  it('earns well between big near cities, and loses between villages', () => {
    const money = (people: number, length: number) => lineMoney({ ...at(1), population: people }, { ...at(3), population: people }, length, length).profit
    expect(money(100_000, 13)).toBeGreaterThan(150)
    expect(money(12_000, 13)).toBeGreaterThan(0)
    expect(money(1200, 13)).toBeLessThan(0)
    expect(money(50_000, 10)).toBeGreaterThan(money(50_000, 40))
    const factory = { ...at(1), placed: [...at(1).placed, { kind: 'factory', x: 0, z: 0, turn: 0 }] }
    const port = { ...at(3), placed: [...at(3).placed, { kind: 'port', x: 0, z: 0, turn: 0 }] }
    expect(lineMoney(factory, port, 13, 13).freight).toBeGreaterThan(0)
  })

  it('brings its money every day, and part of its price when it closes', () => {
    const next = buildRailway(game, 1, 3, bestRoute(game.cities, at(1), at(3))!)!
    const profit = railwayMoney(next, next.railways[0]).profit
    expect(profit).toBeGreaterThan(0)
    expect(totalIncome(next) - totalIncome(game)).toBeCloseTo(profit)
    expect(advance(next, 1).money - next.money).toBeCloseTo(totalIncome(next))
    const shut = closeRailway(next, next.railways[0].id)!
    expect(shut.railways).toHaveLength(0)
    expect(shut.money).toBeGreaterThan(next.money)
    expect(shut.money).toBeLessThan(game.money)
  })

  it('knows which cities a train can reach', () => {
    const lines = [{ a: 1, b: 3 }, { a: 3, b: 5 }]
    expect([...reachableByRail(lines, 1)].sort()).toEqual([1, 3, 5])
    expect([...reachableByRail(lines, 2)]).toEqual([2])
  })
})
