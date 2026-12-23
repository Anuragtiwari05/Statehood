import { expect, test } from 'vitest'
import { LOCAL } from './balance'
import { cityGround } from './cityLand'
import { growCity, insideShape, planCity } from './cityPlan'
import type { City, Placed } from './game'
import { emptyHouses, localitiesOf, localityOf, withSites } from './localities'

const make = (placed: Partial<Placed>[] = [], population = 90_000) => {
  const city = { id: 1, name: 'A', x: -5.4, z: 7.7, radius: 3, seed: 5, population, foundedDay: 0, capital: true, placed: placed as Placed[] } as City
  const land = cityGround(city)
  return { city, land, plan: planCity(city, land) }
}

test('every block belongs to one locality, and names are used once', () => {
  const { city, plan, land } = make()
  const all = localitiesOf(city, plan, land, 60)
  expect(all.flatMap((l) => l.blocks)).toHaveLength(plan.blocks.length)
  expect(new Set(all.map((l) => l.name)).size).toBe(all.length)
  expect(all[0].name).toBe('Purana Shehr')
  expect(all.every((l) => l.score >= 0 && l.score <= 100)).toBe(true)
  expect(localitiesOf(city, plan, land, 60)).toEqual(all)
})

test('a station makes the parts around it better, a power station worse', () => {
  const { city, plan, land } = make()
  const plain = localitiesOf(city, plan, land, 60)
  const l = plain[4]
  const change = (kind: string) => localitiesOf({ ...city, placed: [{ kind, x: l.x, z: l.z, turn: 0 }] }, plan, land, 60)[4].score - l.score
  expect(change('station')).toBeGreaterThan(8)
  expect(change('power')).toBeLessThan(-8)
})

test('new houses come nearer to a station that was built later, and old ones stay', () => {
  const small = make([], 8000)
  const before = growCity(small.plan, 8000, 5)
  // Some free quarters away from the houses
  const q = small.plan.order[Math.round(before.ground.size * 3)]
  const [x, z] = small.plan.at((q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2)
  const hospital = (draws: boolean) => make([{ kind: 'hospital', x, z, turn: 0, people: 8000, draws }], 8000).plan
  const near = (plan: ReturnType<typeof hospital>) => plan.order.slice(0, before.ground.size * 2).filter((o) => Math.hypot(plan.at(o.u0, o.v0)[0] - x, plan.at(o.u0, o.v0)[1] - z) < 400).length
  const [plain, drawn] = [hospital(false), hospital(true)]
  expect(near(drawn)).toBeGreaterThan(near(plain))
  const ids = (plan: typeof plain) => growCity(plan, 8000, 5).buildings.map((b) => b.id)
  expect(ids(drawn)).toEqual(ids(plain))
})

test('building sites show what comes next, and never stand on a house', () => {
  const { plan } = make()
  for (const population of [2500, 20_000, 90_000, 260_000]) {
    const now = withSites(plan, population, 5, true, 12)
    expect(now.sites.length).toBeLessThanOrEqual(12)
    const later = new Set(LOCAL.steps.flatMap((s) => growCity(plan, population * (1 + s), 5).buildings.map((b) => b.id)))
    for (const s of now.sites) {
      expect(later.has(s.building.id)).toBe(true)
      expect(now.buildings.every((b) => Math.hypot(b.x - s.building.x, b.z - s.building.z) > 5)).toBe(true)
    }
    for (const [q, kind] of now.ground) if (kind === 'earth') expect(now.buildings.some((b) => insideShape(plan.shapes.get(q)!, b.x, b.z))).toBe(false)
  }
  expect(withSites(plan, 90_000, 5, true, 12).sites.length).toBeGreaterThan(3)
  expect(withSites(plan, 90_000, 5, false, 12).sites).toHaveLength(0)
})

test('the worst localities empty first', () => {
  const { city, plan, land } = make([{ kind: 'power', x: 300, z: 300, turn: 0 }])
  const all = localitiesOf(city, plan, land, 40)
  const { buildings } = growCity(plan, 90_000, 5)
  expect(emptyHouses(buildings, all, 0).size).toBe(0)
  const empty = emptyHouses(buildings, all, 0.2)
  expect(empty.size).toBe(Math.round(buildings.length * 0.2))
  const score = new Map(all.map((l) => [l.id, l.score]))
  const mean = (list: typeof buildings) => list.reduce((s, b) => s + score.get(localityOf({ i: +b.id.split(/[,/:]/)[0], j: +b.id.split(/[,/:]/)[1] }))!, 0) / list.length
  expect(mean(buildings.filter((b) => empty.has(b.id)))).toBeLessThan(mean(buildings.filter((b) => !empty.has(b.id))) - 3)
})
