import type { Relief } from '../game/cityLand'
import type { Kind } from '../game/builds'
import { STATION } from '../game/balance'
import { isAnyBridge } from '../game/bridges'
import { BUILDS, sizeOf } from '../game/builds'
import type { Placed } from '../game/game'
import { gatesOf, PLANE_Q, RUNWAYS } from './airportBody'
import { siteLevel } from './ground'

/** One model of something the player built. */
export interface Piece {
  model: string
  x: number
  y: number
  z: number
  turn: number
  stretch: [number, number, number]
}

/** Models that are frames or vehicles: no lit windows, and no simple block when far away. */
export const isFrame = (model: string) => /^(bridge|crane|plane|ship|containers|army_truck|tank|garbage_truck|tower_crane)/.test(model)

interface Part {
  model: string
  /** Metres to the right and to the front of the middle. */
  p: number
  q: number
  turn?: number
  y?: number
  scale?: number
  /** Stands here from this size on. */
  from?: number
}

const HALF = Math.PI / 2
const PARTS: Partial<Record<Kind, Part[]>> = {
  station: [{ model: 'station', p: 0, q: 2.2 }],
  airport: [
    { model: 'terminal', p: 0, q: 58 },
    { model: 'atc_tower', p: 78, q: 58 },
    { model: 'hangar', p: -150, q: 52, turn: Math.PI },
    { model: 'hangar', p: -196, q: 52, turn: Math.PI },
    { model: 'plane', p: -173, q: -1, turn: HALF },
  ],
  port: [
    { model: 'ship', p: -30, q: -62, y: -8.2 },
    { model: 'crane_sts', p: -62, q: -21 },
    { model: 'crane_sts', p: 4, q: -21 },
    { model: 'crane_portal', p: 78, q: -40, turn: HALF },
    ...[[-86, 26, 0], [-60, 26, Math.PI], [-32, 26, 0], [2, 26, Math.PI], [28, 26, 0]].map(([p, q, turn]) => ({ model: 'containers', p, q, turn })),
    { model: 'warehouse', p: 76, q: 18 },
    { model: 'warehouse', p: 118, q: 18 },
    { model: 'warehouse', p: -117, q: 18, scale: 0.86 },
  ],
  power: [
    { model: 'powerhouse', p: 0, q: -4 },
    { model: 'powerhouse', p: -43, q: -4, from: 3 },
    { model: 'powerhouse', p: 43, q: -4, from: 5 },
  ],
  water: [
    { model: 'waterworks', p: -12, q: 0 },
    { model: 'water_tower', p: 51, q: -18 },
    { model: 'water_tower', p: 51, q: 2, from: 3 },
    { model: 'water_tower', p: 51, q: 21, from: 5 },
  ],
  hospital: [
    { model: 'hospital', p: -25, q: -4 },
    { model: 'hospital', p: 25, q: -4, from: 4 },
  ],
  school: [{ model: 'school', p: 0, q: -2 }],
  police: [{ model: 'police', p: 0, q: -3 }],
  cleaning: [
    { model: 'warehouse', p: -14, q: 0, scale: 0.8 },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ model: 'garbage_truck', p: 12 + ((n - 1) % 2) * 11, q: 17 - ((n - 1) >> 1) * 12, turn: HALF, from: n })),
  ],
  factory: [
    { model: 'factory', p: 0, q: -22 },
    { model: 'factory', p: 0, q: 20, turn: Math.PI, from: 4 },
    { model: 'containers', p: -25, q: 24 },
  ],
  army: [
    ...[-60, -32, -4].flatMap((p) => [
      { model: 'barracks', p, q: -27 },
      { model: 'barracks', p, q: -11 },
    ]),
    { model: 'hangar', p: 48, q: -6, scale: 0.85 },
    ...[-64, -56, -48, -40].map((p) => ({ model: 'army_truck', p, q: 22 })),
    ...[-22, -10, 2].map((p) => ({ model: 'tank', p, q: 22, turn: -HALF })),
    // A bigger base has more of them.
    ...[14, 26].map((p) => ({ model: 'tank', p, q: 22, turn: -HALF, from: 2 })),
    ...[40, 48, 56, 64].map((p) => ({ model: 'army_truck', p, q: 22, from: 3 })),
    ...[-22, -10, 2, 14, 26].map((p) => ({ model: 'tank', p, q: 32, turn: -HALF, from: 4 })),
  ],
  parliament: [{ model: 'gov_parliament', p: 0, q: -3 }],
  office: [{ model: 'gov_office', p: 0, q: -2 }],
  bank: [{ model: 'gov_bank', p: 0, q: -1 }],
  finance: [{ model: 'gov_finance', p: 0, q: -3 }],
  revenue: [{ model: 'gov_revenue', p: 0, q: -3 }],
  court: [{ model: 'gov_court', p: 0, q: -3 }],
  defence: [{ model: 'gov_defence', p: 0, q: 0 }],
}

