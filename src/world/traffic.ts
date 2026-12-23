import type { Relief } from '../game/cityLand'
import { hash } from '../game/noise'
import type { Growth, Plan } from '../game/cityPlan'
import { roadHeights } from './ground'

interface Lane {
  id: string
  from: string
  to: string
  main: boolean
  /** 0 for one direction of the map, 1 for the other. Traffic lights need it. */
  axis: number
  points: Float32Array
  length: number
  /** Where a car must stop, and where it comes in. */
  stop: number
  start: number
  /** Runs between houses. Most cars stay there. */
  lively: boolean
}

interface Car {
  kind: number
  lane: Lane
  /** Metres along the lane. Below lane.start the car is still turning into it. */
  s: number
  speed: number
  best: number
  turn: { x0: number; z0: number; cx: number; cz: number; x1: number; z1: number; length: number } | null
}

const GAP = 7.5
/** Cars wait this far from the middle of a railway line. */
const RAIL_STOP = 14.5

/** Cars that drive on the left, keep their distance and wait at red lights. */
export class Traffic {
  private lanes: Lane[] = []
  private from = new Map<string, Lane[]>()
  private busy = new Set<string>()
  private cars: Car[] = []
  private time = 0
  private luck = 1
  /** 16 numbers for each car: its place and direction. */
  readonly matrices = new Float32Array(16 * 256)
  readonly kinds = new Uint8Array(256)
  count = 0
  /** Crossings where a train comes. */
  closed: Set<string> = new Set()

  constructor(
    private land: Relief,
    private plan: Plan,
    private kindCount: number,
  ) {}

  private random() {
    return hash(this.luck++, 17, 5)
  }

