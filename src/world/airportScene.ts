import * as THREE from 'three'
import { TRAINS } from '../game/balance'
import { flightState, type Flight } from '../game/airport'
import { hash } from '../game/noise'
import { clockText } from '../game/timetable'
import { Airport, APRON, UP, type AirportLook } from './airport'
import { gatesOf, pierOf, PLANE_Q } from './airportBody'
import { flatTurn } from './built'
import { DAY, InsideScene, type Copies } from './insideScene'
import type { Settings } from './quality'
import { along, flightPath, lasts, type PlaneAt } from './taxi'

/** Rows on the big flight board, and on the picture with the small boards. */
const ROWS = 6
const GATES = 12

export interface AirportFactsForScene extends AirportLook {
  plan: Flight[]
}

const PAINT = ['#1f6b86', '#b8352c', '#2f7d4f', '#d99a22', '#5b3a8a'].map((c) => new THREE.Color(c))

/** Only the tail, the engines and a line along the body get the colour of the plane. */
function paintTail(mesh: THREE.InstancedMesh) {
  const m = mesh.material as THREE.MeshStandardMaterial
  mesh.setColorAt(0, PAINT[0])
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace(
      '#include <color_fragment>',
      `float body = 1.0 - step(2.6, abs(vOwn.x));
       float tail = body * step(5.7, vOwn.y) * step(vOwn.z, -9.0 - (vOwn.y - 5.7) * 0.35);
       float line = body * step(2.55, vOwn.y) * step(vOwn.y, 2.85);
       float engine = step(4.2, abs(vOwn.x)) * step(abs(vOwn.x), 8.0) * step(vOwn.y, 2.3) * step(0.0, vOwn.z);
       diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb, clamp(tail + line + engine, 0.0, 1.0));`,
    )
  }
  m.customProgramCacheKey = () => 'tail'
}

const wrap = (t: number) => (t < -DAY / 2 ? t + DAY : t > DAY / 2 ? t - DAY : t)

/** The inside of an airport. Planes land, wait at the glass and leave by the flight board. */
export class AirportScene extends InsideScene {
  private plan: Flight[]
  private gates: number[]
  private paths: { come: PlaneAt[]; go: PlaneAt[] }[]
  private planes: Copies[] = []
  private under: THREE.InstancedMesh | null = null

  constructor(box: HTMLElement, canvas: HTMLCanvasElement, private facts: AirportFactsForScene, settings: Settings) {
    super(box, canvas, settings)
    const airport = new Airport(this.kit, facts, this.rich)
    this.plan = facts.plan
    this.gates = gatesOf(facts.level)
    this.paths = this.gates.map((g) => flightPath(g, facts.level > 2 ? 2 : 1))
    const [x0, x1] = pierOf(facts.level)
    const mid = (x0 + x1) / 2
    this.open(airport, { from: [mid - 60, 104, 128], to: [mid, 0, 34], wide: x1 - x0 + 60, tall: 120 })
    const { boards, next } = airport.plan
    this.board(1024, Math.round((1024 * 2.45) / 7), boards.map((plane) => ({ plane, row: null })))
    this.board(512, GATES * 128, next.map(({ plane, platform }) => ({ plane, row: platform - 1 })), GATES)
    this.bridges(airport)
    this.close()
    // The first plane leaves a moment after the player comes in.
    const first = this.plan.find((d) => d.leave >= 480) ?? this.plan[0]
    if (first) this.clock = (first.leave - 14 * TRAINS.clock + DAY) % DAY
  }

