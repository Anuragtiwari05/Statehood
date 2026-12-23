import { describe, expect, it } from 'vitest'
import { flightPlan, flightState, placesToFly } from './airport'
import { AIRPORT } from './balance'
import { newGame, type City, type Game } from './game'
import { newWorld } from './nations'

const city = (id: number, name: string, size: number): City => ({
  id, name, x: id * 5, z: 5, radius: 2, seed: id, population: 90_000, foundedDay: 0, capital: id === 1, placed: size ? [{ kind: 'airport', x: 0, z: 0, turn: 0, size }] : [],
})
const country = (level: number): Game => ({ ...newGame(), world: newWorld(), cities: [city(1, 'Shahbad', level), city(2, 'Tajik', 1), city(3, 'Sahilganj', 0)] })

describe('flights', () => {
  it('has a flight for each gate, and more with each level', () => {
    let last = 0
    AIRPORT.levels.forEach(({ gates }, n) => {
      const game = country(n + 1)
      const plan = flightPlan(game, game.cities[0])
      expect(plan.length).toBeGreaterThan(last)
      last = plan.length
      expect(new Set(plan.map((f) => f.gate)).size).toBe(gates)
      expect(plan.every((f, i) => !i || f.leave - plan[i - 1].leave >= 10)).toBe(true)
    })
    expect(flightPlan(country(1), city(3, 'Sahilganj', 0))).toEqual([])
  })

  it('flies to own airports and to neighbours in peace, and far away only from the second terminal', () => {
    const game = country(3)
    expect(placesToFly(game, game.cities[0]).home).toEqual(['Tajik'])
    const { near } = placesToFly(game, game.cities[0])
    game.world.nations[0].war = 4
    expect(placesToFly(game, game.cities[0]).near).toEqual(near.slice(1))
    const names = new Set(flightPlan(game, game.cities[0]).map((f) => f.to))
    expect(names.has('Tajik') && !names.has(near[0])).toBe(true)
    expect(names.has('Samarpur')).toBe(false)
    const big = country(4)
    expect(flightPlan(big, big.cities[0]).filter((f) => f.gate > 8).every((f) => f.abroad)).toBe(true)
  })

  it('calls people to the gate in time', () => {
    expect([60, 30, 8, 2, -1].map(flightState)).toEqual(['On time', 'Boarding', 'Last call', 'Closed', 'Leaving'])
  })
})
