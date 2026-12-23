import * as THREE from 'three'
import { TRAINS } from '../game/balance'
import { clamp } from '../game/noise'
import { clockText, type Departure } from '../game/timetable'
import { DAY, InsideScene, type Copies } from './insideScene'
import type { Settings } from './quality'
import { RAIL, Station, TRACKS, type StationLook } from './station'
import { secondsIn, travel } from './trains'

const PI = Math.PI
const ENGINE = 19.7
const COACH = 21.5
/** Rows on the big timing board. */
const ROWS = 5

export interface StationFactsForScene extends StationLook {
  plan: Departure[]
  /** How the building stands in the city. */
  turn: number
}

/** The inside of a station, with trains that run by its timetable. */
export class StationScene extends InsideScene {
  private plan: Departure[]
  private long: number
  /** Full detail, and a simple shape for those far away. */
  private engines: Copies[] = []
  private coaches: Copies[] = []
  private under: THREE.InstancedMesh | null = null

  constructor(box: HTMLElement, canvas: HTMLCanvasElement, private facts: StationFactsForScene, settings: Settings) {
    super(box, canvas, settings)
    const station = new Station(this.kit, facts, this.rich)
    this.plan = facts.plan
    this.long = station.plan.long
    this.open(station, { from: [-70, 96, 88], to: [0, 0, 12], wide: this.long + 24, tall: 96 })
    const { boards, next } = station.plan
    this.board(1024, Math.round((1024 * 2.1) / 7), boards.map((plane) => ({ plane, row: null })))
    this.board(512, 6 * 128, next.map(({ plane, platform }) => ({ plane, row: platform - 1 })))
    this.close()
    // The first train of the morning comes a moment after the player.
    const first = this.plan.find((d) => d.leave >= 480) ?? this.plan[0]
    if (first) this.clock = first.leave - (TRAINS.wait + TRAINS.firstStop) * TRAINS.clock
  }

  protected seen(here: THREE.Vector3) {
    const inside = (z: number) => z < -8.6
    const floor = (y: number) => (this.facts.level < 3 || y < 5.8 ? 0 : y < 11 || this.facts.level < 4 ? 1 : 2)
    return (at: THREE.Vector3, model: string) => model.startsWith('Chandelier') || !inside(at.z) || floor(at.y) === floor(here.y - 1.2) || (inside(here.z) && Math.abs(at.x) < 12)
  }

  setPlan(plan: Departure[]) {
    this.plan = plan
  }

  async load(progress: (part: number) => void) {
    const models = await this.fetch(progress, ['models/loco', 'models/coach'])
    if (!models) return
    const kinds = ['_lod0', '_lod1']
    this.engines = kinds.map((lod) => this.copies(models[0], lod, 24))
    this.coaches = kinds.map((lod) => this.copies(models[1], lod, 64))
    this.under = this.shade(5, 23, 64)
    await this.begin(progress)
  }

  private side(d: { x: number; z: number }) {
    const { turn } = this.facts
    return d.x * Math.cos(turn) - d.z * Math.sin(turn) >= 0 ? 1 : -1
  }

  /** How far a train is on its trip, in seconds since it came into sight. */
  private since(d: Departure, long: number) {
    const before = TRAINS.sight + long / 2
    let t = (this.clock - d.leave) / TRAINS.clock
    if (t < -DAY / 2) t += DAY
    if (t > DAY / 2) t -= DAY
    return { t: t + TRAINS.wait + secondsIn(before), before }
  }

  private length(back: boolean) {
    const engines = ENGINE * (back ? 2 : 1)
    const room = Math.floor((this.long - 6 - engines) / COACH)
    const coaches = clamp(Math.round(TRAINS.coaches[0] + Math.log2(1 + this.facts.passengers / 2500)), 2, Math.min(room, TRAINS.coaches[1]))
    return { coaches, long: engines + coaches * COACH }
  }