  private bridges(airport: Airport) {
    const metal = (more: THREE.MeshStandardMaterialParameters) => this.kit.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide, ...more }))
    for (const [surface, geometry] of airport.bridges.finish(flatTurn(0, APRON, 0, 0))) {
      const mesh = new THREE.Mesh(this.kit.keep(geometry), surface === 'glass' ? metal({ transparent: true, opacity: 0.35 }) : surface === 'stone' ? metal({ metalness: 0, roughness: 0.9 }) : metal({}))
      mesh.receiveShadow = mesh.castShadow = true
      this.kit.scene.add(mesh)
    }
  }

  protected seen(here: THREE.Vector3) {
    const { level } = this.facts
    if (level === 1) return () => true
    // The check-in hall, the gates above, and the bags below
    const part = (y: number, z: number) => (z > 54 || (z > 46.4 && y > 4) ? 'hall' : y > 4 ? 'gates' : 'bags')
    const mine = part(here.y, here.z)
    return (at: THREE.Vector3) => (at.z < 29 ? mine === 'gates' : at.z > 80 ? mine === 'hall' : part(at.y, at.z) === mine || (mine !== 'bags' && at.y > UP - 1 && Math.abs(at.x - here.x) < 40))
  }

  setPlan(plan: Flight[]) {
    this.plan = plan
  }

  async load(progress: (part: number) => void) {
    const models = await this.fetch(progress, ['models/plane'])
    if (!models) return
    this.planes = ['_lod0', '_lod1'].map((lod) => this.copies(models[0], lod, 24))
    for (const c of this.planes) for (const mesh of c.meshes) paintTail(mesh)
    this.under = this.shade(9, 40, 24)
    await this.begin(progress)
  }

  /** Every plane that can be seen now. */
  private now() {
    const list: (PlaneAt & { paint: THREE.Color })[] = []
    for (const f of this.plan) {
      const g = f.gate - 1
      const path = this.paths[g]
      if (!path) continue
      const paint = PAINT[Math.floor(hash(f.gate * 3.3 + f.to.length, f.leave) * PAINT.length)]
      const left = wrap(this.clock - f.leave) / TRAINS.clock
      const stays = (f.leave - f.come) / TRAINS.clock
      if (left >= 0) {
        const at = along(path.go, left)
        if (at) list.push({ ...at, paint })
        continue
      }
      // Before it left it stood at the gate, and before that it landed.
      const came = left + stays
      if (came >= 0) list.push({ x: this.gates[g], y: 0, z: PLANE_Q, turn: 0, tilt: 0, paint })
      else {
        const at = along(path.come, came + lasts(path.come))
        if (at) list.push({ ...at, paint })
      }
    }
    return list
  }

  protected move() {
    const here = this.camera.position
    for (const c of this.planes) c.used = 0
    const [m, turn, tilt] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()]
    let shades = 0
    for (const p of this.now()) {
      const c = this.planes[Math.hypot(p.x - here.x, p.z - here.z) < this.far * 1.6 ? 0 : 1]
      if (!c || c.used >= 24) continue
      m.makeTranslation(p.x, p.y + APRON, p.z).multiply(turn.makeRotationY(p.turn)).multiply(tilt.makeRotationX(-p.tilt))
      for (const mesh of c.meshes) {
        mesh.setMatrixAt(c.used, m)
        mesh.setColorAt(c.used, p.paint)
      }
      c.used++
      if (this.under && shades < 24 && p.y < 3) this.under.setMatrixAt(shades++, m.makeRotationY(p.turn).setPosition(p.x, APRON + 0.07, p.z))
    }
    for (const c of this.planes) {
      for (const mesh of c.meshes) {
        mesh.count = c.used
        mesh.visible = c.used > 0
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    }
    if (this.under) {
      this.under.count = shades
      this.under.instanceMatrix.needsUpdate = true
    }
  }

  protected write() {
    const now = this.clock
    const wait = (f: Flight) => {
      const t = wrap(f.leave - now)
      return t < -3 ? t + DAY : t
    }
    const coming = [...this.plan].sort((a, b) => wait(a) - wait(b))
    const rows = coming.slice(0, ROWS).map((f) => ({ ...f, state: flightState(wait(f)) }))
    const [big, small] = this.boards
    const words = JSON.stringify([Math.floor(now), rows.map((r) => [r.number, r.state])])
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
      g.fillText('Flights', w * 0.02, row * 0.7)
      g.textAlign = 'right'
      g.fillStyle = '#ffd257'
      g.fillText(clockText(now), w * 0.98, row * 0.7)
      g.textAlign = 'left'
      rows.forEach((f, i) => {
        const y = row * (1.95 + i)
        if (i % 2) {
          g.fillStyle = '#131d22'
          g.fillRect(0, y - row / 2, w, row)
        }
        const text = (words: string, x: number, size: number, color: string, most: number, weight = 600) => {
          g.font = `${weight} ${row * size}px 'Alegreya Sans', sans-serif`
          g.fillStyle = color
          g.fillText(words, w * x, y, w * most)
        }
        text(clockText(f.leave), 0.02, 0.78, '#ffd257', 0.1)
        text(f.number, 0.13, 0.62, '#a9bcc4', 0.13, 500)
        text(f.to, 0.28, 0.78, '#fff6df', 0.36)
        text('Gate', 0.67, 0.56, '#a9bcc4', 0.08, 500)
        text(String(f.gate), 0.735, 0.8, '#ffffff', 0.06, 700)
        g.textAlign = 'right'
        text(f.state, 0.98, 0.7, f.state === 'On time' ? '#79dc93' : '#ffb054', 0.18)
        g.textAlign = 'left'
      })
      map.needsUpdate = true
    }
    const lines = this.gates.map((_, n) => coming.find((f) => f.gate === n + 1))
    const told = JSON.stringify(lines.map((f) => f && [f.number, flightState(wait(f))]))
    if (told === small.words) return
    small.words = told
    const { canvas, map } = small
    const g = canvas.getContext('2d')!
    g.textBaseline = 'middle'
    lines.forEach((f, n) => {
      const y = n * 128
      g.fillStyle = '#0b1114'
      g.fillRect(0, y, 512, 128)
      if (!f) return
      const state = flightState(wait(f))
      g.fillStyle = '#ffd257'
      g.font = "700 60px 'Alegreya Sans', sans-serif"
      g.fillText(clockText(f.leave), 18, y + 42)
      g.fillStyle = '#fff6df'
      g.fillText(f.to, 178, y + 42, 316)
      g.font = "500 38px 'Alegreya Sans', sans-serif"
      g.fillStyle = '#a9bcc4'
      g.fillText(f.number, 18, y + 98, 200)
      g.textAlign = 'right'
      g.fillStyle = state === 'On time' ? '#79dc93' : '#ffb054'
      g.fillText(state, 494, y + 98)
      g.textAlign = 'left'
    })
    map.needsUpdate = true
  }
}
