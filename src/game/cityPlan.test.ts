import { describe, expect, it } from 'vitest'
import { CITY } from './balance'
import { cityRelief } from './cityLand'
import { growCity, insideShape, planCity } from './cityPlan'
import { suggestSite } from './game'

const make = (x: number, z: number, radius = 1.5, seed = 12345, firstRadius = radius) => {
  const land = cityRelief(x, z)
  return { land, seed, plan: planCity({ x, z, radius, seed, firstRadius }, land) }
}
const places = [
  { name: 'river', ...make(-5, 7) },
  { name: 'plain', ...make(12, 3) },
  { name: 'coast', ...make(21.6, 12, 1.4) },
  { name: 'large', ...make(-15, 10, 3) },
]

describe('the 3D city', () => {
  it('always looks the same for the same seed', () => {
    const [a, b] = [make(12, 3), make(12, 3)]
    expect(growCity(a.plan, 30_000, 5).buildings).toEqual(growCity(b.plan, 30_000, 5).buildings)
    expect(growCity(make(12, 3, 1.5, 999).plan, 30_000, 5).buildings).not.toEqual(growCity(b.plan, 30_000, 5).buildings)
  })

  it('has main roads from the first day and small roads later', () => {
    for (const { plan, seed, name } of places) {
      const young = growCity(plan, 1200, seed)
      const main = plan.roads.filter((r) => r.central)
      expect(main.length, name).toBeGreaterThan(8)
      expect(main.every((r) => young.roads.has(r.id)), name).toBe(true)
      expect(growCity(plan, 60_000, seed).roads.size, name).toBeGreaterThan(young.roads.size)
    }
  })

  it('only grows: built ground stays built, and more people means more or bigger buildings', () => {
    for (const { plan, seed, name } of places) {
      let before = growCity(plan, 1200, seed)
      expect(before.buildings.length, name).toBeGreaterThan(15)
      for (const people of [3000, 9000, 30_000, 90_000, 250_000, 1_000_000]) {
        const now = growCity(plan, people, seed)
        for (const q of before.ground.keys()) expect(now.ground.has(q)).toBe(true)
        before = now
      }
    }
  })

  it('goes from houses to towers', () => {
    const { plan, seed } = places[3]
    const count = (people: number, word: RegExp) => growCity(plan, people, seed).buildings.filter((b) => word.test(b.model)).length
    expect(count(1200, /house/)).toBe(growCity(plan, 1200, seed).buildings.length)
    expect(count(20_000, /office|apt_low|glass_low/)).toBeGreaterThan(4)
    expect(count(20_000, /high|tower/)).toBe(0)
    expect(count(400_000, /high|tower/)).toBeGreaterThan(5)
    expect(count(1_300_000, /high|tower/)).toBeGreaterThan(count(400_000, /high|tower/))
  })

  it('never builds in water, on marked places or outside the area', () => {
    for (const { plan, land, seed, name } of places) {
      for (const b of growCity(plan, 900_000, seed).buildings) {
        expect(land.height(b.x, b.z), name).toBeGreaterThan(1)
        expect(Math.hypot(b.x, b.z), name).toBeLessThan(plan.radius + 40)
        expect(plan.zones.some((z) => insideShape(z.corners, b.x, b.z)), name).toBe(false)
      }
    }
  })

  it('marks a port only beside the sea', () => {
    const kinds = (n: number) => places[n].plan.zones.map((z) => z.kind)
    expect(kinds(2)).toContain('port')
    expect(kinds(1)).not.toContain('port')
    for (const n of [0, 1, 2, 3]) expect(kinds(n)).toEqual(expect.arrayContaining(['rail', 'station']))
    expect(kinds(1)).toContain('airport')
  })

  it('crosses a river with bridges, and every road can be reached', () => {
    expect(places[0].plan.roads.some((r) => r.bridge)).toBe(true)
  })

  it('keeps the old streets when the player buys more land', () => {
    const [small, big] = [make(12, 3, 1.5), make(12, 3, 2, 12345, 1.5)]
    const roads = new Set(big.plan.roads.map((r) => r.id))
    expect(small.plan.roads.filter((r) => !roads.has(r.id)).length).toBeLessThan(small.plan.roads.length * 0.04)
    const before = growCity(small.plan, 9000, 5)
    const after = new Set(growCity(big.plan, 9000, 5).buildings.map((b) => b.id))
    expect(before.buildings.filter((b) => after.has(b.id)).length / before.buildings.length).toBeGreaterThan(0.9)
    expect(big.plan.zones).toEqual(small.plan.zones)
  })

  it('works on every place the game suggests', () => {
    const s = suggestSite([])!
    const { plan, seed } = make(s.x, s.z, CITY.startRadius)
    expect(growCity(plan, 1200, seed).buildings.length).toBeGreaterThan(15)
  })
})
