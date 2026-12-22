import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { CITY, LAND, MONEY, TIME } from './balance'
import { COUNTRIES, regionAt, STATES } from './countries'
import { SERVICES } from './builds'
import {
  advance, areaKm2, orderService, placeBuilding, removeBuilding, refund, whyKeep, expandCity, expandCost, checkSite, cityCapacity, cityCost, cityIncome, cityLevel, dateText, foundCity, newGame, passTimeAway,
  siteFeatures, suggestSite, totalPopulation, type Game,
} from './game'
import { coastDistance, landHeight, NEIGHBOUR_TOWNS, RIVERS } from './land'
import { deleteSave, readSave, writeSave } from './save'

const site = { x: 8, z: 4, radius: 1.5, name: 'Aldern' }
const withCity = () => foundCity(newGame(), site) as Game

describe('land', () => {
  it('is a continent with sea all round and high mountains', () => {
    const e = LAND.halfSize
    for (let a = -e; a <= e; a += 4) {
      for (const [x, z] of [[a, -e], [a, e], [-e, a], [e, a]]) expect(coastDistance(x, z)).toBeLessThan(0)
    }
    let peak = 0
    for (let x = -e; x <= e; x += 1.5) for (let z = -e; z <= e; z += 1.5) peak = Math.max(peak, landHeight(x, z))
    expect(peak).toBeGreaterThan(6)
  })

  it('agrees with itself about where the coast is', () => {
    for (let x = -80; x <= 80; x += 3) {
      for (let z = -80; z <= 80; z += 3) {
        const coast = coastDistance(x, z)
        if (Math.abs(coast) > 0.3) expect(landHeight(x, z) > 0).toBe(coast > 0)
      }
    }
  })

  it('puts neighbour cities on dry land in their own country', () => {
    for (const t of NEIGHBOUR_TOWNS) {
      expect(regionAt(COUNTRIES, t.x, t.z), t.name).toBe(t.country)
      expect(landHeight(t.x, t.z), t.name).toBeGreaterThan(0.5)
    }
  })

  it('gives every country and every state land, and the player a coast', () => {
    const share = COUNTRIES.map(() => 0)
    const states = STATES.map(() => 0)
    let shore = 0
    for (let x = -88; x <= 88; x += 2) {
      for (let z = -88; z <= 88; z += 2) {
        const coast = coastDistance(x, z)
        if (coast < 0) continue
        const c = regionAt(COUNTRIES, x, z)
        share[c]++
        if (c === 0) {
          states[regionAt(STATES, x, z)]++
          if (coast < 2) shore++
        }
      }
    }
    const land = share.reduce((a, b) => a + b)
    for (const s of share) expect(s / land).toBeGreaterThan(0.1)
    for (const s of states) expect(s).toBeGreaterThan(40)
    expect(shore).toBeGreaterThan(8)
    expect(new Set(RIVERS[0].points.map((p) => regionAt(COUNTRIES, p.x, p.z))).size).toBeGreaterThan(1)
  })
})

