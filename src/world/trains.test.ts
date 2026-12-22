import { describe, expect, it } from 'vitest'
import { TRAINS } from '../game/balance'
import { cityGround } from '../game/cityLand'
import { growCity, planCity } from '../game/cityPlan'
import { type City } from '../game/game'
import { suggest } from '../game/place'
import { secondsIn, Trains, travel } from './trains'

const make = (x: number, z: number, radius: number, population: number, passengers: number) => {
  let city: City = { id: 1, name: 'Test', x, z, radius, firstRadius: radius, population, seed: 4711, capital: true, foundedDay: 0, placed: [] }
  for (const kind of ['rail', 'station'] as const) {
    const land = cityGround(city)
    const plan = planCity(city, land)
    const found = suggest({ city, land, plan, growth: growCity(plan, population, city.seed) }, kind, 0, 0)!
    city = { ...city, placed: [...city.placed, found.placed] }
  }
  const plan = planCity(city, cityGround(city))
  const station = city.placed[1]
  return { station, rail: plan.rail!, trains: new Trains(plan.rail!, station, plan.radius, passengers, new Map([['0,0', [0, 0, 5]]])) }
}

describe('trains in the city', () => {
  it('brakes softly, waits, and leaves', () => {
    const [before, after] = [900, 1000]
    let last = 0
    let still = 0
    for (let t = 0; ; t += 0.1) {
      const m = travel(t, before, after)
      if (!m) break
      const way = m.come + m.gone
      expect(way - last).toBeLessThan(TRAINS.speed * 0.1 + 0.01)
      expect(way).toBeGreaterThanOrEqual(last - 1e-6)
      if (way === last && t) still += 0.1
      last = way
    }
    expect(last).toBeGreaterThan(before + after - 5)
    expect(still).toBeGreaterThan(TRAINS.wait - 0.5)
    expect(still).toBeLessThan(TRAINS.wait + 0.5)
    expect(secondsIn(before)).toBeLessThan(60)
  })

  // An inland city, one beside the river, one at the coast, and one with many passengers.
  it.each([
    [-18, 8.6, 3, 54_000, 400],
    [-5.4, 7.7, 1.5, 9_000, 30],
    [25.7, 21.3, 1.55, 52_000, 700],
    [10, 8, 2.4, 200_000, 9000],
  ])('never lets two trains touch, and stops them at the station (%f, %f)', (x, z, radius, population, passengers) => {
    const { trains, station, rail } = make(x, z, radius, population, passengers)
    const long = 19.7 + trains.coaches * 21.5
    let [stood, first, gap, off] = [0, 0, Infinity, 0]
    for (let time = 0; time < 700; time += 0.5) {
      const now = trains.running(time)
      for (const a of now) {
        for (const b of now) {
          if (a === b || a.trip !== b.trip) continue
          gap = Math.min(gap, Math.abs(a.front - b.front) - long)
        }
      }
      trains.update(time)
      const near = Array.from({ length: trains.count }, (_, n) => Math.hypot(trains.matrices[n * 16 + 12] - station.x, trains.matrices[n * 16 + 14] - station.z)).filter((d) => d < 45)
      if (near.length > 2) {
        stood++
        first ||= time
      }
      for (let n = 0; n < trains.count && time % 5 === 0; n++) {
        const [a, b] = [trains.matrices[n * 16 + 12], trains.matrices[n * 16 + 14]]
        let near = Infinity
        for (const [p, q] of rail.points) near = Math.min(near, Math.hypot(p - a, q - b))
        off = Math.max(off, near)
      }
    }
    expect(gap).toBeGreaterThan(8)
    expect(off).toBeLessThan(9)
    expect(stood * 0.5).toBeGreaterThan(40)
    expect(first).toBeLessThan(20)
    trains.update(TRAINS.firstStop + 1)
    expect(trains.count).toBeGreaterThan(2)
  })
})
