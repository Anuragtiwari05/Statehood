import * as THREE from 'three'
import { STATION } from '../game/balance'
import { hash } from '../game/noise'
import { bar, block, paintFlag, sheet, sweep, type Cover, type Point, RoomKit, type Spot3 } from './roomKit'
import { coffers } from './rooms'

// x runs along the tracks, z across them. The hall stands at z < -8.4, the tracks lie at z > 0. The platforms are y = 0.

const PI = Math.PI
const STONE: Cover = { map: 'stripes', metres: 1.8, rough: 0.9, bump: 0.5, casts: true }
const CREAM: Cover = { map: 'plaster', color: '#efe4cb', metres: 3, rough: 0.9, bump: 0.25, casts: true }
const BROWN: Cover = { map: 'plaster', color: '#94684c', metres: 2, rough: 0.8, bump: 0.3, casts: true }
const WOOD: Cover = { map: 'teak', color: '#d8a878', metres: 1.4, rough: 0.5 }
const DARK: Cover = { map: 'walnut', color: '#8a5f43', metres: 1.4, rough: 0.45 }
const MARBLE: Cover = { map: 'marble', color: '#efe8da', metres: 2, rough: 0.25, bump: 0.2 }
const GREEN: Cover = { color: '#2d5c50', rough: 0.45, metal: 0.45, casts: true }
const GOLD: Cover = { color: '#c79a45', rough: 0.35, metal: 0.85 }
const STEEL: Cover = { color: '#a9b0b2', rough: 0.3, metal: 0.9 }
const ROOF: Cover = { map: 'iron', color: '#8c7077', metres: 2.4, rough: 0.7, metal: 0.1, casts: true }
const PAVING: Cover = { map: 'paving', color: '#e6ddd0', metres: 2.4, rough: 0.85, bump: 0.6 }
const CHECKS: Cover = { map: 'checks', color: '#f2ece2', metres: 3.6, rough: 0.42, bump: 0.3 }
const TERRAZZO: Cover = { map: 'terrazzo', color: '#efd9c4', metres: 2.6, rough: 0.35, bump: 0.2 }
const SLABS: Cover = { map: 'marble', color: '#e8dcc4', metres: 2.2, rough: 0.34, bump: 0.2 }
const GLASS: Cover = { color: '#d9edf2', rough: 0.05, metal: 0.1, alpha: 0.24 }
const PANES: Cover = { map: 'panes', rough: 0.15, metal: 0.1, alpha: 1 }
const LAMP: Cover = { color: '#fff1d2', glow: 1.6 }

export const RAIL = -0.95
export const TRACKS = [1.75, 6.15, 19.65, 24.05, 37.55, 41.95]
const LONG = [120, 140, 156, 176]
const WIDE = [42, 54, 70, 86]
const HALL = { back: -26, front: -8.4, mid: -17.2, deep: 17.6 }
const FLOORS = [0, 6.2, 11.4]
const TALL = [7.6, 7.6, 12, 17]
/** The hole in the upper floors, where the escalators go up. */
const WELL = { x: 8.4, from: -22.4, to: -12.6 }

export interface Stand {
  name: string
  floor: number
  at: Spot3
  look: Spot3
}
export interface Walk {
  path: Point[]
  y: number
  who: number
  speed: number
  start: number
}
export interface StationPlan {
  spots: Stand[]
  walks: Walk[]
  lamps: { at: Spot3; power: number }[]
  long: number
  /** Planes for the big timing board, and for the small one of each platform. */
  boards: THREE.PlaneGeometry[]
  next: { platform: number; plane: THREE.PlaneGeometry }[]
}
export interface StationLook {
  name: string
  level: number
  people: number
  passengers: number
  /** The city at the end of the line of each platform. */
  platforms: string[]
}

// Walls with arches

interface Hole {
  x: number
  w: number
  h: number
  y?: number
}
/** A horseshoe arch, as on the outside of the station. more makes it wider on all sides. */
function arch({ x, w, h, y = 0 }: Hole, more = 0): Point[] {
  const [r, half, mid] = [w * 0.55 + more, w / 2 + more, y + h - w * 0.55]
  const lean = Math.acos(half / r)
  const bow = Array.from({ length: 19 }, (_, i): Point => {
    const a = PI + lean - ((PI + 2 * lean) * i) / 18
    return [x + Math.cos(a) * r, mid + Math.sin(a) * r]
  })
  return [[x - half, y], ...bow, [x + half, y]]
}
const shape = (points: Point[]) => new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)))

function facade(kit: RoomKit, cover: Cover, wide: number, low: number, high: number, holes: Hole[], place: (g: THREE.BufferGeometry) => THREE.BufferGeometry, thick = 0.6) {
  const doors = holes.filter((h) => (h.y ?? 0) <= low).sort((a, b) => a.x - b.x)
  const wall = shape([[-wide / 2, low], ...doors.flatMap((h) => arch(h)), [wide / 2, low], [wide / 2, high], [-wide / 2, high]])
  for (const h of holes) if (!doors.includes(h)) wall.holes.push(new THREE.Path(arch(h).map(([a, b]) => new THREE.Vector2(a, b))))
  kit.surface(cover, place(new THREE.ExtrudeGeometry(wall, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2)))
  for (const h of holes) {
    const band = shape([...arch(h, 0.3), ...arch(h, -0.03).reverse()])
    kit.surface(BROWN, place(new THREE.ExtrudeGeometry(band, { depth: thick + 0.16, bevelEnabled: false }).translate(0, 0, -thick / 2 - 0.08)))
  }
}
const pane = (h: Hole) => new THREE.ShapeGeometry(shape(arch(h)))
/** Builds in a small space of its own: p to the right, q to the front. */
export function corner(kit: RoomKit, x: number, y: number, z: number, turn: number) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const at = (p: number, q: number): Point => [x + p * c + q * s, z - p * s + q * c]
  return {
    at,
    put: (model: string, p: number, up: number, q: number, more = 0, put = {}) => kit.put(model, at(p, q)[0], y + up, at(p, q)[1], turn + more, put),
    build: (cover: Cover, ...list: THREE.BufferGeometry[]) => kit.surface(cover, ...list.map((g) => g.rotateY(turn).translate(x, y, z))),
  }
}

/** All words of the station on one picture. */
export class Words {
  private canvas = document.createElement('canvas')
  private g: CanvasRenderingContext2D
  private at = { x: 0, y: 0, row: 0 }
  private list: { plane: THREE.PlaneGeometry; box: [number, number, number, number] }[] = []
  private known = new Map<string, [number, number, number, number]>()
  constructor(private kit: RoomKit, height = 2048) {
    this.canvas.width = 1024
    this.canvas.height = height
    this.g = this.canvas.getContext('2d')!
  }
  add(name: string, w: number, h: number, x: number, y: number, z: number, turn: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, pixels = 96) {
    let box = this.known.get(name)
    if (!box) this.known.set(name, (box = this.paint(w, h, paint, pixels)))
    for (const side of [0, PI]) this.list.push({ plane: new THREE.PlaneGeometry(w, h).translate(0, 0, 0.045).rotateY(turn + side).translate(x, y, z), box })
  }
  private paint(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, pixels: number): [number, number, number, number] {
    const pw = Math.min(1000, Math.round((pixels * w) / h))
    const high = Math.round((pw * h) / w)
    if (this.at.x + pw > 1022) this.at = { x: 0, y: this.at.y + this.at.row + 4, row: 0 }
    const { g, at } = this
    g.save()
    g.translate(at.x, at.y)
    g.beginPath()
    g.rect(0, 0, pw, high)
    g.clip()
    paint(g, pw, high)
    g.restore()
    const box: [number, number, number, number] = [at.x, at.y, pw, high]
    at.x += pw + 4
    at.row = Math.max(at.row, high)
    return box
  }
  /** A sign as in every station: white words on blue. */
  sign(text: string, w: number, h: number, x: number, y: number, z: number, turn = 0, back = '#173f52', front = '#ffffff') {
    this.add(`${text}${w}`, w, h, x, y, z, turn, (g, a, b) => {
      g.fillStyle = back
      g.fillRect(0, 0, a, b)
      g.fillStyle = front
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `700 ${b * 0.62}px 'Alegreya Sans', sans-serif`
      g.fillText(text, a / 2, b * 0.54, a * 0.92)
    })
    this.kit.surface({ color: '#1c2a30', rough: 0.5 }, block(w + 0.08, h + 0.08, 0.07).rotateY(turn).translate(x, y, z))
  }
  list_(title: string, lines: [string, string][], w: number, h: number, x: number, y: number, z: number, turn: number, back = '#1d2422') {
    this.add(title, w, h, x, y, z, turn, (g, a, b) => {
      g.fillStyle = back
      g.fillRect(0, 0, a, b)
      g.fillStyle = '#f3c65a'
      g.textBaseline = 'middle'
      const row = b / (lines.length + 1.8)
      g.font = `700 ${row * 0.85}px 'Alegreya Sans', sans-serif`
      g.fillText(title, a * 0.06, row * 0.95, a * 0.88)
      g.font = `500 ${row * 0.68}px 'Alegreya Sans', sans-serif`
      lines.forEach(([l, r], i) => {
        g.fillStyle = '#f6efdf'
        g.textAlign = 'left'
        g.fillText(l, a * 0.06, row * (2.1 + i))
        g.textAlign = 'right'
        g.fillText(r, a * 0.94, row * (2.1 + i))
        g.textAlign = 'left'
      })
    }, 260)
    this.kit.surface(DARK, block(w + 0.12, h + 0.12, 0.06).rotateY(turn).translate(x, y, z))
  }
  finish(sharp: number) {
    const map = this.kit.keep(new THREE.CanvasTexture(this.canvas))
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = sharp
    const [w, h] = [this.canvas.width, this.canvas.height]
    for (const { plane, box: [x, y, a, b] } of this.list) {
      const uv = plane.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * a) / w, 1 - (y + (1 - uv.getY(i)) * b) / h)
    }
    return { planes: this.list.map((l) => l.plane), material: this.kit.keep(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.45, color: '#9a9a9a', roughness: 0.6 })) }
  }
}