describe('choosing a site', () => {
  const reason = (x: number, z: number, radius = 1) => {
    const check = checkSite({ cities: [] }, x, z, radius)
    return check.ok ? '' : check.reason
  }

  it('allows open land in the player country', () => {
    expect(checkSite({ cities: [] }, site.x, site.z, site.radius).ok).toBe(true)
  })

  it('refuses sea, neighbours, mountains, rivers and borders, and says why', () => {
    expect(reason(30, 20)).toContain('water')
    expect(reason(-48, 2)).toContain('Sabzwadi')
    expect(reason(-7, -17)).toContain('mountain')
    expect(reason(-7.5, 11)).toContain('river')
    let x = 8
    while (regionAt(COUNTRIES, x + 0.3, -4) === 0) x += 0.1
    expect(reason(x - 0.2, -4, 2)).toContain('border')
  })

  it('can suggest places until the country has several cities', () => {
    let game = { ...newGame(), money: 1e6 }
    for (let i = 0; i < 8; i++) {
      const s = suggestSite(game)!
      game = foundCity(game, { ...s, radius: CITY.startRadius, name: `City ${i}` })!
      expect(game).not.toBeNull()
    }
    expect(game.cities).toHaveLength(8)
  })

  it('refuses a site on top of another city', () => {
    const game = withCity()
    const check = checkSite(game, site.x + 2, site.z, 1)
    expect(check).toEqual({ ok: false, reason: 'Too close to Aldern.' })
  })

  it('leaves the player many places to choose from', () => {
    let good = 0
    let all = 0
    for (let x = -26; x <= 26; x += 1.5) {
      for (let z = -20; z <= 26; z += 1.5) {
        if (regionAt(COUNTRIES, x, z) !== 0 || coastDistance(x, z) < 0) continue
        all++
        if (checkSite({ cities: [] }, x, z, CITY.minRadius).ok) good++
      }
    }
    expect(good / all).toBeGreaterThan(0.55)
  })

  it('finds coast sites where a port will be possible', () => {
    let coastal = 0
    for (let x = 10; x <= 26; x += 0.7) {
      for (let z = 4; z <= 34; z += 0.7) {
        if (checkSite({ cities: [] }, x, z, 1.5).ok && siteFeatures(x, z, 1.5).coast) coastal++
      }
    }
    expect(coastal).toBeGreaterThan(5)
  })
})

describe('building a city', () => {
  it('starts with none', () => {
    expect(newGame().cities).toHaveLength(0)
  })

  it('takes the money and makes the first city the capital', () => {
    const one = withCity()
    expect(one.money).toBe(MONEY.start - cityCost(site.radius))
    expect(one.cities[0]).toMatchObject({ name: 'Aldern', capital: true, population: CITY.startPopulation })
    const two = foundCity({ ...one, money: 5000 }, { ...site, x: -14, z: 6, name: 'Brena' })!
    expect(two.cities.map((c) => c.capital)).toEqual([true, false])
    expect(two.cities[0].seed).not.toBe(two.cities[1].seed)
  })

  it('costs more for a bigger area, and the start money buys any first city', () => {
    expect(cityCost(2)).toBeGreaterThan(cityCost(1))
    expect(cityCost(CITY.maxRadius)).toBeLessThanOrEqual(MONEY.start)
  })

  it('refuses no name, a used name, too little money and a bad size', () => {
    expect(foundCity(newGame(), { ...site, name: '   ' })).toBeNull()
    expect(foundCity({ ...newGame(), money: 10 }, site)).toBeNull()
    expect(foundCity(newGame(), { ...site, radius: 50 })).toBeNull()
    expect(foundCity({ ...withCity(), money: 5000 }, { ...site, x: -14, z: 6, name: 'aldern' })).toBeNull()
  })
})

