import { TRAINS } from '../game/balance'
import { TRACK_OFF, type RailPath } from '../game/cityLines'
import type { Placed } from '../game/game'
import { clamp } from '../game/noise'

/** Metres of track for the engine and for one coach. */
const ENGINE = 19.7
const COACH = 21.5
/** Half the distance between the wheels at both ends of a carriage. */
const WHEELS = 7

/** One train: a trip to the station, a stop, and the way out. */
interface Trip {
  /** 1 when it runs along the points of the track, -1 against them. */
  way: 1 | -1
  /** It goes back where it came from, because the track ends in the city. */
  back: boolean
  /** Metres to the stop and away from it. */
  before: number
  after: number
  /** Seconds between two trains, and when the first one starts. */
  every: number
  first: number
}

const braking = (metres: number) => Math.min(metres, TRAINS.speed ** 2 / (2 * TRAINS.brake))
const starting = (metres: number) => Math.min(metres, TRAINS.speed ** 2 / (2 * TRAINS.start))
/** Seconds from the end of the track to the platform. */
export function secondsIn(before: number) {
  const slow = braking(before)
  const fast = Math.sqrt(2 * TRAINS.brake * slow)
  return (before - slow) / fast + fast / TRAINS.brake
}
function secondsOut(after: number) {
  const slow = starting(after)
  const fast = Math.sqrt(2 * TRAINS.start * slow)
  return fast / TRAINS.start + (after - slow) / fast
}

/** Metres from its first place, and from the platform after the stop. Null when the train is not there. */
export function travel(t: number, before: number, after: number): { come: number; gone: number } | null {
  if (t < 0) return null
  const slow = braking(before)
  const fast = Math.sqrt(2 * TRAINS.brake * slow)
  const free = (before - slow) / fast
  if (t < free) return { come: t * fast, gone: 0 }
  const b = t - free
  if (b < fast / TRAINS.brake) return { come: before - slow + fast * b - (TRAINS.brake * b * b) / 2, gone: 0 }
  const s = b - fast / TRAINS.brake - TRAINS.wait
  if (s < 0) return { come: before, gone: 0 }
  const up = starting(after)
  const top = Math.sqrt(2 * TRAINS.start * up)
  const gone = s < top / TRAINS.start ? (TRAINS.start * s * s) / 2 : up + (s - top / TRAINS.start) * top
  return gone < after ? { come: before, gone } : null
}

/** The trains of one city. They come from outside, stop at the station and leave again. */
export class Trains {
  private along: number[] = [0]
  private length: number
  private trips: Trip[] = []
  readonly coaches: number
  /** 16 numbers for each carriage: its place and direction. */
  readonly matrices = new Float32Array(16 * 64)
  /** 0 for an engine, 1 for a coach. */
  readonly kinds = new Uint8Array(64)
  count = 0
  /** Crossings that a train passes now or in a moment. */
  readonly closed = new Set<string>()
  private crossings: { id: string; s: number }[]

  constructor(
    private rail: RailPath,
    station: Placed,
    radius: number,
    passengers: number,
    crossings: Map<string, [number, number, number]>,
  ) {
    const { points } = rail
    for (let n = 1; n < points.length; n++) this.along.push(this.along[n - 1] + Math.hypot(points[n][0] - points[n - 1][0], points[n][1] - points[n - 1][1]))
    this.length = this.along.at(-1)!
    const busy = Math.log2(1 + passengers / TRAINS.fewPassengers)
    this.coaches = Math.max(1, Math.min(Math.round(clamp(TRAINS.coaches[0] + busy, TRAINS.coaches[0], TRAINS.coaches[1])), Math.floor((this.length - ENGINE - 30) / COACH)))
    const every = clamp(TRAINS.every[1] - busy * TRAINS.sooner, TRAINS.every[0], TRAINS.every[1])
    const near = this.nearest(station.x, station.z)
    this.crossings = [...crossings].map(([id, [x, z]]) => ({ id, s: this.nearest(x, z) }))

    const long = this.long
    const [low, high] = [points[0], points.at(-1)!].map(([x, z]) => Math.hypot(x, z) > radius + 40)
    const trip = (way: 1 | -1, back: boolean): Trip => {
      // The middle of the train stops at the middle of the station.
      const front = way > 0 ? clamp(near + long / 2, long + 4, this.length - 4) : clamp(near - long / 2, 4, this.length - long - 4)
      const before = way > 0 ? front : this.length - front
      const after = back ? before : (way > 0 ? this.length - front : front) + long
      return { way, back, before, after, every, first: 0 }
    }
    if (low && high) this.trips = [trip(1, false), trip(-1, false)]
    else if (low || high) this.trips = [trip(low ? 1 : -1, true)]
    this.trips.forEach((t, n) => {
      if (t.back) t.every = Math.max(every, secondsIn(t.before) + TRAINS.wait + secondsOut(t.after) + 6)
      // The first train reaches the platform a moment after the player comes in.
      t.first = TRAINS.firstStop - secondsIn(t.before) + (n * t.every) / 2
    })
  }