  setRoads({ roads: visible, ground }: Growth) {
    const built = new Set([...ground.keys()].map((q) => q.block.id))
    const known = new Map(this.lanes.map((l) => [l.id, l]))
    this.lanes = []
    const axes = new Map<string, Set<string>>()
    for (const road of this.plan.roads) {
      if (!visible.has(road.id)) continue
      const axis = road.id[0] === 'u' ? 0 : 1
      for (const n of [road.a, road.b]) axes.set(n, (axes.get(n) ?? new Set()).add(road.id[0]))
      const heights = roadHeights(this.land, road)
      for (const back of [false, true]) {
        for (const at of road.half > 6 ? [0.25, 0.75] : [0.5]) {
          const id = `${road.id}${back ? '-' : '+'}${at}`
          let lane = known.get(id)
          if (!lane) {
            const line = back ? [...road.points].reverse() : road.points
            const high = back ? [...heights].reverse() : heights
            const points = new Float32Array(line.length * 4)
            let length = 0
            line.forEach(([x, z], i) => {
              const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]]
              const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
              // The left side of the driving direction.
              const [sx, sz] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
              const [px, pz] = [x + sx * at * road.half, z + sz * at * road.half]
              if (i) length += Math.hypot(px - points[i * 4 - 4], pz - points[i * 4 - 2])
              points.set([px, high[i], pz, length], i * 4)
            })
            const ends = back ? [road.ends[1], road.ends[0]] : road.ends
            lane = { id, from: back ? road.b : road.a, to: back ? road.a : road.b, main: road.main, axis, points, length, start: ends[0] + 1, stop: length - ends[1] - 6.5, lively: false }
          }
          lane.lively = road.beside.some((b) => built.has(b))
          this.lanes.push(lane)
        }
      }
    }
    this.from.clear()
    for (const l of this.lanes) this.from.set(l.from, [...(this.from.get(l.from) ?? []), l])
    this.busy = new Set([...axes].filter(([, a]) => a.size > 1).map(([n]) => n))
  }

  private onRail(node: string) {
    const { rail } = this.plan
    return !!rail && Number(node.split(',')[rail.along ? 1 : 0]) === rail.n
  }

  /** Change the number of cars. New ones start somewhere on a road. */
  setCount(count: number) {
    const room = Math.min(count, 256, Math.floor(this.lanes.reduce((s, l) => s + (l.lively ? l.length : 0), 0) / 26))
    this.cars.length = Math.min(this.cars.length, room)
    for (let tries = 0; this.cars.length < room && tries < room * 6; tries++) {
      let lane = this.lanes[Math.floor(this.random() * this.lanes.length)]
      for (let again = 0; again < 12 && (!lane.lively || (!lane.main && this.random() < 0.5)); again++) lane = this.lanes[Math.floor(this.random() * this.lanes.length)]
      const s = lane.start + this.random() * Math.max(1, lane.stop - lane.start)
      if (this.cars.some((c) => c.lane === lane && Math.abs(c.s - s) < GAP + 2)) continue
      // Nobody starts on the tracks.
      if ((this.onRail(lane.to) && s > lane.length - RAIL_STOP - 4) || (this.onRail(lane.from) && s < RAIL_STOP)) continue
      this.cars.push({ kind: Math.floor(this.random() * this.kindCount), lane, s, speed: 6, best: (lane.main ? 12 : 8) * (0.85 + this.random() * 0.35), turn: null })
    }
    this.count = this.cars.length
  }

  private at(lane: Lane, s: number) {
    const p = lane.points
    let i = 4
    while (i < p.length - 4 && p[i + 3] < s) i += 4
    const t = (s - p[i - 1]) / Math.max(0.01, p[i + 3] - p[i - 1])
    const [dx, dz] = [p[i] - p[i - 4], p[i + 2] - p[i - 2]]
    const l = Math.hypot(dx, dz) || 1
    return { x: p[i - 4] + dx * t, y: p[i - 3] + (p[i + 1] - p[i - 3]) * t, z: p[i - 2] + dz * t, dx: dx / l, dz: dz / l, up: (p[i + 1] - p[i - 3]) / l }
  }

  private green(node: string, axis: number) {
    const shift = hash(node.length * 7 + node.charCodeAt(0), node.charCodeAt(node.length - 1), 3)
    const phase = (this.time / 15 + shift) % 1
    return axis ? phase < 0.4 : phase > 0.5 && phase < 0.9
  }

  update(seconds: number) {
    this.time += seconds
    const queues = new Map<Lane, Car[]>()
    for (const c of this.cars) {
      const q = queues.get(c.lane)
      if (q) q.push(c)
      else queues.set(c.lane, [c])
    }
    for (const q of queues.values()) q.sort((a, b) => b.s - a.s)

    for (const [lane, queue] of queues) {
      queue.forEach((car, n) => {
        let free = n ? queue[n - 1].s - car.s - GAP : 60
        if (car.s < lane.stop && this.busy.has(lane.to) && !this.green(lane.to, lane.axis)) free = Math.min(free, lane.stop - car.s)
        if (this.closed.has(lane.to) && car.s < lane.length - RAIL_STOP + 1) free = Math.min(free, lane.length - RAIL_STOP - car.s)
        const best = car.turn ? Math.min(car.best, 6.5) : car.best
        const target = Math.max(0, Math.min(best, free * 0.9))
        car.speed += Math.max(-9 * seconds, Math.min(3.2 * seconds, target - car.speed))
        if (free < 0.3) car.speed = 0
        car.s += car.speed * seconds
        if (car.turn && car.s >= lane.start) car.turn = null
        const end = this.busy.has(lane.to) ? lane.stop + 4 : lane.length - 0.5
        if (car.s >= end) this.leave(car, end)
      })
    }
    this.write()
  }

  private leave(car: Car, end: number) {
    const old = car.lane
    const side = (l: Lane) => l.id.slice(l.id.search(/[+-](?=0)/) + 1)
    const all = this.from.get(old.to)?.filter((l) => l.to !== old.from || l.axis !== old.axis) ?? []
    // Keep to the same lane where that is possible.
    const fine = all.filter((l) => side(l) === side(old))
    let choice = fine.length ? fine : all
    if (this.random() < 0.9 && choice.some((l) => l.lively)) choice = choice.filter((l) => l.lively)
    let next: Lane | undefined = choice[Math.floor(this.random() * choice.length)]
    if (!next) {
      const back = this.from.get(old.to)?.find((l) => l.to === old.from && side(l) === side(old))
      const edges = this.lanes.filter((l) => l.main && !this.lanes.some((o) => o.to === l.from && o.axis === l.axis && o.from !== l.to))
      if (Math.hypot(old.points[0], old.points[2]) < this.plan.radius || !edges.length) next = back
      else {
        // It leaves for another town, and another car arrives.
        next = edges[Math.floor(this.random() * edges.length)]
        car.lane = next
        car.s = 1
        car.turn = null
        return
      }
      if (!next) {
        car.speed = 0
        car.s = end
        return
      }
    }
    const a = this.at(old, end)
    const start = this.busy.has(old.to) || next.to === old.from ? next.start : 0.5
    const b = this.at(next, start)
    const cross = a.dx * b.dz - a.dz * b.dx
    let [cx, cz] = [(a.x + b.x) / 2, (a.z + b.z) / 2]
    if (Math.abs(cross) > 0.25) {
      const t = ((b.x - a.x) * b.dz - (b.z - a.z) * b.dx) / cross
      if (t > 0 && t < 60) [cx, cz] = [a.x + a.dx * t, a.z + a.dz * t]
    } else if (a.dx * b.dx + a.dz * b.dz < 0) [cx, cz] = [cx + a.dx * 7, cz + a.dz * 7]
    const length = Math.max(1, (Math.hypot(b.x - a.x, b.z - a.z) + Math.hypot(cx - a.x, cz - a.z) + Math.hypot(b.x - cx, b.z - cz)) / 2)
    car.turn = { x0: a.x, z0: a.z, cx, cz, x1: b.x, z1: b.z, length }
    car.lane = next
    car.s = start - length
    if (start < next.start) car.turn = null
    if (start < next.start) car.s = start
    car.best = (next.main ? 12 : 8) * (0.85 + this.random() * 0.35)
  }

  private write() {
    const m = this.matrices
    this.cars.forEach((car, n) => {
      const p = this.at(car.lane, Math.max(car.s, car.turn ? car.lane.start : 0))
      if (car.turn) {
        const { x0, z0, cx, cz, x1, z1, length } = car.turn
        const t = Math.max(0, Math.min(1, 1 - (car.lane.start - car.s) / length))
        const u = 1 - t
        p.x = u * u * x0 + 2 * u * t * cx + t * t * x1
        p.z = u * u * z0 + 2 * u * t * cz + t * t * z1
        const [dx, dz] = [u * (cx - x0) + t * (x1 - cx), u * (cz - z0) + t * (z1 - cz)]
        const l = Math.hypot(dx, dz) || 1
        p.dx = dx / l
        p.dz = dz / l
        p.up = 0
      }
      // Columns: to the side, up, forward, place.
      const k = 1 / Math.hypot(1, p.up)
      m.set([p.dz, 0, -p.dx, 0, -p.dx * p.up * k, k, -p.dz * p.up * k, 0, p.dx * k, p.up * k, p.dz * k, 0, p.x, p.y + 0.03, p.z, 1], n * 16)
      this.kinds[n] = car.kind
    })
  }
}