/** Soft dark spots under things. Without them everything seems to float. */
export class Shade {
  private list: THREE.BufferGeometry[] = []
  constructor(private kit: RoomKit) {}
  spot(x: number, y: number, z: number, w: number, d = w, turn = 0) {
    this.list.push(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2).rotateY(turn).translate(x, y + 0.012, z))
  }
  finish() {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const soft = g.createRadialGradient(32, 32, 4, 32, 32, 32)
    soft.addColorStop(0, 'rgba(24,18,12,0.6)')
    soft.addColorStop(0.6, 'rgba(24,18,12,0.24)')
    soft.addColorStop(1, 'rgba(24,18,12,0)')
    g.fillStyle = soft
    g.fillRect(0, 0, 64, 64)
    return { planes: this.list, material: this.kit.keep(new THREE.MeshBasicMaterial({ map: this.kit.keep(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })) }
  }
}

const TRAVELLERS = 6
/** Who stands and who sits, one after the other. */
export const STAND = [3, 5, 4, 6, 1, 4, 3, 5, 7, 6, 2]
export const SIT = ['traveller5_sits', 'member2', 'member4', 'traveller1_sits', 'member3', 'traveller2_sits']
/** Builds the inside of a railway station. Each level adds to the one before. */
export class Station {
  readonly plan: StationPlan
  private words: Words
  private shade: Shade
  private wide: number
  private long: number
  private arches: number[]
  /** Platforms as pieces of ground: from z, to z, and the tracks beside them. */
  private slabs: { from: number; to: number; tracks: number[] }[]