const GOTHIC: Part[] = [
  { model: 'gov_gothic', p: -8, q: 0, scale: 0.82 },
  { model: 'clock_tower', p: 36, q: 24 },
]
type Built = Pick<Placed, 'kind' | 'size' | 'look' | 'upgrade'>
/** Cranes stand where people build the next level. */
const cranesOf = ({ kind, upgrade }: Built): Part[] => {
  if (!upgrade) return []
  const crane = (p: number, q: number, turn: number) => ({ model: 'tower_crane', p, q, turn, y: 0 })
  if (kind === 'station') {
    const edge = 20 + STATION.levels[upgrade.size - 1].beyond
    return [crane(-32, edge - 4, 0.5), ...(upgrade.size > 2 ? [crane(30, edge - 4, 2.4)] : [])]
  }
  if (kind === 'airport') return ([[], [[-68, 46, 0.6], [96, 28, 2.2]], [[150, 48, 0.4], [226, 48, 2.6], [40, -96, 1.2]], [[290, 84, 0.5], [368, 26, 1.7], [440, 82, 2.6]]] as [number, number, number][][])[upgrade.size - 1].map((c) => crane(...c))
  return []
}
/** A plane at each gate. The second terminal has larger ones from far countries. */
const planesOf = ({ kind, size }: Built): Part[] => (kind === 'airport' ? gatesOf(size ?? 1).map((p) => ({ model: 'plane', p, q: PLANE_Q, scale: p > 270 ? 1.12 : 1 })) : [])
const partsOf = (placed: Built): Part[] => [...ownParts(placed), ...planesOf(placed), ...cranesOf(placed)]
const ownParts = (placed: Built) => (placed.kind === 'parliament' && placed.look === 'british' ? GOTHIC : (PARTS[placed.kind as Kind] ?? []).filter((p) => (p.from ?? 1) <= sizeOf(placed) && !(placed.kind === 'factory' && p.model === 'containers' && sizeOf(placed) >= 4)))

export const modelsOf = (placed: Built) => (isAnyBridge(placed.kind) ? [] : [...new Set(partsOf(placed).map((p) => p.model))])

/** Everything that stands on the ground of something the player built. */
export function piecesOf(placed: Placed, land: Relief): Piece[] {
  if (isAnyBridge(placed.kind)) return []
  const [c, s] = [Math.cos(placed.turn), Math.sin(placed.turn)]
  const level = siteLevel(placed, land)
  return partsOf(placed).map(({ model, p, q, turn = 0, y = 0, scale = 1 }) => ({
    model,
    x: placed.x + p * c + q * s,
    y: level + y,
    z: placed.z - p * s + q * c,
    turn: placed.turn + turn,
    stretch: [scale, scale, scale],
  }))
}

/** Small trees around government buildings, in metres from the middle. */
export function siteTrees(kind: Kind): [number, number][] {
  if (BUILDS[kind].group !== 'government' && kind !== 'hospital' && kind !== 'school') return []
  const [w, d] = BUILDS[kind].size!
  const list: [number, number][] = []
  for (let p = -w / 2 + 5; p <= w / 2 - 5; p += 9) if (Math.abs(p) > 13) list.push([p, d / 2 - 2.6])
  for (const side of [-1, 1]) for (let q = -d / 2 + 6; q < d / 2 - 10; q += 11) list.push([side * (w / 2 - 2.2), q])
  return list
}

/** The planes that land and start now. From level 3 both runways are open. Busy airports have shorter breaks. */
export const flightsAt = (airport: Placed, land: Relief, time: number) =>
  RUNWAYS.slice(0, sizeOf(airport) > 2 ? 2 : 1).map((q, n) => flightAt(airport, land, time + n * 47, q, [130, 112, 100, 92][sizeOf(airport) - 1]))

function flightAt(airport: Placed, land: Relief, time: number, RUNWAY: number, every: number) {
  const level = siteLevel(airport, land)
  const [c, s] = [Math.cos(airport.turn), Math.sin(airport.turn)]
  const t = time % every
  // One round: it comes in from the left, lands, turns around, and flies away to the left again.
  let [p, y, tilt, facing] = [0, 0, 0, 1]
  if (t < 26) {
    const k = t / 26
    p = -2700 + 2480 * k
    y = 190 * (1 - k) ** 1.15
    tilt = 0.05
  } else if (t < 39) {
    const k = (t - 26) / 13
    p = -220 + 465 * (1 - (1 - k) ** 2)
    tilt = 0.05 * Math.max(0, 1 - k * 4)
  } else if (t < 47) {
    p = 245
    facing = Math.cos(((t - 39) / 8) * Math.PI)
  } else if (t < 60) {
    const k = (t - 47) / 13
    p = 245 - 400 * k ** 2
    facing = -1
    tilt = 0.14 * Math.max(0, k * 5 - 4)
  } else if (t < 88) {
    const k = (t - 60) / 28
    p = -155 - 1720 * k - 1000 * k ** 2
    y = 330 * k ** 1.25
    tilt = 0.14 * (1 - k * 0.5)
    facing = -1
  } else return null
  const angle = airport.turn + (Math.abs(facing) === 1 ? facing * HALF : Math.acos(facing) + HALF)
  return { x: airport.x + p * c + RUNWAY * s, y: level + y, z: airport.z - p * s + RUNWAY * c, turn: angle, tilt }
}
