import { describe, expect, it } from 'vitest'
import { CITY_VIEW } from '../game/balance'
import { cityGround } from '../game/cityLand'
import { growCity, planCity } from '../game/cityPlan'
import type { City } from '../game/game'
import { suggest } from '../game/place'
import { Traffic } from './traffic'
import { Trains } from './trains'

describe('cars and trains', () => {
  it('no car stands on the tracks when a train passes', () => {
    let city: City = { id: 1, name: 'Test', x: -18, z: 8.6, radius: 3, firstRadius: 3, population: 138_000, seed: 594174436, capital: true, foundedDay: 0, placed: [] }
    for (const kind of ['rail', 'station'] as const) {
      const land = cityGround(city)
      const plan = planCity(city, land)
      const found = suggest({ city, land, plan, growth: growCity(plan, city.population, city.seed) }, kind, 0, 0)!
      city = { ...city, placed: [...city.placed, found.placed] }
    }
    const land = cityGround(city)
    const plan = planCity(city, land)
    const growth = growCity(plan, city.population, city.seed)
    const rail = plan.rail!
    const crossings = new Map<string, [number, number, number]>()
    for (const road of plan.roads) {
      if (!growth.roads.has(road.id) || road.id[0] === rail.line[0] || road.id.startsWith('way')) continue
      for (const node of [road.a, road.b]) {
        const [i, j] = node.split(',').map(Number)
        if ((rail.along ? j : i) === rail.n) crossings.set(node, [...plan.at(i * CITY_VIEW.blockLong, j * CITY_VIEW.blockShort), road.half])
      }
    }
    const trains = new Trains(rail, city.placed[1], plan.radius, 9000, crossings)
    const traffic = new Traffic(land, plan, 4)
    traffic.setRoads(growth)
    traffic.setCount(170)
    expect(crossings.size).toBeGreaterThan(3)
    const [m, c] = [trains.matrices, traffic.matrices]
    let hits = 0
    let passed = 0
    const where = new Set<string>()
    for (let t = 0; t < 300; t += 0.1) {
      trains.update(t)
      traffic.closed = trains.closed
      traffic.update(0.1)
      for (let n = 0; n < trains.count; n++) {
        const k = n * 16
        for (let i = 0; i < traffic.count; i++) {
          const [dx, dz] = [c[i * 16 + 12] - m[k + 12], c[i * 16 + 14] - m[k + 14]]
          const [ahead, side] = [Math.abs(dx * m[k + 8] + dz * m[k + 10]), Math.abs(dx * m[k] + dz * m[k + 2])]
          if (ahead < 11 && side < 3.6) hits++, where.add(`${t.toFixed(0)}s car ${i} carriage ${n}`)
          else if (ahead < 11 && side < 25) passed++
        }
      }
    }
    expect(passed).toBeGreaterThan(20)
    expect([...where].slice(0, 8)).toEqual([])
    expect(hits).toBe(0)
  }, 30_000)
})
