import { describe, expect, it } from 'vitest'
import { LAND, TRAIN } from './balance'
import { clockText, nightAmount, stepTimeOfDay, sunHeight } from './clock'
import { COUNTRIES, countryAt } from './countries'
import { makePath, pointAt } from './path'
import {
  CITY, PORT, RAIL, RAIL_HEIGHT, RIVERS, SHIP_LANE, STATION, TOWNS, TRAIN_LOOP, VISIBLE_LINE, groundHeight, isBridge,
} from './terrain'
import { stepTrain, type TrainState } from './train'

describe('land', () => {
  it('is the same every time', () => {
    expect(groundHeight(-12.3, -15.1)).toBe(groundHeight(-12.3, -15.1))
  })

  it('is a continent with sea all round and high mountains', () => {
    const e = LAND.halfSize
    for (let a = -e; a <= e; a += 4) {
      for (const [x, z] of [[a, -e], [a, e], [-e, a], [e, a]]) expect(groundHeight(x, z)).toBeLessThan(-0.7)
    }
    let peak = 0
    for (let x = -e; x <= e; x += 1.5) for (let z = -e; z <= e; z += 1.5) peak = Math.max(peak, groundHeight(x, z))
    expect(peak).toBeGreaterThan(6)
  })

  it('gives the capital flat dry ground', () => {
    for (let a = 0; a < 6.3; a += 0.3) {
      for (const r of [0, 2, 4, 5]) {
        expect(groundHeight(CITY.x + Math.cos(a) * r, CITY.z + Math.sin(a) * r)).toBeCloseTo(0.7, 1)
      }
    }
  })

  it('puts the port between land and open water', () => {
    expect(groundHeight(PORT.x - 2.5, PORT.z)).toBeGreaterThan(0.3)
    expect(groundHeight(PORT.x + 5, PORT.z)).toBeLessThan(-0.5)
  })
})

describe('ships', () => {
  it('always sail over water', () => {
    for (const p of SHIP_LANE.points) {
      expect(groundHeight(p.x, p.z)).toBeLessThan(-0.5)
      // The lighthouse pier ends at x 22.8.
      if (Math.abs(p.z - 14.4) < 1.5) expect(p.x).toBeGreaterThan(24)
    }
  })
})

describe('countries', () => {
  it('puts every town on dry land in its own country', () => {
    for (const t of TOWNS) {
      expect(countryAt(t.x, t.z).index, t.name).toBe(t.country)
      expect(groundHeight(t.x, t.z), t.name).toBeGreaterThan(0.5)
    }
  })

  it('gives every country a good share of the land', () => {
    const share = COUNTRIES.map(() => 0)
    let land = 0
    for (let x = -88; x <= 88; x += 2) {
      for (let z = -88; z <= 88; z += 2) {
        if (groundHeight(x, z) < 0) continue
        land++
        share[countryAt(x, z).index]++
      }
    }
    for (const s of share) expect(s / land).toBeGreaterThan(0.1)
  })

  it('makes the capital, port and first river contested ground', () => {
    expect(countryAt(CITY.x, CITY.z).index).toBe(0)
    expect(countryAt(PORT.x, PORT.z)).toMatchObject({ index: 0 })
    expect(countryAt(PORT.x, PORT.z).border).toBeLessThan(10)
    expect(new Set(RIVERS[0].points.map((p) => countryAt(p.x, p.z).index)).size).toBeGreaterThan(1)
  })
})

describe('railway', () => {
  it('joins two towns to the capital', () => {
    for (const [s, town] of [[0, TOWNS[0]], [RAIL.length, TOWNS[1]]] as const) {
      const end = pointAt(RAIL, s)
      expect(Math.hypot(end.x - town.x, end.z - town.z)).toBeLessThan(3)
    }
    expect(VISIBLE_LINE.start).toBeLessThan(STATION.s)
    expect(VISIBLE_LINE.end).toBeGreaterThan(STATION.s)
  })

  it('stays above water, is never steep and matches the ground', () => {
    for (let i = 0; i < RAIL_HEIGHT.length - 1; i++) {
      expect(RAIL_HEIGHT[i]).toBeGreaterThan(0.6)
      expect(Math.abs(RAIL_HEIGHT[i + 1] - RAIL_HEIGHT[i]) / RAIL.step).toBeLessThan(0.2)
      const p = RAIL.points[i]
      const ground = groundHeight(p.x, p.z)
      expect(ground).toBeLessThan(RAIL_HEIGHT[i])
      if (!isBridge(i)) expect(ground).toBeGreaterThan(RAIL_HEIGHT[i] - 0.6)
    }
  })

  it('crosses the river once', () => {
    let crossings = 0
    for (let i = 0; i < RAIL.points.length - 1; i++) if (isBridge(i) && !isBridge(i + 1)) crossings++
    expect(crossings).toBe(1)
  })
})

describe('train', () => {
  const stops = [STATION.s - VISIBLE_LINE.start]

  it('stops at the capital and never goes too fast', () => {
    let train: TrainState = { s: 0.5, speed: 0, waiting: 0 }
    let arrivals = 0
    for (let t = 0; t < 120; t += 0.1) {
      const before = train.waiting
      train = stepTrain(train, 0.1, stops, TRAIN_LOOP)
      expect(train.speed).toBeLessThanOrEqual(TRAIN.maxSpeed)
      if (train.waiting > 0 && before === 0) {
        arrivals++
        expect(train.s).toBe(stops[0])
      }
    }
    expect(arrivals).toBeGreaterThan(2)
  })

  it('waits at the platform, then leaves', () => {
    const parked = { s: stops[0], speed: 0, waiting: TRAIN.stationStopSeconds }
    expect(stepTrain(parked, 1, stops, TRAIN_LOOP).s).toBe(stops[0])
    expect(stepTrain(parked, 7, stops, TRAIN_LOOP).s).not.toBe(stops[0])
  })

  it('does not move when no time passes', () => {
    const train = { s: 3, speed: 1, waiting: 0 }
    expect(stepTrain(train, 0, stops, TRAIN_LOOP)).toEqual(train)
  })
})

describe('day and night', () => {
  it('has a high sun at noon and full night at midnight', () => {
    expect(sunHeight(0.5)).toBeCloseTo(1)
    expect(nightAmount(0.5)).toBe(0)
    expect(nightAmount(0)).toBe(1)
  })

  it('wraps at midnight and stops when paused', () => {
    expect(stepTimeOfDay(0.999, 12, 1)).toBeCloseTo(0.099)
    expect(stepTimeOfDay(0.4, 12, 0)).toBe(0.4)
    expect(clockText(0.75)).toBe('18:00')
  })
})

describe('paths', () => {
  it('starts and ends open paths on their end points', () => {
    const p = makePath([[0, 0], [4, 0], [8, 3]], false)
    expect(p.points[0]).toEqual({ x: 0, z: 0 })
    expect(p.points[p.points.length - 1].x).toBeCloseTo(8)
  })
})