describe('time and money', () => {
  it('grows a village into a town in a sensible time, and never past its area', () => {
    const start = SERVICES.reduce((g, kind) => orderService(g, 1, kind)!, { ...withCity(), money: 5000 })
    const minutes = (days: number) => (days * TIME.secondsPerDay) / 60
    let game = start
    let days = 0
    while (cityLevel(game.cities[0].population) < 1) {
      game = advance(game, 1)
      days++
    }
    expect(minutes(days)).toBeGreaterThan(4)
    expect(minutes(days)).toBeLessThan(25)
    const large = { ...start, cities: start.cities.map((c) => ({ ...c, placed: c.placed.map((p) => ({ ...p, size: 8 })) })) }
    const old = advance(large, 20_000).cities[0]
    expect(old.population).toBeLessThanOrEqual(cityCapacity(old.radius) * CITY.tallest)
    expect(old.population).toBeGreaterThan(cityCapacity(old.radius))
  })

  it('sells more land to a full city', () => {
    const start = { ...withCity(), money: 5000 }
    const cost = expandCost(start.cities[0])!
    const next = expandCity(start, 1)!
    expect(next.cities[0].radius).toBeCloseTo(site.radius + CITY.expandStep)
    expect(next.money).toBe(5000 - cost)
    expect(next.cities[0].seed).toBe(start.cities[0].seed)
    expect(expandCity({ ...start, money: 1 }, 1)).toBeNull()
    expect(expandCost({ radius: CITY.maxRadius })).toBeNull()
  })

  it('builds, earns more, and gives part of the money back', () => {
    const start = { ...withCity(), money: 5000 }
    const rail = { kind: 'rail', x: 0, z: 0, turn: 0, line: 'v2' }
    const station = { kind: 'station', x: 50, z: 0, turn: 0 }
    expect(placeBuilding(start, 1, station, 100)).toBeNull()
    const one = placeBuilding(start, 1, rail, 300)!
    expect(one.money).toBe(4700)
    expect(placeBuilding(one, 1, rail, 300)).toBeNull()
    const two = placeBuilding(one, 1, station, 100)!
    expect(whyKeep(two.cities[0], two.cities[0].placed[0])).not.toBe('')
    expect(removeBuilding(two, 1, two.cities[0].placed[0])).toBeNull()
    const less = removeBuilding(two, 1, two.cities[0].placed[1])!
    expect(less.money).toBe(two.money + refund(two.cities[0].placed[1]))
    expect(less.cities[0].placed).toHaveLength(1)
    // Cheating with the price or without money does not work.
    expect(placeBuilding(one, 1, station, 1)).toBeNull()
    expect(placeBuilding({ ...one, money: 50 }, 1, station, 100)).toBeNull()

    const port = placeBuilding(start, 1, { kind: 'port', x: 0, z: 0, turn: 0 }, 900)!
    expect(cityIncome(port.cities[0])).toBeGreaterThan(cityIncome(start.cities[0]) + 20)
    // Government buildings stand in the capital only.
    const second = foundCity(start, { ...site, x: -14, z: 6, name: 'Brena' })!
    expect(placeBuilding(second, 2, { kind: 'parliament', x: 0, z: 0, turn: 0 }, 800)).toBeNull()
    expect(placeBuilding(second, 1, { kind: 'parliament', x: 0, z: 0, turn: 0 }, 800)).not.toBeNull()
  })

  it('gives the same result in small and large steps', () => {
    let small = withCity()
    for (let i = 0; i < 300; i++) small = advance(small, 0.1)
    const large = advance(withCity(), 30)
    expect(small.cities[0].population).toBe(large.cities[0].population)
    expect(small.money).toBeCloseTo(large.money)
    expect(small.day).toBeCloseTo(30)
  })

  it('can lose money when the area is too big for its people', () => {
    expect(cityIncome({ population: 1200, radius: 3 })).toBeLessThan(0)
    expect(cityIncome({ population: 1200, radius: 1 })).toBeGreaterThan(0)
  })

  it('stands still while paused', () => {
    const game = withCity()
    expect(advance(game, 0)).toBe(game)
  })

  it('keeps running while away, slower, and adds up', () => {
    const start = withCity()
    const { game, report } = passTimeAway(start, 8 * 3600)
    expect(report.days).toBeCloseTo(48)
    expect(report.people).toBeCloseTo(totalPopulation(game) - totalPopulation(start))
    expect(game.money - start.money).toBeCloseTo(report.earned - report.spent)
    expect(passTimeAway(start, -500).report.days).toBe(0)
  })

  it('writes dates and levels', () => {
    expect(dateText(0)).toBe('Year 1, day 1')
    expect(dateText(TIME.daysPerYear + 4.7)).toBe('Year 2, day 5')
    expect([1200, 10_000, 250_000, 2_000_000].map(cityLevel)).toEqual([0, 1, 2, 3])
    expect(areaKm2(1)).toBeCloseTo(12.57, 1)
  })
})

describe('saving', () => {
  it('brings back the same cities and seeds', async () => {
    const game = withCity()
    await writeSave(game, 123)
    expect(await readSave()).toEqual({ game, savedAt: 123 })
    await deleteSave()
    expect(await readSave()).toBeNull()
  })

  it('ignores a save from another version', async () => {
    await writeSave({ ...withCity(), version: 99 })
    expect(await readSave()).toBeNull()
  })
})
