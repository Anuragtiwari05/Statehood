import type { Relief } from '../game/cityLand'
import { grownTo, sizeOf } from '../game/builds'
import { designOf, isAnyBridge, typeOf } from '../game/bridges'
import { RAIL_BRIDGE, STATION_OFF, TRACK_OFF, type RailPath } from '../game/cityLines'
import { throat, type Plan } from '../game/cityPlan'
import type { Placed } from '../game/game'
import { clamp, smoothstep } from '../game/noise'
import { airportBody } from './airportBody'
import { bridgeBody } from './bridgeBody'
import { flatTurn, type Bend, type Builder } from './built'
import { BRIDGE_HEIGHT, siteLevel } from './ground'
import { extraTracks, stationBody } from './stationBody'

/** A thing made in code, and how it lies on the ground. */
export interface Body {
  /** Stays the same as long as nothing changes. */
  id: string
  build: Builder
  bend: Bend
  x: number
  y: number
  z: number
  /** Height, for taps. */
  high: number
}

/** The tracks beside a station: its place on the line, and the points of the line around it. */
export function stationLine(station: Placed, rail: RailPath) {
  let near = 0
  rail.points.forEach(([x, z], n) => {
    if (Math.hypot(x - station.x, z - station.z) < Math.hypot(rail.points[near][0] - station.x, rail.points[near][1] - station.z)) near = n
  })
  const { points } = rail
  const right = [Math.cos(station.turn), -Math.sin(station.turn)]
  const out = [Math.sin(station.turn), Math.cos(station.turn)]
  const [a, b] = [points[Math.max(0, near - 1)], points[Math.min(points.length - 1, near + 1)]]
  /** 1 when the points of the line run to the right of the station. */
  const way = (b[0] - a[0]) * right[0] + (b[1] - a[1]) * right[1] >= 0 ? 1 : -1
  const step = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 || 10
  // The station stands beside a point between two others.
  const off = ((station.x - points[near][0]) * right[0] + (station.z - points[near][1]) * right[1]) / step
  /** The middle of the line at x metres to the right, and its direction to the right. */
  const at = (x: number): [number, number, number] => {
    const s = clamp(near + (way * (x + off * step)) / step, 0, points.length - 1)
    const n = Math.min(points.length - 2, Math.floor(s))
    const t = s - n
    const [p, q] = [points[n], points[n + 1]]
    const lean = (k: number) => {
      const [c, d] = [points[Math.max(0, k - 1)], points[Math.min(points.length - 1, k + 1)]]
      return [(d[0] - c[0]) * way, (d[1] - c[1]) * way]
    }
    const [u, v] = [lean(n), lean(n + 1)]
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, -Math.atan2(u[1] + (v[1] - u[1]) * t, u[0] + (v[0] - u[0]) * t)]
  }
  /** Room for the tracks to come together on this side, before the line ends or a bridge begins. */
  const free = (side: number, metres: number) => {
    const to = near + side * way * ((52 + metres + 20) / step)
    if (to < 0 || to > points.length - 1) return false
    return !rail.gaps.some((g) => {
      const k = points.findIndex(([x, z]) => Math.hypot(x - g.middle[0], z - g.middle[1]) < g.length / 2 + 80)
      return g.built && k >= 0 && (k - near) * side * way > 0 && Math.abs(k - near) * step < 52 + metres
    })
  }
  return { near, way, at, out, free, step }
}

/** The extra tracks of a station: for each place on the line, how far to the side they lie. */
export function sideTracks(station: Placed, rail: RailPath): ((n: number) => number | null)[] {
  const level = grownTo(station)
  if (level < 2) return []
  const line = stationLine(station, rail)
  const long = throat(sizeOf(station) > 1 ? sizeOf(station) : level)
  const [a, b] = [rail.points[Math.max(0, line.near - 1)], rail.points[Math.min(rail.points.length - 1, line.near + 1)]]
  // Sides of the line are measured to its right, seen from its first point.
  const side = -(b[1] - a[1]) * line.out[0] + (b[0] - a[0]) * line.out[1] >= 0 ? 1 : -1
  const open = [-1, 1].map((s) => line.free(s, long))
  return extraTracks(sizeOf(station)).map((off) => (n) => {
    const x = (n - line.near) * line.way * line.step
    const s = x < 0 ? 0 : 1
    const over = Math.abs(x) - 52
    if (over > (open[s] ? long : 0)) return null
    // They come together with the second track. Where there is no room, they end at a buffer.
    return side * (over <= 0 ? off : off + (4 - off) * smoothstep(0, long, over))
  })
}

