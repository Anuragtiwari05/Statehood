import { expect, test } from 'vitest'
import { BRIDGE } from './balance'
import { allBridges, BRIDGE_TYPES, bridgeName, describe, designOf, differences, giveDesigns, newDesigns, suited, type Design } from './bridges'
import type { City, Placed } from './game'

const city = (placed: Placed[], id = 1) => ({ id, seed: 99 * id, placed }) as unknown as City
const bridge = (n: number, kind = 'bridge_beam'): Placed => ({ kind, x: n * 40, z: n * 13, turn: 0, line: `c${n}` }) as Placed

test('no two of many bridges look the same, even of one type', () => {
  const all: Design[] = []
  for (let n = 0; n < 60; n++) {
    const [first] = newDesigns(all, BRIDGE_TYPES[n < 30 ? 0 : n % 5], n * 17)
    all.push(first)
  }
  for (let a = 0; a < all.length; a++) for (let b = 0; b < a; b++) expect(differences(all[a], all[b]).length).toBeGreaterThanOrEqual(BRIDGE.different)
  expect(new Set(all.map(describe)).size).toBe(all.length)
})

test('three designs to pick from, all of the chosen type and all new', () => {
  const old = newDesigns([], 'arch', 5)
  const next = newDesigns(old, 'arch', 5)
  expect(next).toHaveLength(3)
  expect(next.every((d) => d.type === 'arch')).toBe(true)
  const all = [...old, ...next]
  for (let a = 0; a < all.length; a++) for (let b = 0; b < a; b++) expect(differences(all[a], all[b]).length).toBeGreaterThanOrEqual(3)
})

test('a saved seed always gives the same bridge', () => {
  for (const type of BRIDGE_TYPES) expect(designOf({ type, seed: 123456 })).toEqual(designOf(JSON.parse(JSON.stringify({ type, seed: 123456 }))))
})

test('the types that suit a length', () => {
  expect(suited(40)).toContain('beam')
  expect(suited(145)[0]).toBeDefined()
  expect(suited(145)).toEqual(expect.arrayContaining(['truss', 'cable', 'susp', 'arch']))
  expect(suited(145)).not.toContain('beam')
  expect(suited(600)).toEqual(['susp'])
})

test('bridges from old games get their own design and name once', () => {
  const old = { cities: [city([bridge(1), bridge(2, 'bridge_susp'), bridge(3, 'rail_bridge')]), city([bridge(4), bridge(5)], 2)] }
  const now = giveDesigns(old)
  const all = allBridges(now)
  expect(all.map((d) => d.type)).toEqual(['beam', 'susp', 'truss', 'beam', 'beam'])
  for (let a = 0; a < all.length; a++) for (let b = 0; b < a; b++) expect(differences(all[a], all[b]).length).toBeGreaterThanOrEqual(3)
  expect(new Set(now.cities.flatMap((c) => c.placed.map((p) => p.bridge!.name))).size).toBe(5)
  expect(giveDesigns(now)).toBe(now)
  expect(now.cities[0].placed.some((p) => p.bridge!.name === bridgeName(now, 3))).toBe(false)
})
