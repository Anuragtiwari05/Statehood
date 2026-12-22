import { TRAINS } from '../game/balance'
import { TRACK_OFF, type RailPath } from '../game/cityLines'
import type { Placed } from '../game/game'
import { clamp } from '../game/noise'

/** Metres of track for the engine and for one coach. */
const ENGINE = 19.7
const COACH = 21.5
/** Half the distance between the wheels at both ends of a carriage. */
const WHEELS = 7

/** A city at the other end of a line, and the direction to it. */
export interface Link {
  name: string
  x: number
  z: number
}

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
  /** Cities it comes from and goes to. With more than one, every train goes to the next. */
  from: string[]
  to: string[]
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
  /** 1 for the engine that pulls. */
  readonly leads = new Uint8Array(64)
  /** Where each train comes from or goes to, above its engine. */
  signs: { text: string; x: number; y: number; z: number }[] = []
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
    links: Link[] = [],
  ) {
    const { points } = rail
    for (let n = 1; n < points.length; n++) this.along.push(this.along[n - 1] + Math.hypot(points[n][0] - points[n - 1][0], points[n][1] - points[n - 1][1]))
    this.length = this.along.at(-1)!
    const busy = Math.log2(1 + passengers / TRAINS.fewPassengers)
    this.coaches = Math.max(1, Math.min(Math.round(clamp(TRAINS.coaches[0] + busy, TRAINS.coaches[0], TRAINS.coaches[1])), Math.floor((this.length - ENGINE * 2 - 30) / COACH)))
    const every = clamp(TRAINS.every[1] - busy * TRAINS.sooner, TRAINS.every[0], TRAINS.every[1])
    const near = this.nearest(station.x, station.z)
    this.crossings = [...crossings].map(([id, [x, z]]) => ({ id, s: this.nearest(x, z) }))

    const [low, high] = [points[0], points.at(-1)!].map(([x, z]) => Math.hypot(x, z) > radius + 40)
    // Each city lies nearer to one end of the tracks. Trains use that end.
    const toward = ([x, z]: [number, number], l: Link) => (x * l.x + z * l.z) / (Math.hypot(x, z) || 1)
    const [lows, highs]: string[][] = [[], []]
    for (const l of links) (low && (!high || toward(points[0], l) > toward(points.at(-1)!, l)) ? lows : highs).push(l.name)
    const trip = (way: 1 | -1, back: boolean): Trip => {
      const long = this.long(back)
      // The middle of the train stops at the middle of the station.
      const front = way > 0 ? clamp(near + long / 2, long + 4, this.length - 4) : clamp(near - long / 2, 4, this.length - long - 4)
      const before = way > 0 ? front : this.length - front
      const after = back ? before : (way > 0 ? this.length - front : front) + long
      const [from, on] = way > 0 ? [lows, highs] : [highs, lows]
      return { way, back, before, after, every, first: 0, from, to: back ? from : on }
    }
    if (low && high && links.length && !(lows.length && highs.length)) this.trips = [trip(lows.length ? 1 : -1, true)]
    else if (low && high) this.trips = [trip(1, false), trip(-1, false)]
    else if (low || high) this.trips = [trip(low ? 1 : -1, true)]
    this.trips.forEach((t, n) => {
      if (t.back) t.every = Math.max(every, secondsIn(t.before) + TRAINS.wait + secondsOut(t.after) + 6)
      // The first train reaches the platform a moment after the player comes in.
      t.first = TRAINS.firstStop - secondsIn(t.before) + (n * t.every) / 2
    })
  }

  /** A train that goes back has an engine at both ends. */
  private long(back: boolean) {
    return ENGINE * (back ? 2 : 1) + this.coaches * COACH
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
    const list: { trip: Trip; t: number; front: number; run: number }[] = []
    for (const trip of this.trips) {
      const all = secondsIn(trip.before) + TRAINS.wait + secondsOut(trip.after)
      const newest = Math.floor((time - trip.first) / trip.every)
      // Trains were running before the player came in.
      for (let k = newest; time - trip.first - k * trip.every < all; k--) {
        const t = time - trip.first - k * trip.every
        const front = this.front(trip, t)
        if (front !== null) list.push({ trip, t, front, run: k })
      }
    }
    return list
  }

  update(time: number) {
    const m = this.matrices
    this.count = 0
    this.closed.clear()
    this.signs = []
    for (const { trip, t, front, run } of this.running(time)) {
      const { way, back } = trip
      const long = this.long(back)
      // In the middle of its stop a train turns from arriving to leaving.
      const leaving = t > secondsIn(trip.before) + TRAINS.wait / 2
      const cities = leaving ? trip.to : trip.from
      const soon = this.front(trip, t + TRAINS.warning) ?? front
      const ends = [front, front - way * long, soon, soon - way * long]
      for (const c of this.crossings) if (c.s > Math.min(...ends) - 5 && c.s < Math.max(...ends) + 5) this.closed.add(c.id)

      const last = this.coaches + (back ? 1 : 0)
      for (let n = 0; n <= last && this.count < 64; n++) {
        const rear = n > this.coaches
        const s = front - way * (rear ? long - ENGINE / 2 : n ? ENGINE + (n - 0.5) * COACH : ENGINE / 2)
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
        // The engine at the rear looks the other way.
        const f = rear ? -1 : 1
        m.set([dz * f, 0, -dx * f, 0, -dx * up * k, k, -dz * up * k, 0, dx * k * f, up * k * f, dz * k * f, 0, x, y, z, 1], this.count * 16)
        const lead = back && leaving ? rear : n === 0
        if (lead && cities.length) this.signs.push({ text: `${leaving ? 'To' : 'From'} ${cities[((run % cities.length) + cities.length) % cities.length]}`, x, y: y + 9, z })
        this.leads[this.count] = lead ? 1 : 0
        this.kinds[this.count++] = n && !rear ? 1 : 0
      }
    }
  }
}
