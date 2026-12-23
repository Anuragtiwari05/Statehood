import { describe, expect, it } from 'vitest'
import { TIMETABLE, TRAINS } from './balance'
import { newGame, type City, type Game } from './game'
import { buildRailway, closeRailway, lineMoney, railwayRoute } from './railway'
import { changeTrain, cityLinks, dayPlan, levelFor, railMoney, railwayMoney, startTrain, stationFacts, stopTrain, ways, whyNoTrain } from './timetable'

const city = (id: number, name: string, x: number, z: number, population: number): City => ({
  id, name, x, z, radius: 2, seed: id, population, foundedDay: 0, capital: id === 1, placed: [{ kind: 'station', x: 0, z: 0, turn: 0 }],
})
/** Three cities in a row, joined one after the other. */
function country(): Game {
  let game: Game = { ...newGame(), money: 1e6, nextId: 10, cities: [city(1, 'Shahbad', -8, 5, 90_000), city(2, 'Tajik', 0, 5, 40_000), city(3, 'Sahilganj', 8, 5, 80_000)] }
  game = buildRailway(game, 1, 2, [[-8, 5], [0, 5]])!
  return buildRailway(game, 2, 3, [[0, 5], [8, 5]])!
}

describe('trains with a route and a timetable', () => {
  it('gives each new line a train that earns the same as before', () => {
    const game = country()
    expect(game.trains.map((t) => t.stops)).toEqual([[1, 2], [2, 3]])
    const r = game.railways[0]
    const { length, upkeep } = railwayRoute(r)
    expect(railwayMoney(game, r).profit).toBeCloseTo(lineMoney(game.cities[0], game.cities[1], length, upkeep).profit, 6)
  })

  it('sends a train to a city via another one, and earns more with it', () => {
    const game = country()
    expect(ways(game, 1, 3)).toEqual([[1, 2, 3]])
    const more = startTrain(game, [1, 2, 3], 2)!
    expect(railMoney(more)).toBeGreaterThan(railMoney(game))
    expect(cityLinks(more, 1).map((l) => l.name)).toContain('Sahilganj via Tajik')
    expect(whyNoTrain(more, [3, 2, 1])).toMatch('already')
    expect(whyNoTrain(more, [1, 3])).toMatch('not joined')
    const plan = dayPlan(more, more.cities[0])
    expect(plan.some((d) => d.to === 'Sahilganj' && d.via === 'Tajik')).toBe(true)
    // In the middle city it goes on, in both directions.
    expect(new Set(dayPlan(more, more.cities[1]).filter((d) => d.train === more.trains[2].id).map((d) => d.to))).toEqual(new Set(['Shahbad', 'Sahilganj']))
  })

  it('changes and stops trains, and stops those that lost a line', () => {
    const game = startTrain(country(), [1, 2, 3], 3)!
    const id = game.trains[2].id
    expect(changeTrain(game, id, 6)!.trains[2].every).toBe(6)
    expect(changeTrain(game, id, 5)).toBeNull()
    expect(stopTrain(game, id)!.trains).toHaveLength(2)
    expect(closeRailway(game, game.railways[1].id)!.trains.map((t) => t.stops)).toEqual([[1, 2]])
  })

  it('has no passengers without trains, and never more than the limit', () => {
    const game = country()
    const r = game.railways[0]
    const normal = railwayMoney(game, r).passengers
    expect(railwayMoney({ ...game, trains: [] }, r).passengers).toBe(0)
    expect(railwayMoney(changeTrain(game, r.id, 1)!, r).passengers).toBeCloseTo(normal * TIMETABLE.most, 6)
  })

  it('keeps one train at a time at a platform', () => {
    const game = startTrain(changeTrain(country(), 10, 1)!, [1, 2, 3], 1)!
    const last = new Map<number, number>()
    for (const d of dayPlan(game, game.cities[1])) {
      expect(d.leave - (last.get(d.platform) ?? -TRAINS.apart)).toBeGreaterThanOrEqual(TRAINS.apart)
      last.set(d.platform, d.leave)
    }
    expect(last.size).toBe(2)
  })

  it('knows which level has room for the lines of a station', () => {
    expect([0, 2, 3, 4, 5, 6, 9].map(levelFor)).toEqual([1, 1, 2, 3, 4, 4, 4])
    const facts = stationFacts(country(), country().cities[1])
    expect(facts).toMatchObject({ level: 1, free: 0 })
    expect(facts.passengers).toBeGreaterThan(0)
  })
})
