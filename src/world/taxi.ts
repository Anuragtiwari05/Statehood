import * as THREE from 'three'
import { PLANE_Q, RUNWAYS } from './airportBody'

/** Where a plane is, and where its nose points. */
export interface PlaneAt {
  x: number
  y: number
  z: number
  turn: number
  tilt: number
}

/** The yellow line in front of the gates. A wing that passes just misses the parked tails. */
export const LINE = -32
const END = 262
const STEP = 0.25

/** One leg of a trip. From one speed to another, along a soft line. back: the plane is pushed, tail first. */
interface Leg {
  points: [x: number, z: number][]
  from: number
  to: number
  back?: boolean
  /** Height and tilt for each part of the leg, 0 to 1. */
  high?: (k: number) => number
  tilt?: (k: number) => number
  wait?: number
}

function track(legs: Leg[]): PlaneAt[] {
  const out: PlaneAt[] = []
  let turn: number | null = null
  for (const leg of legs) {
    const curve = new THREE.CatmullRomCurve3(leg.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
    curve.arcLengthDivisions = 400
    const long = curve.getLength()
    const seconds = (2 * long) / (leg.from + leg.to)
    const push = (leg.to - leg.from) / seconds
    for (let t = 0; t < seconds; t += STEP) {
      const k = Math.min(1, (leg.from * t + (push * t * t) / 2) / long)
      const [p, way] = [curve.getPointAt(k), curve.getTangentAt(k)]
      const to = Math.atan2(leg.back ? -way.x : way.x, leg.back ? -way.z : way.z)
      // A heavy plane turns slowly.
      if (turn === null) turn = to
      else turn += Math.atan2(Math.sin(to - turn), Math.cos(to - turn)) * 0.35
      out.push({ x: p.x, z: p.z, y: leg.high?.(k) ?? 0, turn, tilt: leg.tilt?.(k) ?? 0 })
    }
    for (let t = 0; t < (leg.wait ?? 0); t += STEP) out.push({ ...out.at(-1)! })
  }
  return out
}

/** From the sky to the gate, and from the gate into the sky. A second runway keeps landings away from starts. */
export function flightPath(gate: number, runways: number) {
  const down = RUNWAYS[runways > 1 ? 1 : 0]
  const up = RUNWAYS[0]
  const right = gate > END - 30
  const turnIn = right ? -20 : 20
  const come = track([
    { points: [[-900, down], [-190, down]], from: 78, to: 66, high: (k) => 62 * (1 - k) ** 1.1, tilt: () => 0.05 },
    { points: [[-190, down], [170, down]], from: 66, to: 15, tilt: (k) => 0.05 * Math.max(0, 1 - k * 5) },
    { points: [[170, down], [END - 24, down], [END - 4, down + 9], [END, (down + LINE) / 2], [END - (right ? -5 : 5), LINE - 5], [END + (right ? 26 : -26), LINE]], from: 15, to: 13 },
    { points: [[END + (right ? 26 : -26), LINE], [gate + turnIn + (right ? -6 : 6), LINE], [gate + turnIn * 0.24, LINE + 6], [gate, LINE + 18], [gate, PLANE_Q]], from: 13, to: 2.5 },
  ])
  const start = -END
  const go = track([
    { points: [[gate, PLANE_Q], [gate, LINE + 16], [gate + 5, LINE + 4], [gate + 22, LINE]], from: 2, to: 4, back: true, wait: 4 },
    { points: [[gate + 22, LINE], [start + 26, LINE]], from: 6, to: 15 },
    { points: [[start + 26, LINE], [start + 5, LINE - 4], [start, (LINE + up) / 2], [start + 7, up + 3], [start + 28, up]], from: 11, to: 7, wait: 3 },
    { points: [[start + 28, up], [60, up]], from: 3, to: 76, tilt: (k) => 0.13 * Math.max(0, k * 5 - 4) },
    { points: [[60, up], [1000, up]], from: 76, to: 100, high: (k) => 190 * k ** 1.25, tilt: (k) => 0.15 - 0.03 * k },
  ])
  return { come, go }
}

/** The place on a track after some seconds, or null when the trip has not begun or is over. */
export function along(list: PlaneAt[], seconds: number): PlaneAt | null {
  const i = seconds / STEP
  if (i < 0 || i >= list.length - 1) return null
  const [a, b] = [list[Math.floor(i)], list[Math.floor(i) + 1]]
  const f = i % 1
  const mix = (p: number, q: number) => p + (q - p) * f
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), turn: a.turn + Math.atan2(Math.sin(b.turn - a.turn), Math.cos(b.turn - a.turn)) * f, tilt: mix(a.tilt, b.tilt) }
}
export const lasts = (list: PlaneAt[]) => (list.length - 1) * STEP