  protected move() {
    const { engines, coaches, under } = this
    for (const c of [...engines, ...coaches]) c.used = 0
    const here = this.camera.position
    let shades = 0
    const m = new THREE.Matrix4()
    for (const d of this.plan) {
      const [from, to] = [this.side(d.come), this.side(d.go)]
      const back = from === to
      const { coaches: n, long } = this.length(back)
      const { t, before } = this.since(d, long)
      const way = travel(t, before, before)
      if (!way) continue
      // The train drives in from its side, with an engine in front.
      const face = -from
      const mid = face * (way.come - before) + to * way.gone
      const z = TRACKS[d.platform - 1]
      const put = (kinds: Copies[], off: number, turned: number) => {
        const x = mid + face * off
        const c = kinds[Math.hypot(Math.max(0, Math.abs(x - here.x) - 10), z - here.z) < this.far * 0.75 ? 0 : 1]
        if (!c || c.used >= (c.meshes[0]?.instanceMatrix.count ?? 0)) return
        m.makeRotationY((turned * PI) / 2).setPosition(x, RAIL, z)
        for (const mesh of c.meshes) mesh.setMatrixAt(c.used, m)
        c.used++
        if (under && shades < 64) under.setMatrixAt(shades++, m.makeRotationY(PI / 2).setPosition(x, RAIL - 0.03, z))
      }
      put(engines, long / 2 - ENGINE / 2, face)
      for (let i = 0; i < n; i++) put(coaches, long / 2 - ENGINE - COACH * (i + 0.5), i % 2 ? face : -face)
      if (back) put(engines, -long / 2 + ENGINE / 2, -face)
    }
    for (const c of [...engines, ...coaches]) {
      for (const mesh of c.meshes) {
        mesh.count = c.used
        mesh.visible = c.used > 0
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    if (under) {
      under.count = shades
      under.instanceMatrix.needsUpdate = true
    }
  }

  // Timing boards

  private state(d: Departure) {
    const { long } = this.length(this.side(d.come) === this.side(d.go))
    const { t, before } = this.since(d, long)
    if (t < 0) return 'On time'
    if (t < secondsIn(before)) return 'Arriving'
    return t < secondsIn(before) + TRAINS.wait ? 'Boarding' : 'Leaving'
  }

  protected write() {
    const now = this.clock
    const coming = [...this.plan.filter((d) => d.leave > now - 4), ...this.plan]
    const rows = coming.slice(0, ROWS).map((d) => ({ ...d, state: coming.indexOf(d) < this.plan.length ? this.state(d) : 'On time' }))
    const [big, small] = this.boards
    const words = JSON.stringify([Math.floor(now), rows.map((r) => [r.leave, r.train, r.state])])
    if (words === big.words) return
    big.words = words
    {
      const { canvas, map } = big
      const g = canvas.getContext('2d')!
      const [w, h] = [canvas.width, canvas.height]
      g.fillStyle = '#0b1114'
      g.fillRect(0, 0, w, h)
      const row = h / (ROWS + 1.45)
      g.fillStyle = '#12384a'
      g.fillRect(0, 0, w, row * 1.3)
      g.textBaseline = 'middle'
      g.fillStyle = '#ffffff'
      g.font = `700 ${row * 0.86}px 'Alegreya Sans', sans-serif`
      g.fillText('Departures', w * 0.02, row * 0.7)
      g.textAlign = 'right'
      g.fillStyle = '#ffd257'
      g.fillText(clockText(now), w * 0.98, row * 0.7)
      g.textAlign = 'left'
      if (!rows.length) {
        g.fillStyle = '#ffd257'
        g.fillText('No trains yet', w * 0.02, row * 2.2)
      }
      rows.forEach((d, i) => {
        const y = row * (1.95 + i)
        if (i % 2) {
          g.fillStyle = '#131d22'
          g.fillRect(0, y - row / 2, w, row)
        }
        g.font = `600 ${row * 0.74}px 'Alegreya Sans', sans-serif`
        g.fillStyle = '#ffd257'
        g.fillText(clockText(d.leave), w * 0.02, y)
        g.fillStyle = '#fff6df'
        g.fillText(d.to, w * 0.13, y, w * 0.4)
        const after = w * 0.13 + Math.min(w * 0.4, g.measureText(d.to).width) + w * 0.012
        g.font = `500 ${row * 0.56}px 'Alegreya Sans', sans-serif`
        g.fillStyle = '#a9bcc4'
        if (d.via) g.fillText(`via ${d.via}`, after, y + row * 0.05, w * 0.71 - after)
        g.fillText('Platform', w * 0.725, y + row * 0.05)
        g.font = `700 ${row * 0.78}px 'Alegreya Sans', sans-serif`
        g.fillStyle = '#ffffff'
        g.fillText(String(d.platform), w * 0.808, y)
        g.font = `600 ${row * 0.66}px 'Alegreya Sans', sans-serif`
        g.fillStyle = d.state === 'On time' ? '#79dc93' : '#ffb054'
        g.textAlign = 'right'
        g.fillText(d.state, w * 0.98, y)
        g.textAlign = 'left'
      })
      map.needsUpdate = true
    }
    const lines = this.facts.platforms.map((city, n) => ({ city, d: coming.find((d) => d.platform === n + 1) }))
    const told = JSON.stringify(lines.map((l) => [l.d?.leave, l.d?.train, l.d && this.state(l.d)]))
    if (told === small.words) return
    small.words = told
    const { canvas, map } = small
    const g = canvas.getContext('2d')!
    g.textBaseline = 'middle'
    for (let n = 0; n < 6; n++) {
      const line = lines[n]
      const y = n * 128
      g.fillStyle = '#0b1114'
      g.fillRect(0, y, 512, 128)
      if (!line?.d) {
        g.fillStyle = '#8fa1a8'
        g.font = "600 44px 'Alegreya Sans', sans-serif"
        g.fillText(line ? 'No trains today' : 'Ready for a new line', 18, y + 64, 476)
        continue
      }
      const { d } = line
      g.fillStyle = '#ffd257'
      g.font = "700 60px 'Alegreya Sans', sans-serif"
      g.fillText(clockText(d.leave), 18, y + 42)
      g.fillStyle = '#fff6df'
      g.fillText(d.to, 178, y + 42, 316)
      g.font = "500 38px 'Alegreya Sans', sans-serif"
      g.fillStyle = '#a9bcc4'
      g.fillText(d.via ? `via ${d.via}` : 'direct', 18, y + 98, 316)
      const state = this.state(d)
      g.textAlign = 'right'
      g.fillStyle = state === 'On time' ? '#79dc93' : '#ffb054'
      g.fillText(state, 494, y + 98)
      g.textAlign = 'left'
    }
    map.needsUpdate = true
  }
}