/** Metres of a bridge that lie on each bank. */
const ASHORE = 7

/** A bridge over the river, for a road or for the railway. */
function bridgeOf(placed: Placed, plan: Plan): Body | null {
  const design = designOf({ type: typeOf(placed), seed: placed.bridge?.seed ?? 1 })
  const id = `${placed.kind} ${placed.x} ${placed.z} ${design.type} ${design.seed}`
  const tall = { beam: 8, arch: 34, truss: 16, cable: 48, susp: 34 }[design.type]
  if (placed.kind === 'rail_bridge') {
    const way = plan.rail?.gaps.find((g) => g.id === placed.line)?.way
    if (!way) return null
    const along = [0]
    for (let n = 1; n < way.length; n++) along.push(along[n - 1] + Math.hypot(way[n][0] - way[n - 1][0], way[n][1] - way[n - 1][1]))
    const long = along.at(-1)!
    const bend: Bend = (x, y, z) => {
      const s = x + long / 2
      let n = 1
      while (n < way.length - 1 && along[n] < s) n++
      const [a, b] = [way[n - 1], way[n]]
      const t = (s - along[n - 1]) / (along[n] - along[n - 1])
      const turn = -Math.atan2(b[1] - a[1], b[0] - a[0])
      return { x: a[0] + (b[0] - a[0]) * t + z * Math.sin(turn), y, z: a[1] + (b[1] - a[1]) * t + z * Math.cos(turn), turn }
    }
    const mid = bend(0, 0, 0)
    return { id, build: bridgeBody(design, { long, half: TRACK_OFF + 3, deck: RAIL_BRIDGE - 0.35, rail: true }), bend, x: mid.x, y: 0, z: mid.z, high: tall }
  }
  const crossing = plan.crossings.find((c) => c.id === placed.line)
  if (!crossing) return null
  const { a, b, banks, roads } = crossing
  const whole = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [t0, t1] = [Math.max(0, banks[0] - ASHORE / whole), Math.min(1, banks[1] + ASHORE / whole)]
  const t = (t0 + t1) / 2
  const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  return { id, build: bridgeBody(design, { long: whole * (t1 - t0), half: roads[0].half, deck: BRIDGE_HEIGHT, rail: false }), bend: flatTurn(x, 0, z, -Math.atan2(b[1] - a[1], b[0] - a[0])), x, y: 0, z, high: tall }
}

export function bodiesOf(placed: Placed, land: Relief, plan: Plan): Body[] {
  if (isAnyBridge(placed.kind)) return [bridgeOf(placed, plan)].flatMap((b) => b ?? [])
  if (placed.kind === 'station' && plan.rail) {
    const { at } = stationLine(placed, plan.rail)
    const y = siteLevel(placed, land)
    const [size, next] = [sizeOf(placed), placed.upgrade?.size]
    const d = 20 + STATION_OFF
    return [{
      id: `station ${placed.x} ${placed.z} ${size} ${next}`,
      build: stationBody(size, next),
      bend: (x, up, z) => {
        const [px, pz, turn] = at(x)
        return { x: px + z * Math.sin(turn), y: y + up, z: pz + z * Math.cos(turn), turn }
      },
      x: placed.x + d * Math.sin(placed.turn),
      y,
      z: placed.z + d * Math.cos(placed.turn),
      high: [6, 11, 18, 28][size - 1],
    }]
  }
  if (placed.kind === 'airport') {
    const y = siteLevel(placed, land)
    const [size, next] = [sizeOf(placed), placed.upgrade?.size]
    return [{ id: `airport ${placed.x} ${placed.z} ${size} ${next}`, build: airportBody(size, next), bend: flatTurn(placed.x, y, placed.z, placed.turn), x: placed.x, y, z: placed.z, high: 22 }]
  }
  return []
}