  private get long() {
    return ENGINE + this.coaches * COACH
  }

  private nearest(x: number, z: number) {
    let [best, at] = [Infinity, 0]
    this.rail.points.forEach(([a, b], n) => {
      const d = Math.hypot(a - x, b - z)
      if (d < best) [best, at] = [d, n]
    })
    return this.along[at]
  }

  private spot(s: number): [number, number, number] {
    const { points, heights } = this.rail
    const { along } = this
    let n = clamp(Math.floor((s / this.length) * (along.length - 1)), 0, along.length - 2)
    while (n > 0 && along[n] > s) n--
    while (n < along.length - 2 && along[n + 1] < s) n++
    const t = (s - along[n]) / (along[n + 1] - along[n] || 1)
    const mix = (a: number, b: number) => a + (b - a) * t
    return [mix(points[n][0], points[n + 1][0]), mix(heights[n], heights[n + 1]), mix(points[n][1], points[n + 1][1])]
  }

  /** Where the front of a train is on the track after t seconds of its trip. */
  private front(trip: Trip, t: number) {
    const m = travel(t, trip.before, trip.after)
    if (!m) return null
    const go = m.come + (trip.back ? -m.gone : m.gone)
    return trip.way > 0 ? go : this.length - go
  }

  /** Both ends of every train on the track at this moment, and which way each one runs. */
  running(time: number) {
    const list: { trip: Trip; t: number; front: number }[] = []
    for (const trip of this.trips) {
      const all = secondsIn(trip.before) + TRAINS.wait + secondsOut(trip.after)
      const newest = Math.floor((time - trip.first) / trip.every)
      // Trains were running before the player came in.
      for (let k = newest; time - trip.first - k * trip.every < all; k--) {
        const t = time - trip.first - k * trip.every
        const front = this.front(trip, t)
        if (front !== null) list.push({ trip, t, front })
      }
    }
    return list
  }

  update(time: number) {
    const m = this.matrices
    this.count = 0
    this.closed.clear()
    for (const { trip, t, front } of this.running(time)) {
      const { way } = trip
      const soon = this.front(trip, t + TRAINS.warning) ?? front
      const ends = [front, front - way * this.long, soon, soon - way * this.long]
      for (const c of this.crossings) if (c.s > Math.min(...ends) - 5 && c.s < Math.max(...ends) + 5) this.closed.add(c.id)

      for (let n = 0; n <= this.coaches && this.count < 64; n++) {
        const s = front - way * (n ? ENGINE + (n - 0.5) * COACH : ENGINE / 2)
        const edge = Math.min(s, this.length - s) - WHEELS
        if (edge < 0) continue
        const [ax, ay, az] = this.spot(s + way * WHEELS)
        const [bx, by, bz] = this.spot(s - way * WHEELS)
        const l = Math.hypot(ax - bx, az - bz) || 1
        const [dx, dz, up] = [(ax - bx) / l, (az - bz) / l, (ay - by) / l]
        const k = 1 / Math.hypot(1, up)
        // On the left, like the cars. At the far end of the track it comes up out of a cutting.
        const deep = (1 - clamp(edge / 60)) ** 2 * 7
        const [x, y, z] = [(ax + bx) / 2 + dz * TRACK_OFF, (ay + by) / 2 + 0.36 - deep, (az + bz) / 2 - dx * TRACK_OFF]
        m.set([dz, 0, -dx, 0, -dx * up * k, k, -dz * up * k, 0, dx * k, up * k, dz * k, 0, x, y, z, 1], this.count * 16)
        this.kinds[this.count++] = n ? 1 : 0
      }
    }
  }
}
