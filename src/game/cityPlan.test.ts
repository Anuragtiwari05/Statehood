import { describe, expect, it } from 'vitest'
import { CITY } from './balance'
import { BUILDS, KINDS, whyNot, type Kind } from './builds'
import { cityGround } from './cityLand'
import { overlap } from './cityLines'
import { builtQuarters, growCity, insideShape, planCity, strip } from './cityPlan'
import { suggestSite, type City, type Placed } from './game'
import { checkPlace, suggest, type Ground } from './place'

const make = (x: number, z: number, radius = 1.5, seed = 12345, firstRadius = radius, placed: Placed[] = [], population = 3000) => {
  const city: City = { id: 1, name: 'Kohsar', x, z, radius, seed, firstRadius, placed, population, foundedDay: 0, capital: true }
  const land = cityGround(city)
  const plan = planCity(city, land)
  return { land, seed, plan, city, growth: growCity(plan, population, seed) }
}
/** The same city after building something at the suggested place. */
const build = (g: Ground, kind: Kind, population = g.city.population) => {
  const found = suggest(g, kind, 0, 0)
  if (!found?.check.ok) return null
  const { x, z, radius, seed, firstRadius, placed } = g.city
  return make(x, z, radius, seed, firstRadius, [...placed, { ...found.placed, people: population }], population)
}
const places = [
  { name: 'river', ...make(-6, -1) },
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
      }
    }
  })

  it('stops every road at the river until there is a bridge', () => {
    const { plan, land, seed, city, growth } = places[0]
    const wet = (p: typeof plan) => p.roads.filter((r) => r.points.some(([x, z]) => land.height(x, z) < 1))
    expect(wet(plan)).toEqual([])
    expect(plan.crossings.length).toBeGreaterThan(0)
    const best = [...plan.crossings].sort((a, b) => b.opens - a.opens)[0]
    expect(best.opens).toBeGreaterThan(0)
    for (const kind of KINDS.filter((k) => BUILDS[k].group === 'bridges')) {
      const after = build({ city, land, plan, growth }, kind)!
      expect(wet(after.plan).length, kind).toBeGreaterThan(0)
      expect(wet(after.plan).every((r) => r.bridge === kind)).toBe(true)
      expect(after.plan.order.length).toBe(plan.order.length + best.opens)
      expect(suggest({ city, land, plan, growth }, kind, 0, 0)!.check.cost).toBeGreaterThan(200)
      // The houses that were there stay, and new land fills later.
      const first = Math.round(builtQuarters(3000))
      const ids = (p: typeof plan) => p.order.slice(0, first).map((q) => `${q.block.id}/${q.n}`)
      expect(ids(after.plan)).toEqual(ids(plan))
      expect(growCity(after.plan, 400_000, seed).ground.size).toBeGreaterThan(growCity(plan, 400_000, seed).ground.size)
    }
  })

  it('finds a green place for everything that is possible', { timeout: 30_000 }, () => {
    for (const place of places) {
      let now: Ground = place
      const built: string[] = []
      for (const kind of KINDS) {
        if (whyNot(kind, now.city)) continue
        const next = build(now, kind)
        if (!next) continue
        now = next
        built.push(kind)
      }
      const must = KINDS.filter((k) => BUILDS[k].group === 'government' || k === 'rail' || k === 'station')
      expect(built, place.name).toEqual(expect.arrayContaining(must))
      expect(built.includes('port'), place.name).toBe(place.name === 'coast')
      if (place.name === 'plain') expect(built).toContain('airport')

      // Cars can drive from the middle to every bridge, airport and port, also when the city is small.
      const seen = new Set(['0,0'])
      const open = now.plan.roads.filter((r) => now.growth.roads.has(r.id))
      for (let before = 0; seen.size > before; ) {
        before = seen.size
        for (const r of open) if (seen.has(r.a) || seen.has(r.b)) seen.add(r.a).add(r.b)
      }
      for (const kind of ['airport', 'port']) if (built.includes(kind)) expect(seen.has(`gate:${kind}`), `${place.name} ${kind}`).toBe(true)
      const roadsAt = (node: string) => open.filter((r) => r.a === node || r.b === node).length
      for (const c of now.plan.crossings) if (c.built) for (const node of [c.roads[0].a, c.roads.at(-1)!.b]) expect(roadsAt(node), `${place.name} ${c.id} ends at a road`).toBeGreaterThan(1)
      for (const c of now.plan.crossings) if (c.built) for (const r of c.roads) expect(seen.has(r.a) && seen.has(r.b), `${place.name} ${c.id}`).toBe(true)

      // Nothing stands on the ground of something else, or on the tracks.
      const { plan, land } = now
      for (const people of [3000, 60_000, 700_000]) {
        const { buildings, roads } = growCity(plan, people, place.seed)
        expect(buildings.length).toBeGreaterThan(15)
        const onSite = (x: number, z: number) => plan.sites.some((s) => insideShape(s.shape, x, z))
        const onTracks = (x: number, z: number) => plan.rail!.points.some(([a, b]) => Math.hypot(a - x, b - z) < 14)
        expect(buildings.filter((b) => onSite(b.x, b.z) || onTracks(b.x, b.z)), place.name).toEqual([])
        expect(plan.roads.filter((r) => roads.has(r.id) && !r.id.startsWith('way') && r.points.some(([x, z]) => onSite(x, z))), place.name).toEqual([])
      }
      for (const s of plan.sites) {
        if (s.kind === 'port') continue
        const heights = [...s.shape, [s.placed.x, s.placed.z]].map(([x, z]) => land.height(x, z))
        expect(Math.max(...heights) - Math.min(...heights), `${place.name} ${s.kind}`).toBeLessThan(2)
      }
    }
  })

  it('never lets two bridges cross each other', () => {
    // Here a street along the river and one across it meet over the water.
    let now: Ground = make(-5.4253, 7.6643, 3, 3672962430, 3, [], 70_000)
    const first = now.plan.crossings.length
    let count = 0
    for (let next = build(now, 'bridge_beam'); next && count < 30; next = build(now, 'bridge_beam')) {
      now = next
      count++
    }
    expect(first).toBeGreaterThan(2)
    expect(count).toBeGreaterThan(2)
    const built = now.plan.crossings.filter((c) => c.built).map((c) => strip(c.a, c.b, c.roads[0].half))
    expect(built).toHaveLength(count)
    built.forEach((a, n) => expect(built.slice(n + 1).some((b) => overlap(a, b))).toBe(false))
  })

  it('keeps the houses of a full city when something new is built', () => {
    const start = make(12, 3, 1.5, 12345, 1.5, [], 60_000)
    const after = build(start, 'parliament')!
    const left = new Set(after.growth.buildings.map((b) => b.id.split(':')[0]))
    const gone = start.growth.buildings.filter((b) => !left.has(b.id.split(':')[0]))
    expect(gone.length).toBeGreaterThan(0)
    // Only the blocks beside it change, and as many people live in the city as before.
    const [site] = after.plan.sites
    expect(gone.filter((b) => Math.hypot(b.x - site.placed.x, b.z - site.placed.z) > 190)).toEqual([])
    expect(after.growth.ground.size).toBe(start.growth.ground.size)
  })

  it('says why a place is not possible', () => {
    const { plan, land, growth, city } = places[0]
    const g = { plan, land, growth, city }
    const turn = plan.turnAt(0, 0)
    expect(checkPlace(g, { kind: 'bank', x: 0, z: 0, turn })).toMatchObject({ ok: false, text: 'A main road is in the way.' })
    expect(checkPlace(g, { kind: 'bank', x: 3000, z: 0, turn }).text).toBe('Too far from the city.')
    const wet = plan.crossings[0].middle
    expect(checkPlace(g, { kind: 'court', x: wet[0], z: wet[1], turn }).text).toBe('There is water here.')
    expect(suggest(places[1], 'port', 0, 0)).toBeNull()
    expect(suggest(places[1], 'bridge_arch', 0, 0)).toBeNull()
    expect(suggest(places[1], 'station', 0, 0)).toBeNull()
  })

  it('keeps the old streets when the player buys more land', () => {
    const [small, big] = [make(12, 3, 1.5), make(12, 3, 2, 12345, 1.5)]
    const roads = new Set(big.plan.roads.map((r) => r.id))
    expect(small.plan.roads.filter((r) => !roads.has(r.id)).length).toBeLessThan(small.plan.roads.length * 0.04)
    const before = growCity(small.plan, 9000, 5)
    const after = new Set(growCity(big.plan, 9000, 5).buildings.map((b) => b.id))
    expect(before.buildings.filter((b) => after.has(b.id)).length / before.buildings.length).toBeGreaterThan(0.9)
  })

  it('works on every place the game suggests', () => {
    const s = suggestSite([])!
    const { plan, seed } = make(s.x, s.z, CITY.startRadius)
    expect(growCity(plan, 1200, seed).buildings.length).toBeGreaterThan(15)
  })
})