  constructor(private kit: RoomKit, private look: StationLook, private rich: boolean) {
    const { level } = look
    this.words = new Words(kit)
    this.shade = new Shade(kit)
    this.wide = WIDE[level - 1]
    this.long = LONG[level - 1]
    const n = [2, 3, 4, 5][level - 1]
    this.arches = Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) * 6.8)
    this.slabs = [
      { from: -8, to: 0, tracks: [0] },
      { from: 7.9, to: level > 1 ? 17.9 : 13.9, tracks: level > 1 ? [1, 2] : [1] },
      ...(level > 2 ? [{ from: 25.8, to: level > 3 ? 35.8 : 31.8, tracks: level > 3 ? [3, 4] : [3] }] : []),
      ...(level > 3 ? [{ from: 43.7, to: 50.7, tracks: [5] }] : []),
    ]
    this.plan = { spots: [], walks: [], lamps: [], long: this.long, boards: [], next: [] }
    this.tracks()
    this.wires()
    this.platforms()
    this.hall()
    if (level < 3) this.canopies()
    else this.canopy(-8.4, -0.5, 6, 4.7, -49, 49)
    if (level > 1) this.footbridge()
    if (level === 3) this.gable()
    if (level === 4) this.vault()
    if (level > 2) this.upstairs()
    this.city()
    this.stands()
  }

  finish(sharp: number) {
    return [this.words.finish(sharp), this.shade.finish()]
  }

  private get edge() {
    return this.slabs.at(-1)!.to
  }

  /** Furniture with a soft shadow. */
  private put(model: string, x: number, y: number, z: number, turn = 0, wide = 1, deep = wide, put = {}) {
    this.kit.put(model, x, y, z, turn, put)
    this.shade.spot(x, y, z, wide * 1.5, deep * 1.5, turn)
  }
  private crowd = 0
  private person(x: number, y: number, z: number, turn: number) {
    this.put(`traveller${STAND[this.crowd++ % STAND.length]}`, x, y, z, turn, 0.6)
  }
  /** Somebody on some of the seats of a bench. */
  private bench(model: 'stbench' | 'hallbench', x: number, y: number, z: number, turn: number, busy = 0.45) {
    this.put(model, x, y, z, turn, 1.7, 0.8)
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    for (const p of [-0.5, 0, 0.5]) {
      const luck = hash(x * 5.3 + p * 9, z * 2.9 + y)
      if (luck > busy) continue
      const who = SIT[this.crowd++ % SIT.length]
      this.kit.put(who, x + p * c + 0.06 * s, y, z - p * s + 0.06 * c, turn + (luck - 0.2) * 0.6)
      if (luck < busy * 0.3) this.put('luggage', x + p * c + 1.05 * s, y, z - p * s + 1.05 * c, turn + luck * 4, 0.9, 0.6, { scale: 0.7 })
    }
  }

  private tracks() {
    const { kit, look, long } = this
    const count = STATION.levels[look.level - 1].platforms
    const reach = 640
    const end = this.edge
    // The bed of small stones reaches from the first platform to the last one, and far out of the station.
    kit.surface({ map: 'ballast', color: '#b7ab9c', metres: 2.2, rough: 1 }, sheet(reach, end + 6, 0, RAIL - 0.17, end / 2))
    for (const z of TRACKS.slice(0, count)) {
      for (const s of [-1, 1]) {
        kit.surface({ color: '#6f6259', rough: 0.4, metal: 0.7 }, block(reach, 0.12, 0.13, 0, RAIL - 0.09, z + s * 0.76))
        kit.surface({ color: '#c9ced0', rough: 0.2, metal: 0.95 }, block(reach, 0.035, 0.075, 0, RAIL - 0.017, z + s * 0.76))
      }
      for (let x = -long / 2 - 24; x < long / 2 + 24; x += 0.8) kit.surface({ map: 'concrete', color: '#a39a8d', metres: 1.5, rough: 1 }, block(0.26, 0.12, 2.5, x, RAIL - 0.17, z))
    }
  }

  /** Wires above the tracks, on frames outside the station. */
  private wires() {
    const { kit, look, long } = this
    const tracks = TRACKS.slice(0, STATION.levels[look.level - 1].platforms)
    const [a, b] = [-9, this.edge + 1.4]
    const high = 6.1
    for (const z of tracks) kit.surface({ color: '#20262a', rough: 0.5 }, block(640, 0.03, 0.03, 0, 4.72, z), block(640, 0.025, 0.025, 0, 5.5, z))
    for (const s of [-1, 1]) for (const x of [16, 62, 112, 170]) {
      const at = s * (long / 2 + x)
      kit.surface(GREEN, block(0.3, high + 1, 0.3, at, high / 2 - 0.5, a), block(0.3, high + 1, 0.3, at, high / 2 - 0.5, b), block(0.22, 0.4, b - a, at, high, (a + b) / 2))
      for (const z of tracks) kit.surface(GREEN, block(0.07, high - 4.7, 0.07, at, (high + 4.7) / 2, z))
    }
  }

  private platforms() {
    const { kit, long, look } = this
    this.slabs.forEach(({ from, to, tracks }, n) => {
      const [deep, mid] = [to - from, (from + to) / 2]
      kit.surface(PAVING, sheet(long, deep, 0, 0, mid))
      kit.surface({ map: 'concrete', color: '#b3a797', metres: 2.4, rough: 1 }, block(long, 1.12, deep - 0.3, 0, -0.62, mid))
      // A light edge, and the yellow line where people must stop.
      for (const side of [-1, 1]) {
        const edge = side < 0 ? from : to
        const used = tracks.some((t) => Math.abs(TRACKS[t] - edge) < 3)
        if (!used) continue
        kit.surface({ map: 'concrete', color: '#e9e4d8', metres: 2, rough: 0.8 }, block(long, 0.16, 0.42, 0, -0.07, edge - side * 0.21))
        kit.surface({ color: '#e9b72f', rough: 0.7 }, sheet(long, 0.34, 0, 0.011, edge - side * 1))
      }
      // The names: yellow boards, as in India.
      for (const x of [-long / 2 + 7, long / 2 - 7]) this.nameBoard(x, n ? mid : -6.6)
      if (n) this.nameBoard(-14, mid)
      const back = to - from < 8 && n > 0
      if (back) {
        // The last platform has a wall behind it, with windows to the city.
        const holes = Array.from({ length: Math.floor(long / 7) - 1 }, (_, i) => ({ x: (i - (Math.floor(long / 7) - 2) / 2) * 7, w: 2.6, h: 2.6, y: 1 }))
        facade(kit, STONE, long, 0, 4.3, holes, (g) => g.translate(0, 0, to - 0.25), 0.4)
        kit.surface(BROWN, block(long, 0.3, 0.6, 0, 4.4, to - 0.25))
      }
      // Seats, machines and plants
      const busy = Math.min(0.65, 0.2 + look.passengers / 9000)
      const seats = n ? (back ? [to - 1] : [mid - 0.4, mid + 0.4]) : [-7.4]
      for (let x = -long / 2 + 16; x < long / 2 - 14; x += 9) {
        if (Math.abs(x + 14) < 3 || (n && look.level > 1 && x > 40)) continue
        if (!n && this.arches.some((a) => Math.abs(a - x) < 3.1)) continue
        seats.forEach((z, i) => this.bench('stbench', x, 0, z, n ? (back ? PI : i ? 0 : PI) : 0, busy))
      }
      const face = n && back ? PI : 0
      const row = n ? (back ? to - 1 : mid) : -7.5
      for (const [model, x, w] of [['drinks', 3.5, 1.2], [n ? 'drinks' : 'snacks', 5.1, 1], ['bin', 6.6, 0.6], ['bin', -24, 0.6], ['planter_box_01', -28.5, 1.4], ['planter_box_01', 27, 1.4]] as const) {
        if (!n && this.arches.some((a) => Math.abs(a - x) < 2.4)) continue
        this.put(model, x, 0, row, face, w, 0.6)
        if (model === 'planter_box_01') this.kit.put('plant', x, 0.32, row, x, { scale: 1.1, noShadow: true })
      }
      // Travellers wait in small groups near the yellow line.
      const crowd = Math.round(Math.min(this.rich ? 26 : 15, 5 + look.passengers / 260))
      for (let i = 0; i < crowd; i++) {
        const track = tracks[i % tracks.length]
        const near = TRACKS[track] > mid ? to - 1.6 : from + 1.6
        const x = (hash(i * 3.3, n * 7.1 + 2) - 0.5) * long * 0.62
        this.person(x, 0, near + (TRACKS[track] > mid ? -1 : 1) * hash(i, n + 5) * 0.8, (TRACKS[track] > mid ? 0 : PI) + (hash(i * 1.7, n) - 0.5) * 1.8)
        if (i % 4 === 0) this.put('luggage', x + 0.75, 0, near, i, 0.9, 0.6, { scale: 0.72 })
      }
      for (const t of tracks) this.platformSign(t, TRACKS[t] > mid ? to - 1.9 : from + 1.9, TRACKS[t] > mid ? -1 : 1)
      // At the ends the platform goes down to the ground.
      for (const s of [-1, 1]) {
        const ramp = shape([[0, 0], [7, -1.1], [0, -1.1]])
        const g = new THREE.ExtrudeGeometry(ramp, { depth: deep - 0.3, bevelEnabled: false }).translate(0, 0, -(deep - 0.3) / 2)
        if (s < 0) g.rotateY(PI)
        kit.surface({ map: 'concrete', color: '#c0b6a6', metres: 2.4, rough: 1 }, g.translate((s * long) / 2, 0, mid))
      }
    })
    if (look.level === 1) {
      // Boards across the tracks, the only way to platform 2.
      for (const [z, d] of [[0.55, 1], [1.75, 1.3], [3.95, 2.8], [6.15, 1.3], [7.35, 1]]) kit.surface({ ...WOOD, rough: 0.9 }, block(3, 0.12, d, -this.long / 2 - 5, RAIL - 0.02, z))
    }
  }

  private nameBoard(x: number, z: number) {
    const { words, look, kit } = this
    const w = Math.max(3.4, Math.min(6.2, look.name.length * 0.52))
    words.add('name', w, 1.2, x, 2.5, z, 0, (g, a, b) => {
      g.fillStyle = '#f4c62c'
      g.fillRect(0, 0, a, b)
      g.strokeStyle = '#1b1a16'
      g.lineWidth = b * 0.05
      g.strokeRect(b * 0.07, b * 0.07, a - b * 0.14, b - b * 0.14)
      g.fillStyle = '#1b1a16'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `800 ${b * 0.58}px 'Alegreya Sans', sans-serif`
      g.fillText(look.name.toUpperCase(), a / 2, b * 0.55, a * 0.88)
    }, 130)
    kit.surface({ color: '#1b1a16', rough: 0.6 }, block(w + 0.1, 1.3, 0.07, x, 2.5, z), ...[-1, 1].map((s) => block(0.12, 3.15, 0.12, x + s * (w / 2 - 0.4), 1.57, z)))
  }

  /** The number of a platform, with a board that shows its next train. */
  private platformSign(track: number, z: number, side: number) {
    const { kit, words, plan, look } = this
    for (const x of look.level > 2 ? [-32, 7, 41] : [-20, 14]) {
      const y = 3.35
      const n = z + side * 2.02
      words.add(`number ${track + 1}`, 0.8, 0.8, x, y, n, PI / 2, (g, a, b) => {
        g.fillStyle = '#f0b32e'
        g.fillRect(0, 0, a, b)
        g.fillStyle = '#1c2a30'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.font = `800 ${b * 0.8}px 'Alegreya Sans', sans-serif`
        g.fillText(String(track + 1), a / 2, b * 0.54)
      })
      kit.surface({ color: '#1c2a30', rough: 0.5 }, block(0.07, 0.86, 0.86, x, y, n))
      // Looks along the platform, so that people who walk there can read it.
      const wide = 2.9
      for (const s of [1, -1]) plan.next.push({ platform: track + 1, plane: new THREE.PlaneGeometry(wide, 0.72).translate(0, 0, 0.09).rotateY((s * PI) / 2).translate(x, y, z) })
      kit.surface({ color: '#141b1f', rough: 0.5 }, block(0.16, 0.82, wide + 0.1, x, y, z))
      const top = this.under(z)
      for (const s of [-1, 1]) kit.surface(GREEN, block(0.05, top - y, 0.05, x, (top + y) / 2, z + s * 1.1))
    }
  }
  /** Height of the roof above a platform. */
  private under(z: number) {
    const { level } = this.look
    if (z < 0) return 6 + ((z + 8.4) / 7.9) * -1.3
    return level < 3 ? 5 : 7
  }

  /** Slim iron columns with bows at the top. */
  private column(x: number, z: number, high: number, arms: number[], long = 1.4) {
    const { kit } = this
    const line = [[0, 0], [0.26, 0], [0.26, 0.5], [0.2, 0.56], [0.17, 0.75], [0.11, 0.85], [0.095, high - 0.75], [0.15, high - 0.68], [0.12, high - 0.6], [0.2, high - 0.45], [0.2, high - 0.4], [0.1, high - 0.38], [0.1, high]].map(([a, b]) => new THREE.Vector2(a, b))
    kit.surface(GREEN, new THREE.LatheGeometry(line, 12).translate(x, 0, z))
    kit.surface(GOLD, new THREE.TorusGeometry(0.135, 0.025, 6, 14).rotateX(PI / 2).translate(x, high - 0.64, z))
    for (const a of arms) {
      const [dx, dz] = [Math.cos(a), Math.sin(a)]
      const bow = Array.from({ length: 7 }, (_, i): Spot3 => {
        const t = (i / 6) * (PI / 2)
        return [x + dx * long * (1 - Math.cos(t)), high - long + long * Math.sin(t) - 0.02, z + dz * long * (1 - Math.cos(t))]
      })
      bow.slice(1).forEach((p, i) => kit.surface(GREEN, bar(bow[i], p, 0.05, 0.08)))
    }
    this.shade.spot(x, 0, z, 1.1)
  }

  /** A sloping roof of iron on slim columns, with a cut wooden edge. */
  private canopy(back: number, front: number, high: number, low: number, from: number, to: number) {
    const { kit } = this
    const [long, mid, side] = [to - from, (from + to) / 2, Math.sign(front - back)]
    const deep = Math.hypot(front - back, high - low)
    const lean = Math.atan2(high - low, Math.abs(front - back))
    const g = new THREE.PlaneGeometry(long, deep).rotateX(-PI / 2)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * long, uv.getY(i) * deep)
    kit.surface(ROOF, g.rotateX(side * lean).translate(mid, (high + low) / 2, (back + front) / 2))
    // Cut boards along the edge
    const teeth: Point[] = [[from, 0]]
    for (let x = from; x < to - 0.01; x += 0.4) teeth.push([x, -0.3], [x + 0.2, -0.46])
    teeth.push([to, -0.3], [to, 0])
    kit.surface({ ...CREAM, casts: false }, new THREE.ShapeGeometry(shape(teeth)).translate(0, low + 0.02, front))
    for (let x = from + 3; x < to; x += 8) {
      const z = front - side * 1.9
      const y = low + (1.9 / Math.abs(front - back)) * (high - low)
      kit.surface(GREEN, bar([x, high - 0.09, back], [x, low - 0.09, front], 0.09, 0.16))
      this.column(x, z, y - 0.12, [side * (PI / 2), -side * (PI / 2)], 1.3)
      if (Math.round((x - from) / 8) % 2 === 0) this.kit.put('hanging_industrial_lamp', x + 4, y - 0.02, z - side * 1.6, 0, { noShadow: true, scale: 0.8 })
    }
    for (const t of [0.05, 0.35, 0.65, 0.95]) kit.surface(GREEN, block(long, 0.08, 0.08, mid, high + (low - high) * t - 0.04, back + (front - back) * t))
  }

  private canopies() {
    const { look, long } = this
    this.canopy(-8.4, -0.5, 6, 4.7, -49, 49)
    // Over the second platform the roof is short at first, and longer on the next level.
    const [from, to] = look.level === 1 ? [-24, 24] : [-long / 2 + 6, 42]
    const b = this.slabs[1]
    if (look.level === 1) this.canopy(b.to - 0.2, b.from + 0.4, 5.6, 4.6, from, to)
    else {
      const mid = (b.from + b.to) / 2
      this.canopy(mid, b.from + 0.4, 5.7, 4.7, from, to)
      this.canopy(mid, b.to - 0.4, 5.7, 4.7, from, to)
    }
  }

  private railing(a: Point, b: Point, y: number, glass = true) {
    const { kit } = this
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [mx, mz, turn] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0])]
    if (glass) kit.surface(GLASS, new THREE.PlaneGeometry(long, 0.95).rotateY(turn).translate(mx, y + 0.55, mz))
    kit.surface(STEEL, block(long, 0.06, 0.09).rotateY(turn).translate(mx, y + 1.08, mz))
    const posts = Math.max(1, Math.round(long / 1.8))
    for (let i = 0; i <= posts; i++) kit.surface(STEEL, block(0.05, 1.06, 0.05, a[0] + ((b[0] - a[0]) * i) / posts, y + 0.53, a[1] + ((b[1] - a[1]) * i) / posts))
  }

  private footbridge() {
    const { kit, slabs, long } = this
    const x = long / 2 - 8
    const y = FLOORS[1]
    const [from, to] = [-6.2, slabs.at(-1)!.to - (slabs.at(-1)!.to - slabs.at(-1)!.from < 8 ? 2.6 : 3)]
    const deep = to - from
    kit.surface({ ...PAVING, color: '#d8cdbd' }, block(3.4, 0.24, deep, x, y - 0.12, (from + to) / 2))
    for (const s of [-1, 1]) {
      const px = x + s * 1.7
      // Side frames of steel with crosses
      kit.surface(GREEN, block(0.2, 0.3, deep, px, y - 0.16, (from + to) / 2), block(0.14, 0.14, deep, px, y + 2.5, (from + to) / 2))
      const parts = Math.round(deep / 2.4)
      for (let i = 0; i < parts; i++) {
        const [a, b] = [from + (deep * i) / parts, from + (deep * (i + 1)) / parts]
        const open = s < 0 && slabs.some((p) => Math.abs((p.from + p.to) / 2 - (a + b) / 2) < 1.9 || (p.from < 0 && Math.abs((a + b) / 2 + 4.6) < 1.8))
        kit.surface(GREEN, block(0.1, 2.6, 0.1, px, y + 1.2, a))
        if (!open) kit.surface(GREEN, bar([px, y, a], [px, y + 1.15, b], 0.05), bar([px, y + 1.15, a], [px, y, b], 0.05), block(0.09, 0.07, b - a, px, y + 1.15, (a + b) / 2))
      }
    }
    kit.surface(ROOF, new THREE.PlaneGeometry(deep, 4.4).rotateX(-PI / 2).rotateY(PI / 2).translate(x, y + 2.64, (from + to) / 2))
    // Stairs down to each platform
    for (const s of slabs) {
      const z = s.from < 0 ? -4.6 : s.to - s.from < 8 ? (s.from + s.to) / 2 + 0.2 : (s.from + s.to) / 2
      const steps = 36
      const run = 11
      for (let i = 0; i < steps; i++) kit.surface({ ...PAVING, color: '#d8cdbd' }, block(run / steps + 0.03, 0.07, 2.5, x - 1.7 - (run * (i + 0.5)) / steps, y - (y * (i + 0.5)) / steps, z))
      for (const q of [-1.3, 1.3]) {
        kit.surface(GREEN, bar([x - 1.7, y - 0.12, z + q], [x - 1.7 - run, -0.12, z + q], 0.1, 0.36), bar([x - 1.7, y + 1, z + q], [x - 1.7 - run, 1, z + q], 0.06))
        for (let i = 0; i <= 8; i++) kit.surface(GREEN, block(0.05, 1.05, 0.05, x - 1.7 - (run * i) / 8, y - (y * i) / 8 + 0.5, z + q))
      }
      for (const q of [-1.3, 1.3]) for (const t of [0.05, 0.5]) kit.surface(GREEN, block(0.2, y * (1 - t), 0.2, x - 1.7 - run * t, (y * (1 - t)) / 2, z + q))
      this.shade.spot(x - 5, 0, z, 9, 3.4)
    }
    this.words.sign('Way over the tracks', 3.4, 0.5, x - 12.6, 3.4, -4.6, PI / 2)
    this.kit.put('security_camera_01', x - 1.4, y + 2.3, from + 1, -PI / 2, { noShadow: true, scale: 1.3 })
  }

  /** One roof over all tracks, on steel frames, with glass along the top. */
  private gable() {
    const { kit, long } = this
    const [a, b] = [-8.4, this.edge + 0.2]
    const top = 17.5
    const [left, right] = [12, 9]
    const mid = 11
    const slope = (z: number) => (z < mid ? left + ((z - a) / (mid - a)) * (top - left) : right + ((b - z) / (b - mid)) * (top - right))
    const plane = (z0: number, z1: number, cover: Cover) => {
      const [y0, y1] = [slope(z0), slope(z1)]
      const deep = Math.hypot(z1 - z0, y1 - y0)
      const g = new THREE.PlaneGeometry(long, deep).rotateX(-PI / 2)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * long, uv.getY(i) * deep)
      kit.surface(cover, g.rotateX(-Math.atan2(y1 - y0, z1 - z0)).translate(0, (y0 + y1) / 2 + 0.2, (z0 + z1) / 2))
    }
    plane(a, 2.4, ROOF)
    plane(2.4, mid, PANES)
    plane(mid, 19.6, PANES)
    plane(19.6, b, ROOF)
    for (let x = -long / 2; x <= long / 2 + 0.1; x += 12) {
      const beam = (p: Point, q: Point, w: number) => kit.surface(GREEN, bar([x, p[1], p[0]], [x, q[1], q[0]], w, w * 1.3))
      beam([a, left], [mid, top], 0.2)
      beam([mid, top], [b, right], 0.2)
      const low = (z: number) => Math.min(slope(z) - 0.2, 10.2 + 1.5 * (1 - Math.abs(z - mid) / (b - mid)))
      const stops = [a, -2, 4.5, mid, 17.5, 24, b]
      stops.slice(1).forEach((z, i) => {
        const p = stops[i]
        beam([p, i ? low(p) : slope(p) - 0.9], [z, z === b ? slope(b) - 0.4 : low(z)], 0.11)
        beam([z, slope(z)], [z, z === b ? slope(b) - 0.4 : low(z)], 0.08)
        if (i < 5) beam(i % 2 ? [p, low(p)] : [p, slope(p)], i % 2 ? [z, slope(z)] : [z, low(z)], 0.07)
      })
      // It stands on the wall of the hall, on columns in the middle, and on the last platform.
      if (Math.abs(x) < long / 2 - 1) this.column(x, 12.9, low(12.9), [0, PI], 1.8)
      this.column(x, b - 0.7, right - 0.2, [-PI / 2], 1.8)
    }
    for (const z of [-5, -1, 2.4, 6.7, mid, 15.3, 19.6, 24, 28]) kit.surface(GREEN, block(long, 0.1, 0.12, 0, slope(z) + 0.1, z))
    // Glass at both ends, above the trains
    for (const s of [-1, 1]) {
      kit.surface(PANES, new THREE.ShapeGeometry(shape([[a, 8.4], [b, 8.4], [b, right], [mid, top], [a, left]])).rotateY(-PI / 2).translate((s * long) / 2, 0, 0))
      kit.surface(GREEN, block(0.24, 0.4, b - a, (s * long) / 2, 8.4, (a + b) / 2))
    }
    this.bigLamps(9.6)
  }

  private bigLamps(y: number) {
    for (let x = -this.long / 2 + 12; x < this.long / 2 - 8; x += 24) for (const z of [-3, 12.9, ...(this.look.level > 3 ? [30.8] : [])]) this.kit.put('hanging_industrial_lamp', x + 6, y, z, 0, { noShadow: true, scale: 1.7 })
  }

  /** A great bow of glass over all platforms. */
  private vault() {
    const { kit, long } = this
    const b = this.edge + 2.6
    const mid = 21
    const [r, base, rise] = [b - mid, 7, 19]
    const at = (t: number): Point => [mid - Math.cos(t) * r, base + Math.sin(t) * rise]
    // It starts where the bow meets the wall of the hall.
    const start = Math.acos((mid + 8.4) / r)
    const points = Array.from({ length: 29 }, (_, i) => at(start + ((PI - start) * i) / 28))
    const glass = new THREE.PlaneGeometry(long, 1, 1, 28)
    const [p, uv] = [glass.attributes.position, glass.attributes.uv]
    let way = 0
    points.forEach(([z, y], j) => {
      if (j) way += Math.hypot(z - points[j - 1][0], y - points[j - 1][1])
      for (const i of [0, 1]) {
        p.setXYZ(j * 2 + i, (i - 0.5) * long, y + 0.3, z)
        uv.setXY(j * 2 + i, i * long, way)
      }
    })
    glass.computeVertexNormals()
    kit.surface(PANES, glass)
    for (let x = -long / 2; x <= long / 2 + 0.1; x += long / 16) {
      points.slice(1).forEach((q, i) => {
        const o = points[i]
        kit.surface(GREEN, bar([x, o[1], o[0]], [x, q[1], q[0]], 0.26, 0.42))
        // A thinner bow under the thick one, joined by a zigzag
        const inner = ([z, y]: Point): Spot3 => [x, y - 1.05 + Math.max(0, (y - base) * 0.012), z + (mid - z) * 0.035]
        if (this.rich || i % 2 === 0) kit.surface(GREEN, bar(inner(o), inner(q), 0.09), bar([x, o[1], o[0]], inner(q), 0.06))
      })
      kit.surface(GREEN, block(0.34, base, 0.6, x, base / 2, b))
      kit.surface(BROWN, block(0.9, 1, 1.1, x, 0.1, b))
    }
    for (let i = 2; i < 28; i += 3) kit.surface(GREEN, block(long, 0.13, 0.16, 0, points[i][1] + 0.12, points[i][0]))
    for (const s of [-1, 1]) {
      const low = 8.6
      const front = points.filter(([, y]) => y >= low)
      kit.surface(PANES, new THREE.ShapeGeometry(shape([[front[0][0], low], ...front, [front.at(-1)![0], low]])).rotateY(-PI / 2).translate((s * long) / 2, 0, 0))
      kit.surface(GREEN, block(0.3, 0.55, b + 8.4, (s * long) / 2, low, (b - 8.4) / 2))
      for (const z of [0, 7, 14, mid, 28, 35, 42]) {
        const y = base + Math.sqrt(Math.max(0, 1 - ((z - mid) / r) ** 2)) * rise
        kit.surface(GREEN, block(0.16, y - low, 0.2, (s * long) / 2, (y + low) / 2, z))
      }
    }
    // Low glass wall behind the last platform
    kit.surface(PANES, new THREE.PlaneGeometry(long, base - 1).rotateY(PI).translate(0, 1 + (base - 1) / 2, b - 0.1))
    for (const s of this.slabs.slice(1, 3)) for (let x = -long / 2 + 12; x < long / 2 - 24; x += 14) this.column(x, (s.from + s.to) / 2, 7, [0, PI], 1.6)
    this.bigLamps(9)
  }

  // The hall

  private hall() {
    const { kit, wide, look, words, arches } = this
    const { level } = look
    const high = TALL[level - 1]
    const storeys = level < 3 ? 1 : level - 1
    kit.surface(CHECKS, sheet(wide, HALL.deep, 0, 0.004, HALL.mid))
    kit.surface(BROWN, ...[-1, 1].map((s) => sheet(wide, 0.5, 0, 0.009, HALL.mid + s * (HALL.deep / 2 - 0.55))), ...[-1, 1].map((s) => sheet(0.5, HALL.deep - 1, s * (wide / 2 - 0.55), 0.009, HALL.mid)))

    // Arches to the platforms, and windows to the street
    const doors = arches.map((x): Hole => ({ x, w: 3.7, h: 4.75 }))
    const street = arches.map((x): Hole => (Math.abs(x) < 7 ? { x, w: 3.2, h: 4.6 } : { x, w: 2.7, h: 4, y: 0.95 }))
    const upper = (y: number, h: number, w: number, lift = 0) => arches.map((x): Hole => ({ x, w, h, y: y + lift }))
    for (let s = 1; s < storeys; s++) {
      doors.push(...upper(FLOORS[s], s === 1 ? 4.5 : 4.3, 4.4))
      street.push(...upper(FLOORS[s], s === 1 ? 3.9 : 3.7, 2.7, 0.7))
    }
    facade(kit, STONE, wide, 0, high, doors, (g) => g.translate(0, 0, HALL.front))
    facade(kit, STONE, wide, 0, high, street, (g) => g.translate(0, 0, HALL.back))
    for (const h of street) kit.surface(PANES, pane(h).translate(0, 0, HALL.back))
    for (const x of [-6.8, 0, 6.8]) {
      kit.surface(DARK, block(0.14, 2.7, 0.16, x, 1.35, HALL.back), block(3.2, 0.16, 0.2, x, 2.7, HALL.back), ...[-1, 1].map((s) => block(0.12, 2.7, 0.16, x + s * 1.54, 1.35, HALL.back)))
      kit.surface(GOLD, ...[-1, 1].map((s) => block(0.04, 0.9, 0.06, x + s * 0.16, 1.15, HALL.back + 0.12)))
    }
    for (const s of [-1, 1]) facade(kit, STONE, HALL.deep, 0, high, [], (g) => g.rotateY(PI / 2).translate((s * wide) / 2, 0, HALL.mid))
    // Behind the hall, the wall of the building goes on beside platform 1.
    for (const s of [-1, 1]) {
      const rest = 98 - wide
      if (rest < 4) continue
      const holes = Array.from({ length: Math.floor(rest / 2 / 5.6) }, (_, i) => ({ x: (i - (Math.floor(rest / 2 / 5.6) - 1) / 2) * 5.6, w: 2.2, h: 3.6, y: 1 }))
      facade(kit, STONE, rest / 2, 0, Math.min(high, 7.6), holes, (g) => g.translate(s * (wide / 2 + rest / 4), 0, HALL.front))
      for (const h of holes) kit.surface({ color: '#26343a', rough: 0.1, metal: 0.4 }, pane(h).translate(s * (wide / 2 + rest / 4), 0, HALL.front - 0.1))
    }
    // Half round shades of stone along the walls
    const around: Point[] = [[wide / 2 - 0.3, HALL.back + 0.3], [wide / 2 - 0.3, HALL.front - 0.3], [-wide / 2 + 0.3, HALL.front - 0.3], [-wide / 2 + 0.3, HALL.back + 0.3]]
    const under = level < 3 ? high : FLOORS[1] - 0.45
    kit.surface(CREAM, sweep([[0, under - 0.7], [-0.08, under - 0.66], [-0.1, under - 0.5], [-0.24, under - 0.3], [-0.4, under - 0.12], [-0.4, under]], around, { closed: true, smooth: false }))
    this.railMap(-wide / 2 + 9.4)
    // The roof of the building keeps the sun out.
    kit.surface({ ...GREEN, metal: 0.1 }, block(wide + 1.6, 0.3, HALL.deep + 1.6, 0, high + 0.6, HALL.mid))
    if (wide < 94) kit.surface({ ...GREEN, metal: 0.1 }, ...[-1, 1].map((s) => block(49 - wide / 2, 0.3, HALL.deep, s * (wide / 4 + 24.5), Math.min(high, 7.6) + 0.15, HALL.mid)))

    if (level < 3) {
      coffers(kit, wide, HALL.deep, high - 0.1, HALL.mid, Math.round(wide / 5.3), 3, { ...CREAM, casts: false }, { ...CREAM, color: '#d3c19a' })
      const lights = level === 1 ? [-10.6, 10.6] : [-15.9, 0, 15.9]
      for (const x of lights) kit.put('Chandelier_01', x, high - 0.1, HALL.mid, x, { noShadow: true })
      this.plan.lamps.push(...lights.slice(0, 2).map((x) => ({ at: [x, high - 2.6, HALL.mid] as Spot3, power: 24 })))
    }
    // Gates in the arches, and the big timing board above them
    for (const x of arches) {
      if (Math.abs(x) > 14) continue
      if (Math.abs(x) < 10) this.put('gates', x, 0, HALL.front - 1.1, 0, 3.6, 1.6, { scale: [0.86, 1, 0.8] })
    }
    const by = level < 3 ? 6.15 : 5.05
    this.board(level < 3 ? 7 : 5.4, level < 3 ? 2.1 : 1.5, 0, by, HALL.front - 0.75, PI)
    words.sign('Platforms', 2.6, 0.5, -6.8, 5.35, HALL.front - 0.5, PI)
    words.sign('Platforms', 2.6, 0.5, 6.8, 5.35, HALL.front - 0.5, PI)
    for (const x of [-6.8, 0, 6.8]) words.sign('Way out', 2.1, 0.44, x, 5.15, HALL.back + 0.5, 0, '#1f6b45')
    kit.put('wall_clock', arches.at(-2)!, 5.4, HALL.front - 0.42, PI, { noShadow: true, scale: 1.7 })
    const f = kit.painted(2.7, 1.8, 384, paintFlag, 0, 3)
    f.mesh.position.set(arches[1], level < 3 ? 5.7 : 5.1, HALL.back + 0.42)

    this.ticketOffice(-wide / 2 + 0.4)
    this.shops(wide / 2 - 0.4)
    // Ticket machines stand along the wall to the platforms, between the arches.
    const between = arches.slice(1).map((x) => x - 3.4)
    between.forEach((x, i) => {
      const z = HALL.front - 0.95
      if (i % 2 === 0) for (const s of [-0.75, 0.75]) this.put('ticketmachine', x + s * 0.85, 0, z - 0.1, PI, 0.7, 0.9)
      else {
        this.put(['atm', 'drinks', 'infokiosk'][(i >> 1) % 3], x, 0, z + 0.05, PI, 1.1, 0.8)
        this.put('bin', x + 1.15, 0, z + 0.1, PI, 0.5)
      }
    })
    // Seats in the middle, plants, and bags
    const busy = Math.min(0.75, 0.3 + look.passengers / 6000)
    if (level < 3) {
      for (const x of level === 1 ? [-8.2, 8.2] : [-14, -8, 8, 14]) for (const s of [-1, 1]) for (const p of [-1, 1]) this.bench('hallbench', x + p * 0.98, 0, HALL.mid - 1.5 + s * 0.42, s > 0 ? 0 : PI, busy)
      for (const x of level === 1 ? [-5.6, -10.8, 5.6, 10.8] : [-11, 11, -17, 17]) this.put('plant', x, 0, HALL.mid - 1.5, x, 0.9, 0.9, { scale: 1.35 })
    }
    for (const x of street.filter((h) => h.y === 0.95).map((h) => h.x)) {
      this.bench('hallbench', x, 0, HALL.back + 0.95, 0, busy)
      this.put('plant', x + 1.7, 0, HALL.back + 0.8, x, 0.8, 0.8, { scale: 1.2 })
    }
    this.put('korean_fire_extinguisher_01', 3.4, 0, HALL.back + 0.5, 0, 0.4)
    this.put('WetFloorSign_01', 3.1, 0, HALL.mid + 4.6, 0.5, 0.5)
    for (const [x, z, t] of [[-3.4, -21.2, 0.6], [-2.6, -20.8, -2.2], [3.6, -13.2, 2.6], [12.4, -12.8, 2.9], [-12.6, -12.6, 3.2], [2.2, -22.6, 0.2]]) if (Math.abs(x) < wide / 2 - 6 && !(level > 2 && Math.abs(x) < WELL.x && z > WELL.from && z < WELL.to)) this.person(x, 0, z, t)
    this.put('luggage', -2.9, 0, -21.6, 0.4, 0.9, 0.6, { scale: 0.75 })
    // Travellers cross the hall all day.
    const lanes: Point[][] = [
      [[0, -25.2], ...(level > 2 ? [[-7.4, -23.4], [-7.4, -11.8]] : [[0, -20]]) as Point[], [0, -11], [0, -5], [-18, -4.4], [-30, -4.4], [-18, -4.2], [0, -4.6], [0.3, -11]],
      [[6.8, -25.2], [6.8, -14.4], [6.8, -5.2], [22, -4.2], [36, -4.2], [22, -4.6], [7.1, -5], [7.1, -14]],
      [[-6.8, -25.2], [-6.8, -14.4], [-wide / 2 + 6.2, -14.2], [-6.5, -13.8], [-6.5, -5], [-3, -4], [-6.7, -5], [-6.7, -14]],
      [[wide / 2 - 6, -14.4], [4.5, -13], [-wide / 2 + 7, -12.4], [4.5, -12.6]],
      [[-long(this) / 2 + 8, -2.6], [long(this) / 2 - 24, -2.6], [long(this) / 2 - 24, -2.9], [-long(this) / 2 + 8, -2.9]],
      ...this.slabs.slice(1).map((s): Point[] => {
        const z = s.from + 2.7
        return [[-long(this) / 2 + 10, z], [28, z], [28, z + 0.4], [-long(this) / 2 + 10, z + 0.4]]
      }),
    ]
    const many = Math.round(Math.min(this.rich ? 30 : 16, 7 + look.passengers / 300))
    for (let i = 0; i < many; i++) this.plan.walks.push({ path: lanes[i % lanes.length], y: 0, who: STAND[(i * 3 + 1) % 8], speed: 1.05 + hash(i, 8) * 0.5, start: hash(i * 2.3, 9) })
  }

  /** A big board that hangs from the ceiling and shows the next trains. */
  private board(w: number, h: number, x: number, y: number, z: number, turn: number) {
    this.plan.boards.push(new THREE.PlaneGeometry(w, h).translate(0, 0, 0.1).rotateY(turn).translate(x, y, z))
    this.kit.surface({ color: '#12181b', rough: 0.45, metal: 0.3 }, block(w + 0.2, h + 0.2, 0.18).rotateY(turn).translate(x, y, z))
  }

  /** The lines of the station as a plan on the wall. */
  private railMap(x: number) {
    const { look, words } = this
    words.add('map', 3.4, 2.2, x, 2.5, HALL.front - 0.42, PI, (g, w, h) => {
      g.fillStyle = '#f7f1e1'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#173f52'
      g.fillRect(0, 0, w, h * 0.17)
      g.fillStyle = '#fff'
      g.font = `700 ${h * 0.11}px 'Alegreya Sans', sans-serif`
      g.textBaseline = 'middle'
      g.fillText(`Trains from ${look.name}`, w * 0.04, h * 0.09, w * 0.9)
      const [cx, cy] = [w * 0.3, h * 0.58]
      const colors = ['#c8573d', '#1f7f86', '#d99a1c', '#5b7f3a', '#7a4a8c', '#3d6fa8']
      look.platforms.forEach((name, i) => {
        const y = h * (0.28 + (i * 0.6) / Math.max(1, look.platforms.length - 1 || 1))
        g.strokeStyle = colors[i % 6]
        g.lineWidth = h * 0.03
        g.beginPath()
        g.moveTo(cx, cy)
        g.lineTo(w * 0.46, y)
        g.lineTo(w * 0.62, y)
        g.stroke()
        g.fillStyle = '#fff'
        g.beginPath()
        g.arc(w * 0.62, y, h * 0.03, 0, 7)
        g.fill()
        g.stroke()
        g.fillStyle = '#22333b'
        g.font = `600 ${h * 0.085}px 'Alegreya Sans', sans-serif`
        g.fillText(name, w * 0.66, y, w * 0.32)
      })
      g.fillStyle = '#22333b'
      g.beginPath()
      g.arc(cx, cy, h * 0.055, 0, 7)
      g.fill()
      g.font = `800 ${h * 0.1}px 'Alegreya Sans', sans-serif`
      g.textAlign = 'center'
      g.fillText(look.name, cx, cy + h * 0.13, w * 0.5)
      g.textAlign = 'left'
    }, 330)
    this.kit.surface(DARK, block(3.6, 2.4, 0.08, x, 2.5, HALL.front - 0.38))
  }

  /** Wooden counters with glass, and people who sell tickets behind them. */
  private ticketOffice(x: number) {
    const { kit, words } = this
    const c = corner(kit, x, 0, HALL.mid, PI / 2)
    // p runs along the wall, q into the hall.
    const [w, q] = [12.6, 3]
    c.build(WOOD, block(w, 1.06, 0.6, 0, 0.53, q))
    c.build(DARK, block(w + 0.1, 0.14, 0.64, 0, 0.07, q), block(w + 0.3, 0.16, 0.9, 0, 3.05, q), ...Array.from({ length: 5 }, (_, i) => block(0.16, 3, 0.7, -w / 2 + (i * w) / 4, 1.5, q)))
    c.build(MARBLE, block(w + 0.1, 0.07, 0.86, 0, 1.09, q))
    c.build(WOOD, ...[0, 1, 2, 3].flatMap((i) => [-0.72, 0.72].map((s) => block(1.2, 0.68, 0.05, -w / 2 + ((i + 0.5) * w) / 4 + s, 0.58, q + 0.31))))
    c.build(GLASS, ...[0, 1, 2, 3].flatMap((i) => [-1, 1].map((s) => new THREE.PlaneGeometry(1.15, 1.8).translate(-w / 2 + ((i + 0.5) * w) / 4 + s * 0.92, 2.05, q))))
    c.build(GOLD, block(w, 0.05, 0.05, 0, 2.95, q + 0.4))
    c.build(LAMP, block(w - 0.4, 0.05, 0.3, 0, 2.93, q - 0.5))
    c.build(CREAM, ...[-1, 1].map((s) => block(0.14, 3.1, q, (s * w) / 2, 1.55, q / 2)))
    const [sx, sz] = c.at(0, q + 0.5)
    words.sign('Tickets', 4.2, 0.72, sx, 3.55, sz, PI / 2)
    for (let i = 0; i < 4; i++) {
      const p = -w / 2 + ((i + 0.5) * w) / 4
      const [nx, nz] = c.at(p, q + 0.42)
      words.sign(String(i + 1), 0.42, 0.42, nx, 2.68, nz, PI / 2, '#f0b32e', '#1c2a30')
      c.put(i % 2 ? 'clerk2' : 'clerk1', p + 0.1, 0, q - 0.95, 0, { noShadow: true })
      c.put('till', p + 0.75, 1.13, q - 0.08, PI)
      // People in line
      const line = [2, 1, 3, 0][i]
      for (let k = 0; k < line; k++) {
        const [a, b] = c.at(p + (hash(i, k) - 0.5) * 0.4, q + 1.15 + k * 0.95)
        this.person(a, 0, b, PI / 2 + PI + (hash(k, i) - 0.5) * 0.5)
      }
    }
    c.put('wooden_display_shelves_01', -3, 0, 0.5, -PI / 2)
    c.put('wooden_display_shelves_01', 3, 0, 0.5, -PI / 2)
    c.put('cabinet', 0, 0, 0.5)
    // Brass posts with a rope keep the lines in order.
    for (const p of [-w / 4, 0, w / 4]) {
      const posts = [1.1, 2.8].map((k) => c.at(p, q + k))
      for (const [a, b] of posts) kit.surface(GOLD, new THREE.CylinderGeometry(0.03, 0.03, 0.98, 10).translate(a, 0.49, b), new THREE.CylinderGeometry(0.17, 0.19, 0.04, 16).translate(a, 0.02, b), new THREE.SphereGeometry(0.055, 12, 8).translate(a, 1, b))
      const rope = Array.from({ length: 9 }, (_, i): Spot3 => [posts[0][0] + ((posts[1][0] - posts[0][0]) * i) / 8, 0.9 - Math.sin((i / 8) * PI) * 0.22, posts[0][1] + ((posts[1][1] - posts[0][1]) * i) / 8])
      rope.slice(1).forEach((r, i) => kit.surface({ map: 'velvet', color: '#7d1f2a', metres: 0.5, rough: 1 }, bar(rope[i], r, 0.05)))
    }
  }

  /** A café and a shop for books and news at the other end. */
  private shops(x: number) {
    const { kit, words } = this
    const c = corner(kit, x, 0, HALL.mid, -PI / 2)
    const [w, q] = [13.6, 4.2]
    c.build(CREAM, block(0.2, 3.2, q, 0, 1.6, q / 2), ...[-1, 1].map((s) => block(0.24, 3.2, q, (s * w) / 2, 1.6, q / 2)))
    c.build(DARK, block(w + 0.3, 0.8, 0.24, 0, 3.4, q), block(w + 0.5, 0.1, 0.5, 0, 3.84, q), block(w + 0.3, 0.12, q, 0, 3.05, q / 2))
    c.build(LAMP, ...[-1, 1].map((s) => block(w / 2 - 1.4, 0.04, 0.24, (s * w) / 4, 2.98, q / 2 + 0.4)))
    const name = (text: string, p: number, back: string) => words.sign(text, 4.4, 0.62, c.at(p, q + 0.2)[0], 3.4, c.at(p, q + 0.2)[1], -PI / 2, back, '#fff6df')
    name('Café', -w / 4, '#7a2f24')
    name('Books and news', w / 4, '#1f5d57')
    // Café
    const k = -w / 4
    c.build(WOOD, block(5.2, 1, 0.7, k, 0.5, q - 1.1))
    c.build(MARBLE, block(5.4, 0.06, 0.86, k, 1.03, q - 1.1))
    c.put('bakery', k + 1.5, 0.96, q - 1.1, 0, { scale: [1, 0.8, 0.7] })
    c.put('till', k - 0.3, 1.06, q - 1.15, 0)
    c.put('clerk1', k - 0.2, 0, q - 2)
    c.put('CoffeeCart_01', k - 1.4, 0, 0.75)
    c.build(DARK, block(2.6, 0.06, 0.4, k + 1.4, 1.5, 0.45), block(2.6, 0.06, 0.4, k + 1.4, 2, 0.45))
    for (let i = 0; i < 6; i++) c.put('brass_vase_01', k + 0.4 + i * 0.4, i % 2 ? 1.53 : 2.03, 0.45, i, { scale: 0.5, noShadow: true })
    const [mx, mz] = c.at(k, 0.2)
    words.list_('Fresh today', [['Chai', '2'], ['Coffee', '3'], ['Samosa', '2'], ['Bun and butter', '2'], ['Juice', '3']], 2.4, 1.1, mx, 2.45, mz, -PI / 2)
    c.put('standing_chalkboard_01', k - 2.6, 0, q + 0.8, 0.3)
    for (const [p, more] of [[k - 1.3, 0.2], [k + 1.7, -0.4]]) {
      const [a, b] = c.at(p, q + 1.6)
      this.put('outdoor_table_chair_set_01', a, 0, b, more, 1.2, 1.9)
    }
    const [ga, gb] = c.at(k - 0.3, q - 0.2)
    this.person(ga, 0, gb, PI / 2)
    // Books and news
    const n = w / 4
    for (const p of [-2.1, 0.1, 2.3]) c.put('shelf', n + p - 0.05, 0, 0.45, PI)
    for (const p of [-1.7, -0.6, 0.5, 1.6]) c.put('magazines', n + p, 0, q - 0.25, -PI / 2)
    c.build(WOOD, block(0.7, 1, 1.9, n + 2.7, 0.5, q - 1.6))
    c.put('till', n + 2.7, 1.01, q - 1.6, -PI / 2)
    c.put('clerk2', n + 2, 0, q - 2.2, PI / 3)
    for (let i = 0; i < 24; i++) c.put('books', n - 2.75 + (i % 8) * 0.76, 0.62 + Math.floor(i / 8) * 0.42, 0.62, 0, { scale: 0.95, noShadow: true })
  }

  // Upper floors, from level 3 on

  private upstairs() {
    const { kit, wide, look, words, arches } = this
    const top = look.level === 4 ? 2 : 1
    const high = TALL[look.level - 1]
    const [a, b] = [HALL.back + 0.3, HALL.front - 0.3]
    for (let s = 1; s <= top; s++) {
      const y = FLOORS[s]
      const parts: [number, number, number, number][] = [
        [-wide / 2, -WELL.x, a, b], [WELL.x, wide / 2, a, b], [-WELL.x, WELL.x, a, WELL.from], [-WELL.x, WELL.x, WELL.to, b],
      ]
      for (const [x0, x1, z0, z1] of parts) {
        kit.surface(SLABS, sheet(x1 - x0, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2))
        kit.surface(CREAM, block(x1 - x0, 0.44, z1 - z0, (x0 + x1) / 2, y - 0.23, (z0 + z1) / 2))
      }
      // Beams under the floor
      for (let x = -wide / 2 + 3.4; x < wide / 2; x += 6.8) if (Math.abs(x) > WELL.x) kit.surface(CREAM, block(0.5, 0.35, HALL.deep - 0.6, x, y - 0.62, HALL.mid))
      kit.surface(BROWN, ...[[WELL.from, 1], [WELL.to, 1]].map(([z]) => block(WELL.x * 2 + 0.3, 0.5, 0.16, 0, y - 0.24, z)), ...[-1, 1].map((k) => block(0.16, 0.5, WELL.to - WELL.from, k * WELL.x, y - 0.24, (WELL.from + WELL.to) / 2)))
      this.railing([-WELL.x, WELL.from], [WELL.x, WELL.from], y)
      this.railing([-WELL.x, WELL.to], [WELL.x, WELL.to], y)
      this.railing([WELL.x, WELL.from], [WELL.x, WELL.to], y)
      this.railing([-WELL.x, WELL.from], [-WELL.x, -20.5], y)
      this.railing([-WELL.x, -14.2], [-WELL.x, WELL.to], y)
      // Glass in the arches above the platforms
      for (const x of arches) this.railing([x - 2.15, HALL.front], [x + 2.15, HALL.front], y)
      this.escalators(FLOORS[s - 1], y)
    }
    // Columns carry the floors.
    for (let s = 0; s <= top; s++) {
      const [y, h] = [FLOORS[s], (s < top ? FLOORS[s + 1] - 0.45 : high - 0.1) - FLOORS[s]]
      for (let x = 10.2; x < wide / 2 - 5; x += 6.8) for (const k of [-1, 1]) for (const z of [WELL.from - 0.2, WELL.to + 0.2]) {
        kit.put('column_a', k * x, y, z, 0, { cover: MARBLE, scale: [0.8, h / 5, 0.8] })
        this.shade.spot(k * x, y, z, 1.6)
      }
    }
    coffers(kit, wide, HALL.deep, high - 0.1, HALL.mid, Math.round(wide / 5.3), 3, { ...CREAM, casts: false }, { ...CREAM, color: '#d3c19a' }, [16, 6])
    for (const x of [-wide / 4 - 3, wide / 4 + 3]) kit.put('Chandelier_01', x, high - 0.1, HALL.mid, x, { noShadow: true })
    this.plan.lamps.push({ at: [-wide / 4 - 3, FLOORS[1] - 1.4, HALL.mid], power: 20 }, { at: [wide / 4 + 3, FLOORS[1] - 1.4, HALL.mid], power: 20 }, { at: [0, high - 2.4, HALL.mid], power: 20 })
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) kit.surface(LAMP, block(3.4, 0.05, 0.3, s * (13.6 + i * 6.8), FLOORS[1] - 0.47, HALL.mid))

    // Benches on the ground floor
    const busy = Math.min(0.8, 0.35 + look.passengers / 8000)
    for (const x of [-20, -14.5, 14.5, 20]) if (Math.abs(x) < wide / 2 - 9) for (const s of [-1, 1]) for (const p of [-1, 1]) this.bench('hallbench', x + p * 0.98, 0, HALL.mid + s * 0.42, s > 0 ? 0 : PI, busy)
    words.sign('Waiting hall, food court', 3.6, 0.38, -6.4, 3.3, -19.4, PI / 2)

    this.waitingHall(FLOORS[1], busy)
    this.foodCourt(FLOORS[1])
    if (top > 1) this.lounge(FLOORS[2])
    const w = wide / 2
    this.plan.walks.push(
      ...[0.1, 0.5, 0.8].map((start, i) => ({ path: [[-w + 8, -11], [w - 9, -11], [w - 9, -11.4], [-w + 8, -11.4]] as Point[], y: FLOORS[1], who: 1 + ((i * 2) % TRAVELLERS), speed: 1.1 + i * 0.12, start })),
      ...(top > 1 ? [0.2, 0.6].map((start, i) => ({ path: [[-w + 8, -11], [w - 9, -11], [w - 9, -11.4], [-w + 8, -11.4]] as Point[], y: FLOORS[2], who: 2 + i * 3, speed: 1.15, start })) : []),
    )
  }

  /** Two escalators with a landing half way. */
  private escalators(from: number, to: number) {
    const { kit } = this
    const half = (to - from) / 2
    // The model climbs 3.05 metres to the right, and its lower end lies 0.55 metres deep in the floor.
    const tall = half / 3.05
    const [x, back, front] = [-1.2, -19.4, -15.6]
    kit.put('escalator', x, from - 0.55 * tall, back, 0, { scale: [1, tall, 1] })
    kit.put('escalator', x, from + half - 0.55 * tall, front, PI, { scale: [1, tall, 1] })
    const [x0, x1] = [x + 4.5, WELL.x - 0.4]
    kit.surface(TERRAZZO, sheet(x1 - x0, front - back + 2.4, (x0 + x1) / 2, from + half, (front + back) / 2))
    kit.surface(CREAM, block(x1 - x0, 0.3, front - back + 2.4, (x0 + x1) / 2, from + half - 0.16, (front + back) / 2))
    kit.surface(CREAM, ...[-1, 1].map((s) => block(0.4, from + half, 0.4, x1 - 0.4, (from + half) / 2, (front + back) / 2 + s * 2.6)))
    this.railing([x1, back - 1.2], [x1, front + 1.2], from + half)
    this.railing([x0, back - 1.2], [x1, back - 1.2], from + half)
    this.railing([x0, front + 1.2], [x1, front + 1.2], from + half)
    // From the top a short floor leads to the hall.
    const end = x - 4.5
    kit.surface(SLABS, sheet(end + WELL.x, 6.3, (end - WELL.x) / 2, to, (front + back) / 2 + 0.15))
    kit.surface(CREAM, block(end + WELL.x, 0.44, 6.3, (end - WELL.x) / 2, to - 0.23, (front + back) / 2 + 0.15))
    this.railing([-WELL.x, -20.5], [end, -20.5], to)
    this.railing([end, -20.5], [end, front - 1.2], to)
    this.railing([-WELL.x, -14.2], [end, -14.2], to)
    this.shade.spot(x, from, back, 11, 2.6)
    this.shade.spot(x, from, front, 11, 2.6)
  }

  private waitingHall(y: number, busy: number) {
    const { kit, wide, words } = this
    const left = -wide / 2
    words.sign('Waiting hall', 3.6, 0.6, -WELL.x - 3.6, y + 3.7, -11.4, PI / 2)
    this.board(4.8, 2.1, left + 0.55, y + 2.9, HALL.mid, PI / 2)
    for (let x = left + 5; x < -WELL.x - 2.4; x += 3.4) {
      for (const z of [-20.6, -18.6, -15.8, -13.8]) this.bench('hallbench', x, y, z, z < HALL.mid ? 0 : PI, busy)
    }
    for (const z of [-22.6, -17.2, -11.6]) this.put('plant', left + 1.3, y, z, z, 0.9, 0.9, { scale: 1.5 })
    this.put('drinks', left + 2.6, y, HALL.back + 0.75, 0, 1.2, 0.6)
    this.put('snacks', left + 4.2, y, HALL.back + 0.95, 0, 1)
    this.put('infokiosk', -WELL.x - 1.6, y, -12, PI / 2, 1)
    kit.put('wall_clock', left + 0.42, y + 4.5, HALL.mid, PI / 2, { scale: 1.8, noShadow: true })
    for (const x of [left + 9, left + 16]) if (x < -WELL.x) this.put('luggage', x, y, -17.2, x, 1)
    for (const x of [-12, -18, left + 7]) this.person(x, y, -9.7, 0.2)
    kit.put('lift', left + 1.6, 0, -11, PI / 2)
    kit.put('lift', left + 1.6, y, -11, PI / 2)
  }

  private foodCourt(y: number) {
    const { kit, wide, words, rich } = this
    const right = wide / 2
    words.sign('Food court', 3.4, 0.6, WELL.x + 3.6, y + 3.7, -11.4, PI / 2, '#7a2f24')
    // Two counters along the end wall, each with its menu
    for (const [z, name, menu] of [
      [-21.6, 'Dhaba', [['Dal and rice', '6'], ['Biryani', '8'], ['Paratha', '3'], ['Lassi', '3']]],
      [-13.6, 'Grill', [['Kebab roll', '6'], ['Fried fish', '7'], ['Chips', '3'], ['Lemonade', '2']]],
    ] as [number, string, [string, string][]][]) {
      kit.put('diner', right - 2.9, y, z, -PI / 2)
      this.shade.spot(right - 2.9, y, z, 3.6, 5.6)
      kit.put('clerk1', right - 1.7, y, z + 0.5, -PI / 2, { noShadow: true })
      kit.put('till', right - 3.2, y + 0.98, z + 1.2, PI / 2, { noShadow: true })
      words.list_(name, menu, 2.7, 1.5, right - 0.42, y + 2.7, z, -PI / 2)
    }
    this.put('CoffeeCart_01', right - 1.3, y, -17.6, -PI / 2, 2, 1.1)
    const tables: Point[] = []
    for (let x = WELL.x + 3; x < right - 6.4; x += 3.6) for (const z of [-20.4, -17.2, -14]) tables.push([x, z])
    tables.forEach(([x, z], i) => {
      const turn = i % 2 ? 0.25 : -0.2
      this.put('outdoor_table_chair_set_01', x, y, z, turn, 1.2, 2)
      if (!rich && i % 2) return
      for (const s of [-1, 1]) if (hash(i * 3, s + 4) < 0.6) kit.put(SIT[this.crowd++ % SIT.length], x + Math.sin(turn) * s * 0.62, y, z + Math.cos(turn) * s * 0.62, turn + (s > 0 ? PI : 0))
    })
    this.put('bin', right - 5.2, y, HALL.back + 0.8, 0, 0.6)
    this.put('bin', right - 4.4, y, HALL.back + 0.8, 0, 0.6)
    for (const [x, z] of [[WELL.x + 1.2, -23.4], [right - 1.4, HALL.back + 1]]) this.put('plant', x, y, z, x, 0.9, 0.9, { scale: 1.5 })
    for (const [x, z] of [[right - 5.4, -20.8], [right - 5.6, -13], [WELL.x + 5, -9.7]]) this.person(x, y, z, PI / 2)
  }

  private lounge(y: number) {
    const { kit, wide, words } = this
    const w = wide / 2
    words.sign('Lounge', 2.6, 0.6, -WELL.x - 3.6, y + 3.5, -11.4, PI / 2, '#5b3a6b')
    words.sign('Shops', 2.6, 0.6, WELL.x + 3.6, y + 3.5, -11.4, PI / 2, '#1f5d57')
    for (let x = -w + 6; x < -WELL.x - 3; x += 6.6) {
      for (const z of [-21.4, -15.6]) {
        kit.surface({ map: 'pattern', color: '#f07a88', metres: 1.4, rough: 1 }, sheet(5, 4, x, y + 0.008, z))
        this.put('CoffeeTable_01', x, y, z, 0, 1.4, 1)
        this.put('sofa_02', x, y, z - 1.5, 0, 1.9, 0.9)
        this.put('ArmChair_01', x - 1.7, y, z + 0.2, PI / 2, 0.9)
        this.put('ArmChair_01', x + 1.7, y, z + 0.2, -PI / 2, 0.9)
        if (hash(x, z) < 0.7) kit.put(hash(x, z) < 0.35 ? 'traveller2_sits' : 'member3', x - 0.4, y, z - 1.4, 0)
      }
      this.put('plant', x + 3.2, y, -18.4, x, 0.9, 0.9, { scale: 1.5 })
    }
    for (let x = WELL.x + 4; x < w - 3; x += 5) {
      for (const p of [-1.1, 1.1]) this.put('shelf', x + p, y, HALL.back + 0.75, PI, 2.1, 0.7)
      for (let i = 0; i < 10; i++) kit.put('books', x - 1.8 + (i % 5) * 0.86, y + 0.62 + (i % 2) * 0.42, HALL.back + 0.95, 0, { scale: 0.8, noShadow: true })
      this.put('magazines', x, y, -17, 0.4, 0.9)
      this.put('wooden_display_shelves_01', x + 1.8, y, -17, 0, 0.6, 1.2)
      this.person(x - 1.2, y, -20, 2.8)
    }
    for (const x of [-20.4, 0, 20.4]) this.person(x, y, -9.6, 0.1)
  }

  // Around the station

  private city() {
    const { kit, look, long } = this
    const ground: Cover = { map: 'ballast', color: '#70804a', metres: 9, rough: 1 }
    const z = this.edge
    kit.surface({ map: 'ballast', color: '#8d877c', metres: 5, rough: 1 }, sheet(700, 40, 0, RAIL - 0.2, -46))
    kit.surface(ground, sheet(700, 300, 0, RAIL - 0.25, z + 152), sheet(700, 26, 0, RAIL - 0.21, -14), sheet(700, 240, 0, RAIL - 0.25, -186))
    for (const s of [-1, 1]) kit.surface(ground, sheet(290, 40, s * (long / 2 + 151), RAIL - 0.21, -26))
    const { people } = look
    const kinds = people < 9000 ? ['house_a', 'house_b', 'house_c'] : people < 70_000 ? ['apt_low_b', 'office_a', 'house_b'] : ['apt_low_b', 'office_a', 'office_c', 'apt_high_b']
    const step = people < 9000 ? 24 : 58
    const lines = [{ z: z + (people < 9000 ? 26 : 48), turn: PI }, { z: z + (people < 9000 ? 58 : 118), turn: PI }, { z: people < 9000 ? -58 : -78, turn: 0 }]
    lines.forEach(({ z: at, turn }, n) => {
      for (let i = -4; i <= 4; i++) {
        const kind = kinds[Math.floor(hash(i * 4.7, n * 3.3 + look.name.length) * kinds.length)]
        kit.put(`models/${kind}`, i * step + (hash(i, n) - 0.5) * 9, RAIL - 0.2, at + (hash(i, n + 4) - 0.5) * 8, turn, { noShadow: true })
      }
    })
    for (let i = 0; i < (this.rich ? 22 : 12); i++) {
      const side = i % 3 ? 1 : -1
      kit.put('models/maple', (hash(i, 1) - 0.5) * 220, RAIL - 0.2, side > 0 ? z + 9 + hash(i, 2) * 8 : -34 - hash(i, 2) * 8, i, { noShadow: true, scale: 0.8 + hash(i, 3) * 0.5 })
    }
  }

  private stands() {
    const { look, wide, long, slabs, plan } = this
    const { level } = look
    const w = wide / 2
    const eye = 1.68
    const add = (name: string, floor: number, at: Spot3, to: Spot3) => plan.spots.push({ name, floor, at, look: to })
    add('Ticket hall', 0, level > 2 ? [-8.6, eye + 0.2, -25.3] : [5, 1.9, -25], level > 2 ? [4, 3.4, -12.6] : [-5.5, 3.2, -9])
    add('Tickets', 0, [-w + 10.4, eye, -19.6], [-w + 1, 1.7, -16.6])
    add('Shops', 0, [w - 11, eye, -14.4], [w - 1, 1.75, -17.6])
    slabs.forEach((s, n) => {
      const name = s.tracks.length > 1 ? `Platforms ${s.tracks[0] + 1} and ${s.tracks[1] + 1}` : `Platform ${s.tracks[0] + 1}`
      if (!n) add(name, 0, [-27, eye + 0.1, -4.6], [6, 1.9, 1.6])
      else add(name, 0, [27, eye + 0.1, s.from + 2.2], [-14, 1.9, s.from - 1.4])
    })
    if (level > 2) {
      add('Waiting hall', 1, [-WELL.x - 1.4, FLOORS[1] + 1.8, -21.4], [-w + 3, FLOORS[1] + 1.4, -15])
      add('Food court', 1, [w - 14.4, FLOORS[1] + 1.8, -12.9], [w - 2, FLOORS[1] + 1.1, -18.2])
      add('Above the trains', 1, [6.8, FLOORS[1] + 1.75, -8.5], [24, 5, 15])
    }
    if (level > 1) add('On the bridge', level > 2 ? 1 : 0, [long / 2 - 9.4, FLOORS[1] + 1.7, 4.4], [-30, -1.5, 8])
    if (level > 3) {
      add('Lounge', 2, [-WELL.x - 1.6, FLOORS[2] + 1.8, -13.6], [-w + 7, FLOORS[2] + 0.6, -19])
      add('Under the glass roof', 2, [-6.8, FLOORS[2] + 1.75, -8.5], [22, 7.6, 24])
    }
  }
}
const long = (s: { plan: StationPlan }) => s.plan.long
