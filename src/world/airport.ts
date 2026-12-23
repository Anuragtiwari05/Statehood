import * as THREE from 'three'
import { hash } from '../game/noise'
import { gatesOf, jetBridge, pierOf, RUNWAYS, SECOND, stairs } from './airportBody'
import { Builder } from './built'
import { bar, block, sheet, type Cover, type Point, type RoomKit, type Spot3 } from './roomKit'
import { LINE } from './taxi'
import { corner, Shade, SIT, STAND, Words, type StationPlan } from './station'

// The same place as outside: x runs along the runway, z goes from the runway to the street.
// The planes stand at z < 28. The gates are behind the glass at z = 30, the check-in hall is at z = 54 to 79.

const PI = Math.PI
const WHITE: Cover = { map: 'plaster', color: '#fbfaf5', metres: 7, rough: 0.85, bump: 0.15, casts: true }
const CEILING: Cover = { color: '#eceeea', rough: 0.95, casts: true }
const PALE: Cover = { map: 'plaster', color: '#dfe4e4', metres: 3, rough: 0.8, bump: 0.15 }
const FLOOR: Cover = { map: 'marble', color: '#c3cbd2', metres: 4.8, rough: 0.2, bump: 0.08 }
const MARBLE: Cover = { map: 'marble', color: '#e6e2da', metres: 2.4, rough: 0.22, bump: 0.12 }
const CARPET: Cover = { map: 'pattern', color: '#86b2c9', metres: 1.5, rough: 1, bump: 0.8 }
const WARM: Cover = { map: 'pattern', color: '#d08a70', metres: 1.5, rough: 1, bump: 0.8 }
const SLATS: Cover = { map: 'teak', color: '#c9dccb', metres: 1.6, rough: 0.55 }
const DARKWOOD: Cover = { map: 'walnut', color: '#8a6248', metres: 1.4, rough: 0.45 }
const FRAME: Cover = { color: '#2b3840', rough: 0.45, metal: 0.5, casts: true }
const STEEL: Cover = { color: '#c4cbce', rough: 0.28, metal: 0.85 }
const PILLAR: Cover = { color: '#eef0ee', rough: 0.35, casts: true }
const RUBBER: Cover = { color: '#23282b', rough: 0.9 }
const BLUE: Cover = { color: '#1d5872', rough: 0.5 }
const GLASS: Cover = { color: '#d5e8ee', rough: 0.04, metal: 0.1, alpha: 0.16 }
const RAILING: Cover = { color: '#cfe6ea', rough: 0.05, metal: 0.1, alpha: 0.26 }
const LAMP: Cover = { color: '#fff4de', glow: 1.7 }
const YELLOW: Cover = { color: '#e9b72f', rough: 0.7 }

export const APRON = -0.35
export const UP = 5.4
const [GLASS_Z, BACK_Z, SAFE_Z, STREET_Z] = [30, 46, 54, 79]

export interface AirportLook {
  name: string
  level: number
  people: number
  passengers: number
}

/** Builds the inside of an airport. Each level adds to the one before. */
export class Airport {
  readonly plan: StationPlan = { spots: [], walks: [], lamps: [], long: 0, boards: [], next: [] }
  /** Jet bridges and stairs, the same ones as outside. */
  readonly bridges: Builder
  private words: Words
  private shade: Shade
  private f: number
  private busy: number

  constructor(private kit: RoomKit, private look: AirportLook, private rich: boolean) {
    const { level } = look
    this.words = new Words(kit, level > 2 ? 4096 : 2048)
    this.shade = new Shade(kit)
    this.f = level > 1 ? UP : 0
    this.busy = Math.min(0.7, 0.25 + look.passengers / 12_000)
    this.plan.long = pierOf(level)[1] - pierOf(level)[0]
    this.bridges = new Builder()
    for (const g of gatesOf(level)) level === 1 ? stairs(this.bridges, g) : jetBridge(this.bridges, g)
    this.pier()
    gatesOf(level).forEach((g, n) => this.gate(g, n + 1))
    this.terminal(0, 45, false)
    if (level > 1) this.bags()
    this.dutyFree(0)
    if (level > 2) this.foodCourt(154)
    if (level > 3) {
      this.terminal((SECOND[0] + SECOND[1]) / 2, (SECOND[1] - SECOND[0]) / 2, true)
      this.lounge()
    }
    this.apron()
    this.street()
    this.stands()
  }

  finish(sharp: number) {
    return [this.words.finish(sharp), this.shade.finish()]
  }

  // Small helpers

  private put(model: string, x: number, y: number, z: number, turn = 0, wide = 1, deep = wide, put = {}) {
    this.kit.put(model, x, y, z, turn, put)
    this.shade.spot(x, y, z, wide * 1.5, deep * 1.5, turn)
  }
  private crowd = 0
  private person(x: number, y: number, z: number, turn: number, bag = false) {
    this.put(`traveller${STAND[this.crowd++ % STAND.length]}`, x, y, z, turn, 0.6)
    if (bag) this.put('luggage', x + 0.6 * Math.cos(turn), y, z - 0.6 * Math.sin(turn), turn + 0.4, 0.8, 0.5, { scale: 0.72 })
  }
  private bench(x: number, y: number, z: number, turn: number, busy = this.busy) {
    this.put('airbench', x, y, z, turn, 1.9, 0.7)
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    for (const p of [-0.68, 0, 0.68]) {
      const luck = hash(x * 5.3 + p * 9, z * 2.9 + y)
      if (luck > busy) continue
      this.kit.put(SIT[this.crowd++ % SIT.length], x + p * c + 0.05 * s, y - 0.03, z - p * s + 0.05 * c, turn + (luck - 0.2) * 0.5)
      if (luck < busy * 0.3) this.put('luggage', x + p * c + 0.95 * s, y, z - p * s + 0.95 * c, turn + luck * 4, 0.8, 0.5, { scale: 0.68 })
    }
  }
  private plant(x: number, y: number, z: number) {
    this.kit.put('planter_box_01', x, y, z, 0)
    this.kit.put('plant', x, y + 0.32, z, x, { scale: 1.15, noShadow: true })
    this.shade.spot(x, y, z, 2, 1.1)
  }
  /** Glass in thin dark frames along x or z. */
  private glazing(a: Point, b: Point, y0: number, y1: number | ((x: number) => number), step = 4, bars: number[] = []) {
    const { kit } = this
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const parts = Math.max(1, Math.round(long / step))
    const turn = -Math.atan2(b[1] - a[1], b[0] - a[0])
    const top = typeof y1 === 'number' ? () => y1 : y1
    for (let i = 0; i <= parts; i++) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * i) / parts, a[1] + ((b[1] - a[1]) * i) / parts]
      const h = top(x) - y0
      kit.surface(FRAME, block(0.11, h, 0.2, 0, y0 + h / 2, 0).rotateY(turn).translate(x, 0, z))
      if (!i) continue
      const w = long / parts
      const m = (top(x) + top(x - (b[0] - a[0]) / parts)) / 2 - y0
      kit.surface(GLASS, new THREE.PlaneGeometry(w, m).translate(0, y0 + m / 2, 0).rotateY(turn).translate(x - (b[0] - a[0]) / parts / 2, 0, z - (b[1] - a[1]) / parts / 2))
    }
    for (const y of [y0 + 0.06, ...bars]) kit.surface(FRAME, block(long, 0.12, 0.16, 0, y, 0).rotateY(turn).translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2))
  }
  private railing(a: Point, b: Point, y: number) {
    const { kit } = this
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const turn = -Math.atan2(b[1] - a[1], b[0] - a[0])
    const at = (g: THREE.BufferGeometry) => g.rotateY(turn).translate((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2)
    kit.surface(RAILING, at(new THREE.PlaneGeometry(long, 1).translate(0, 0.55, 0)))
    kit.surface(STEEL, at(block(long, 0.06, 0.09, 0, 1.08, 0)), at(block(long, 0.1, 0.05, 0, 0.07, 0)))
    for (let p = -long / 2; p <= long / 2 + 0.01; p += long / Math.max(1, Math.round(long / 2.4))) kit.surface(STEEL, at(block(0.05, 1.05, 0.05, p, 0.53, 0)))
  }
  /** A wall across the hall, with openings that people walk through. */
  private wall(z: number, x0: number, x1: number, y: number, h: number, open: [number, number][], tall = 3.2, cover = WHITE) {
    const { kit } = this
    let from = x0
    for (const [a, b] of [...open.filter(([a, b]) => b > x0 && a < x1).sort((p, q) => p[0] - q[0]), [x1, x1] as [number, number]]) {
      if (a - from > 0.05) kit.surface(cover, block(a - from, h, 0.35, (a + from) / 2, y + h / 2, z))
      if (b > a) kit.surface(cover, block(b - a, h - tall, 0.35, (a + b) / 2, y + tall + (h - tall) / 2, z))
      if (b > a) kit.surface(FRAME, block(b - a, 0.14, 0.42, (a + b) / 2, y + tall, z), ...[a, b].map((x) => block(0.14, tall, 0.42, x, y + tall / 2, z)))
      from = b
    }
  }
  /** A counter of wood, stone and steel. It looks at +z before it turns. */
  private counter(x: number, y: number, z: number, turn: number, w: number, front: Cover, clerk: number, laptop = true) {
    const c = corner(this.kit, x, y, z, turn)
    c.build(front, block(w, 0.98, 0.1, 0, 0.53, 0.36), ...[-1, 1].map((s) => block(0.08, 1, 0.76, s * (w / 2 - 0.04), 0.5, 0)))
    c.build(FRAME, block(w - 0.1, 0.08, 0.06, 0, 0.05, 0.38))
    c.build(MARBLE, block(w + 0.12, 0.05, 0.5, 0, 1.06, 0.24))
    c.build(PALE, block(w - 0.1, 0.04, 0.5, 0, 0.78, -0.2))
    c.build(STEEL, block(w, 0.03, 0.02, 0, 0.72, 0.42))
    if (laptop) c.put('classic_laptop', -0.2, 0.8, -0.18, PI, { noShadow: true })
    if (clerk) c.put(`clerk${1 + (clerk % 2)}`, 0.1, 0, -0.85)
    this.shade.spot(x, y, z, w * 1.2, 1.8, turn)
    return c
  }
  /** Posts with a belt between them, for people who wait. */
  private lane(points: Point[], y: number) {
    const { kit } = this
    points.forEach(([x, z], i) => {
      kit.surface(STEEL, new THREE.CylinderGeometry(0.03, 0.03, 0.96, 8).translate(x, y + 0.48, z), new THREE.CylinderGeometry(0.17, 0.19, 0.04, 14).translate(x, y + 0.02, z))
      if (i) kit.surface(BLUE, bar([points[i - 1][0], y + 0.9, points[i - 1][1]], [x, y + 0.9, z], 0.02, 0.07))
    })
  }
  private board(w: number, h: number, x: number, y: number, z: number, turn: number, top: number) {
    this.plan.boards.push(new THREE.PlaneGeometry(w, h).translate(0, 0, 0.13).rotateY(turn).translate(x, y, z))
    this.kit.surface(FRAME, block(w + 0.24, h + 0.24, 0.22).rotateY(turn).translate(x, y, z), ...[-1, 1].map((s) => block(0.07, Math.max(0.1, top - y - h / 2), 0.07, s * w * 0.36, (top + y + h / 2) / 2, 0).rotateY(turn).translate(x, 0, z)))
  }
  private hang(text: string, w: number, x: number, y: number, z: number, turn: number, top: number, back = '#173f52') {
    this.words.sign(text, w, 0.46, x, y, z, turn, back)
    for (const s of [-1, 1]) this.kit.surface(FRAME, block(0.03, Math.max(0.05, top - y - 0.25), 0.03, s * w * 0.4, (top + y + 0.25) / 2, 0).rotateY(turn).translate(x, 0, z))
  }

  // The long hall with the gates

  /** Height of the ceiling above the gates. From level 3 it is a wave. */
  private roof = (x: number) => (this.look.level < 3 ? this.f + (this.look.level === 1 ? 4.4 : 4.7) : this.f + 5.9 + 0.75 * Math.cos((x / 44) * PI * 2))

  private pier() {
    const { kit, f, look } = this
    const [x0, x1] = pierOf(look.level)
    const wide = x1 - x0
    const mid = (x0 + x1) / 2
    kit.surface(FLOOR, sheet(wide, BACK_Z - 38.8, mid, f + 0.004, (BACK_Z + 38.8) / 2))
    kit.surface(CARPET, sheet(Math.min(x1, 270) - x0, 38.8 - GLASS_Z, (x0 + Math.min(x1, 270)) / 2, f + 0.004, (38.8 + GLASS_Z) / 2))
    if (look.level > 3) kit.surface(WARM, sheet(x1 - 270, 38.8 - GLASS_Z, (x1 + 270) / 2, f + 0.004, (38.8 + GLASS_Z) / 2))
    kit.surface(STEEL, block(wide, 0.02, 0.08, mid, f + 0.006, 38.8))
    if (f) kit.surface(WHITE, block(wide, 0.5, BACK_Z - GLASS_Z, mid, f - 0.26, (BACK_Z + GLASS_Z) / 2))
    this.glazing([x0, GLASS_Z], [x1, GLASS_Z], f, this.roof, 4, [f + 3.35])
    for (const x of [x0, x1]) this.glazing([x, GLASS_Z], [x, BACK_Z], f, this.roof(x) - 0.02, 3.2, [f + 3.35])
    this.ceiling(x0, x1, GLASS_Z - 1.6, BACK_Z, this.roof, look.level > 2)
    // The wall behind the gates. It is open to the safety check, and to the shops.
    const open: [number, number][] = [[-33, -13], [13, 33]]
    if (look.level > 2) open.push([136, 172])
    if (look.level > 3) open.push([SECOND[0] + 14, SECOND[1] - 14])
    const top = look.level < 3 ? this.roof(0) - f : 6.7
    if (look.level === 1) this.wall(BACK_Z, x0, x1, f, top, [[-12, 12]])
    else this.wall(BACK_Z, x0, x1, f, top, open)
    // Columns
    for (let x = x0 + 11; x < x1 - 5; x += 11) {
      if (Math.abs(((x - x0) / 11) % 2) < 0.5) continue
      const h = this.roof(x) - f
      if (look.level < 3) kit.surface(PILLAR, new THREE.CylinderGeometry(0.34, 0.34, h, 20).translate(x, f + h / 2, 39.4))
      else {
        // White trees carry the wave.
        kit.surface(PILLAR, new THREE.CylinderGeometry(0.2, 0.34, 3.6, 16).translate(x, f + 1.8, 39.4))
        for (const [p, q] of [[-3.6, -3.4], [3.6, -3.4], [-3.6, 3.4], [3.6, 3.4]]) kit.surface(PILLAR, bar([x, f + 3.5, 39.4], [x + p, this.roof(x + p) - 0.12, 39.4 + q], 0.16))
      }
      this.shade.spot(x, f, 39.4, 1.6)
      if (((x - x0) / 11) % 4 === 1) this.put('bin', x + 0.8, f, 39.4, 0, 0.5)
    }
    // Pictures of the country on the wall behind the gates
    let n = 0
    for (let x = x0 + 9; x < x1 - 6; x += 17) {
      if (open.some(([a, b]) => x > a - 5 && x < b + 5) || Math.abs(x) < 17) continue
      this.poster(x, f, BACK_Z - 0.25, PI, n++)
      this.bench(x - 1.1, f, BACK_Z - 0.9, PI, 0.3)
      this.bench(x + 1.1, f, BACK_Z - 0.9, PI, 0.3)
    }
    const lights = look.level > 3 ? [0, 176, 368] : look.level > 2 ? [0, 110, 210] : [0]
    for (const x of lights) this.plan.lamps.push({ at: [x, this.roof(x) - 1.3, 41], power: 26 })
    // People walk along the gates all day.
    const many = Math.round(Math.min(this.rich ? 34 : 18, (wide / 14) * (0.8 + this.busy)))
    for (let i = 0; i < many; i++) {
      const a = x0 + 6 + hash(i, 3) * (wide - 60)
      const b = Math.min(x1 - 5, a + 30 + hash(i, 5) * 50)
      const z = 41 + hash(i, 7) * 3.2
      this.plan.walks.push({ path: [[a, z], [b, z], [b, z + 0.6], [a, z + 0.6]], y: f, who: STAND[(i * 3 + 1) % 8], speed: 1.05 + hash(i, 8) * 0.5, start: hash(i * 2.3, 9) })
    }
  }

  /** A picture of the country on a wall. */
  private poster(x: number, y: number, z: number, turn: number, n: number) {
    const { kit, look } = this
    const posters: [string, string, string][] = [['Come to the mountains', '#2f5d50', '#cfe0d4'], [`Welcome to ${look.name}`, '#7a3b2a', '#f3dcb6'], ['Sea, sun and chai', '#1f6b86', '#d3eef2'], ['The night train is slower', '#38305a', '#f0c45c']]
    const [text, dark, light] = posters[n % posters.length]
    this.words.add(`poster ${text}`, 5.4, 2.5, x, y + 1.95, z, turn, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, light)
      sky.addColorStop(1, dark)
      g.fillStyle = sky
      g.fillRect(0, 0, w, h)
      g.fillStyle = dark
      for (let k = 0; k < 3; k++) {
        g.globalAlpha = 0.35 + k * 0.25
        g.beginPath()
        g.moveTo(0, h)
        for (let i = 0; i <= 24; i++) g.lineTo((i / 24) * w, h * (0.52 + k * 0.13) - Math.abs(Math.sin(i * 0.7 + k * 1.9 + n)) * h * (0.24 - k * 0.05))
        g.lineTo(w, h)
        g.fill()
      }
      g.globalAlpha = 1
      g.fillStyle = '#f0b32e'
      g.beginPath()
      g.arc(w * 0.8, h * 0.24, h * 0.1, 0, 7)
      g.fill()
      g.fillStyle = '#ffffff'
      g.font = `700 ${h * 0.17}px 'Alegreya', serif`
      g.textBaseline = 'middle'
      g.fillText(text, w * 0.04, h * 0.86, w * 0.92)
    }, 150)
    kit.surface(FRAME, block(5.6, 2.7, 0.08, x, y + 1.95, z + (turn ? 0.03 : -0.03)))
  }

  /** Slats of wood with rows of light. A wave has windows in it. */
  private ceiling(x0: number, x1: number, z0: number, z1: number, y: (x: number) => number, wave: boolean) {
    const { kit } = this
    const parts = wave ? Math.round((x1 - x0) / 5.5) : 1
    const strip = (cover: Cover, a: number, b: number, up = 0) => {
      const g = new THREE.PlaneGeometry(x1 - x0, b - a, parts, 1).rotateX(PI / 2).translate((x0 + x1) / 2, 0, (a + b) / 2)
      const [p, uv] = [g.attributes.position, g.attributes.uv]
      for (let i = 0; i < p.count; i++) {
        uv.setXY(i, p.getX(i), p.getZ(i))
        p.setY(i, y(p.getX(i)) + up)
      }
      g.computeVertexNormals()
      kit.surface(cover, g)
    }
    const deep = z1 - z0
    if (!wave) {
      strip(CEILING, z0, z1, 0.02)
      for (let z = z0 + 3; z < z1 - 1; z += 3.4) strip(LAMP, z, z + 0.16)
      strip(SLATS, z0, z0 + 2.4)
      return
    }
    // Wood, then glass to the sky, then wood
    const [a, b] = [z0 + deep * 0.42, z0 + deep * 0.62]
    strip({ ...SLATS, casts: true }, z0, a)
    strip({ ...SLATS, casts: true }, b, z1)
    strip(GLASS, a, b, 0.1)
    for (const z of [z0 + deep * 0.2, z0 + deep * 0.8]) strip(LAMP, z, z + 0.18, -0.05)
    for (let i = 0; i <= parts; i += 2) {
      const x = x0 + ((x1 - x0) * i) / parts
      kit.surface(PILLAR, block(0.12, 0.3, deep, x, y(x) - 0.08, (z0 + z1) / 2))
    }
  }

  private gate(g: number, n: number) {
    const { kit, words, f, look } = this
    const far = n > 8
    // The door to the jet bridge
    const x = g + 10
    kit.surface(FRAME, block(3, 3, 0.5, x, f + 1.5, GLASS_Z + 0.1), block(3.4, 0.34, 0.8, x, f + 3.1, GLASS_Z + 0.2))
    kit.surface(LAMP, block(2.4, 0.05, 0.1, x, f + 2.92, GLASS_Z + 0.4))
    kit.surface({ color: '#8fa6b0', rough: 0.4, metal: 0.5 }, block(1.15, 2.4, 0.06, x - 0.62, f + 1.2, GLASS_Z + 0.37), block(1.15, 2.4, 0.06, x + 0.62, f + 1.2, GLASS_Z + 0.37))
    const top = this.roof(x)
    words.add(`gate ${n}`, 1.5, 1.05, x, f + 3.6, 33.2, PI / 2, (c, w, h) => {
      c.fillStyle = far ? '#3a2a56' : '#f0b32e'
      c.fillRect(0, 0, w, h)
      c.fillStyle = far ? '#f0c45c' : '#1c2a30'
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      c.font = `800 ${h * 0.86}px 'Alegreya Sans', sans-serif`
      c.fillText(String(n), w / 2, h * 0.55)
    }, 130)
    kit.surface(FRAME, block(0.07, 1.13, 1.58, x, f + 3.6, 33.2), block(0.05, top - f - 4.1, 0.05, x, (top + f + 4.1) / 2, 33.2))
    // The desk, and the small board with the next flight
    this.counter(g + 5.6, f, 32.3, 0, 2.5, far ? DARKWOOD : SLATS, n + 1)
    const by = f + 2.75
    this.plan.next.push({ platform: n, plane: new THREE.PlaneGeometry(3.4, 0.85).translate(g + 5.6, by, GLASS_Z + 0.46) })
    kit.surface(FRAME, block(3.6, 1.03, 0.16, g + 5.6, by, GLASS_Z + 0.36), ...[-1, 1].map((s) => block(0.08, by - f, 0.08, g + 5.6 + s * 1.7, (by + f) / 2, GLASS_Z + 0.36)))
    this.lane([[g + 11.6, 32], [g + 11.6, 34], [g + 11.6, 36]], f)
    this.lane([[g + 8.4, 32], [g + 8.4, 34], [g + 8.4, 36]], f)
    // Rows of seats that look at each other's back
    for (const z of [33.4, 37]) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) this.bench(g - 14.8 + i * 3.6 + (i > 1 ? 1.4 : 0), f, z + s * 0.42, s > 0 ? 0 : PI)
    this.plant(g - 18.4, f, 35.2)
    this.put('bin', g + 3.4, f, 31, 0, 0.5)
    // Some people already stand in line.
    const line = Math.round(this.busy * 9 * hash(n, 12) + 1)
    for (let i = 0; i < line; i++) this.person(x + (hash(i, n) - 0.5) * 0.5, f, 32.6 + i * 1.05, PI + (hash(i, n + 3) - 0.5) * 0.6, i % 2 === 0)
    // Children and grown-ups look at the planes.
    for (let i = 0; i < 2; i++) this.person(g - 6 - i * 1.1 - hash(n, i) * 3, f, GLASS_Z + 1.1, PI + (hash(n, i + 4) - 0.5))
    if (look.level > 1 && n % 2 === 0) for (const p of [0, 1.2]) this.put(p ? 'snacks' : 'drinks', g + 18 + p, f, BACK_Z - 0.6, PI, 1, 0.8)
  }

  // Check-in and the safety check

  private terminal(cx: number, half: number, second: boolean) {
    const { kit, look, f, words } = this
    const { level } = look
    const [x0, x1] = [cx - half, cx + half]
    const wood = second ? DARKWOOD : SLATS
    const high = second ? 15 : level === 1 ? 7.4 : level === 2 ? 11.6 : 14
    const y = (x: number) => (second || level > 2 ? high + 0.9 * Math.cos(((x - cx) / 34) * PI * 2) : high)
    kit.surface(second ? MARBLE : FLOOR, sheet(x1 - x0, STREET_Z - SAFE_Z, cx, 0.004, (STREET_Z + SAFE_Z) / 2))
    kit.surface(BLUE, sheet(1.2, 11, cx, 0.012, 72.5))
    this.ceiling(x0, x1, SAFE_Z - (f ? 8 : 0), STREET_Z + 1.2, y, second || level > 2)
    this.glazing([x0, STREET_Z], [x1, STREET_Z], 0, y, 4, [3.4, ...(high > 9 ? [8.6] : [])])
    for (const x of [x0, x1]) kit.surface(WHITE, block(0.4, high + 1.4, STREET_Z - SAFE_Z + (f ? 8 : 0), x, high / 2 + 0.7, (STREET_Z + SAFE_Z - (f ? 8 : 0)) / 2))
    // Doors to the street
    for (const x of [cx - 14, cx + 14]) {
      kit.surface(FRAME, block(5.6, 0.4, 1.6, x, 3.1, STREET_Z), ...[-2.8, 0, 2.8].map((s) => block(0.12, 3, 0.4, x + s, 1.5, STREET_Z)))
      this.hang('Way out', 2.4, x, 3.75, STREET_Z - 1, PI, 3.9, '#1f6b45')
      kit.surface({ color: '#3d4448', rough: 1 }, sheet(5.4, 2.6, x, 0.013, STREET_Z - 1.7))
    }
    // Two rows of counters, with a wide way between them
    const count = second ? 5 : [3, 4, 6, 6][level - 1]
    const face = [66, 62.4]
    for (const s of [-1, 1]) {
      const [a, b] = [7, 7 + count * 3.1 + 0.6]
      const m = cx + (s * (a + b)) / 2
      for (let i = 0; i < count; i++) {
        const x = cx + s * (a + 1.8 + i * 3.1)
        const n = (second ? 21 : 1) + (s < 0 ? count - 1 - i : count + i)
        this.counter(x - 0.5, 0, face[0], 0, 1.9, wood, n)
        // The scale for the bags
        kit.surface(STEEL, block(0.86, 0.34, 1.5, x + 0.98, 0.17, face[0] - 0.1))
        kit.surface(RUBBER, block(0.74, 0.02, 1.44, x + 0.98, 0.35, face[0] - 0.1))
        if (hash(n, 2) < 0.6) this.kit.put('luggage', x + 0.98, 0.36, face[0], n, { scale: 0.75 })
        words.add(`desk ${n}`, 1.5, 0.62, x, 2.86, face[0] + 0.2, 0, (g, w, h) => {
          g.fillStyle = second ? '#3a2a56' : '#173f52'
          g.fillRect(0, 0, w, h)
          g.fillStyle = '#f0b32e'
          g.textBaseline = 'middle'
          g.font = `800 ${h * 0.8}px 'Alegreya Sans', sans-serif`
          g.fillText(String(n), w * 0.07, h * 0.55)
          g.fillStyle = '#ffffff'
          g.font = `600 ${h * 0.4}px 'Alegreya Sans', sans-serif`
          g.fillText(n % 3 ? 'Check-in' : 'Bags only', w * 0.4, h * 0.54, w * 0.56)
        }, 80)
        const queue = Math.round(this.busy * 6 * hash(n, 5) + 0.4)
        for (let k = 0; k < queue; k++) this.person(x - 0.4 + (hash(k, n) - 0.5) * 0.4, 0, face[0] + 1.3 + k * 1.15, PI + (hash(k, n + 1) - 0.5) * 0.5, k % 2 < 1)
        if (i) this.lane([[x - s * 1.55, face[0] + 1.6], [x - s * 1.55, face[0] + 3.4], [x - s * 1.55, face[0] + 5.2]], 0)
      }
      // A long shelf of light above, and the wall behind with the belt for the bags
      kit.surface(wood, block(b - a + 0.6, 0.7, 0.5, m, 3.6, face[0] - 0.1))
      kit.surface(LAMP, block(b - a, 0.05, 0.2, m, 3.23, face[0]))
      kit.surface(FRAME, ...[a - 0.1, b + 0.1].map((x) => block(0.16, 3.3, 0.3, cx + s * x, 1.65, face[0] - 0.4)))
      words.sign(second ? 'Check-in, far countries' : 'Check-in', second ? 6 : 3.4, 0.5, m, 3.6, face[0] + 0.2, 0, second ? '#3a2a56' : '#173f52')
      kit.surface({ ...WHITE, casts: false }, block(b - a + 0.6, 3.5, 0.24, m, 1.75, face[1]))
      kit.surface(wood, block(b - a, 1.5, 0.06, m, 2.4, face[1] + 0.16))
      kit.surface(STEEL, block(b - a, 0.5, 1, m, 0.25, face[1] + 0.75))
      kit.surface(RUBBER, block(b - a, 0.02, 0.86, m, 0.51, face[1] + 0.75))
      for (let i = 0; i < count * 1.4; i++) if (hash(i, s + 4) < 0.6) kit.put('luggage', cx + s * (a + 1 + i * 2.1), 0.52, face[1] + 0.75, i * 1.3, { scale: 0.75 })
    }
    // Machines, seats, plants
    for (const [x, k] of [[-half + 1, 0], [half - 1, 1]] as const) {
      for (let i = 0; i < 3; i++) this.put(['ticketmachine', 'infokiosk', 'atm'][(i + k) % 3], cx + x, 0, 68 + i * 2.6, x < 0 ? PI / 2 : -PI / 2, 0.9, 0.9)
      this.bench(cx + x * 0.94, 0, 77.4, PI)
      this.bench(cx + x * 0.94 + (k ? -2.3 : 2.3), 0, 77.4, PI)
    }
    for (const x of [-21, -7.5, 7.5, 21]) this.plant(cx + x, 0, 77.6)
    this.put('WetFloorSign_01', cx + 3.6, 0, 70.4, 0.5, 0.5)
    for (const [x, z, t] of [[-3, 74, 0.6], [-2.2, 74.5, -2.2], [3.4, 69, 2.6], [17, 73.5, 2.9], [-17, 74, 3.2]]) this.person(cx + x, 0, z, t, x > 0)
    const top = y(cx)
    this.board(7, 2.45, cx, level === 1 && !second ? 5.6 : 6.4, 64.4, 0, top)
    this.plan.lamps.push({ at: [cx, Math.min(high - 1.4, 9.5), 70], power: 30 }, ...(second ? [] : [{ at: [cx - 26, 5, 70] as Spot3, power: 20 }]))
    // In and out
    const lanes: Point[][] = [
      [[cx - 14, 78], [cx - 5, 72], [cx - 1.4, 66], [cx - 1.4, 60], [cx - 1.8, 66], [cx - 5.4, 72.4]],
      [[cx + 14, 78], [cx + 5, 72], [cx + 1.4, 66], [cx + 1.4, 60], [cx + 1.8, 66], [cx + 5.4, 72.4]],
      [[x0 + 6, 75], [x1 - 6, 75], [x1 - 6, 75.6], [x0 + 6, 75.6]],
      [[x0 + 6, 73.8], [x1 - 6, 73.4], [x1 - 6, 74.2], [x0 + 6, 74.4]],
    ]
    const many = this.rich ? 10 : 6
    for (let i = 0; i < many; i++) this.plan.walks.push({ path: lanes[i % 4], y: 0, who: STAND[(i * 5 + 2) % 8], speed: 1 + hash(i, 18) * 0.5, start: hash(i * 2.9, 19 + cx) })
    if (f) this.upstairs(cx, half, second, high)
    else this.safety(cx, 0, 0, [-8, 0, 8].slice(0, 2).map((x) => x + 4), false)
    if (!f) {
      // On level 1 the safety check stands behind the counters, on the same floor.
      this.wall(SAFE_Z, x0, x1, 0, high, [[-12, 12]])
      kit.surface(FLOOR, sheet(half * 2, SAFE_Z - BACK_Z, 0, 0.003, (SAFE_Z + BACK_Z) / 2))
      kit.surface({ ...WHITE, casts: true }, block(half * 2, 0.3, SAFE_Z - BACK_Z, 0, 4.6, (SAFE_Z + BACK_Z) / 2))
      for (const s of [-1, 1]) kit.surface(WHITE, block(0.3, 4.5, SAFE_Z - BACK_Z, s * 14, 2.25, (SAFE_Z + BACK_Z) / 2))
      for (const z of [48.4, 51.6]) kit.surface(LAMP, block(22, 0.05, 0.22, 0, 4.42, z))
      this.hang('Safety check, all gates', 5, 0, 3.7, SAFE_Z + 0.4, 0, 3.9)
    }
  }

  /** The upper floor behind the counters, and the moving stairs that go there. */
  private upstairs(cx: number, half: number, second: boolean, high: number) {
    const { kit, f } = this
    const [x0, x1] = [cx - half, cx + half]
    kit.surface(second ? MARBLE : FLOOR, sheet(x1 - x0, SAFE_Z - BACK_Z, cx, f + 0.004, (SAFE_Z + BACK_Z) / 2))
    kit.surface(WHITE, block(x1 - x0, 0.5, SAFE_Z - BACK_Z, cx, f - 0.26, (SAFE_Z + BACK_Z) / 2))
    kit.surface(FRAME, block(x1 - x0, 0.56, 0.12, cx, f - 0.26, SAFE_Z + 0.06))
    // Behind the counters a wall closes the ground floor. The doors lead to the bags.
    this.wall(SAFE_Z - 0.4, x0, x1, 0, f - 0.5, second ? [] : [[-38, -32], [32, 38]])
    const tall = f / 2 / 3.05
    const z = 57
    for (const s of [-1, 1]) {
      const at = (p: number) => cx + s * p
      // Two flights with a short floor between them. They go up to the outside.
      kit.put('escalator', at(6), -0.55 * tall, z, s > 0 ? 0 : PI, { scale: [1, tall, 1] })
      kit.put('escalator', at(16.6), f / 2 - 0.55 * tall, z, s > 0 ? 0 : PI, { scale: [1, tall, 1] })
      kit.surface(FLOOR, sheet(2, 2.6, at(11.3), f / 2, z))
      kit.surface(WHITE, block(2, 0.3, 2.6, at(11.3), f / 2 - 0.16, z), block(0.5, f / 2, 0.5, at(11.3), f / 4, z))
      // Arrival upstairs
      kit.surface(FLOOR, sheet(5, z + 1.9 - SAFE_Z, at(23.4), f + 0.004, (z + 1.9 + SAFE_Z) / 2))
      kit.surface(WHITE, block(5, 0.5, z + 1.9 - SAFE_Z, at(23.4), f - 0.26, (z + 1.9 + SAFE_Z) / 2))
      kit.surface(PILLAR, new THREE.CylinderGeometry(0.25, 0.25, f - 0.5, 14).translate(at(25), (f - 0.5) / 2, z + 1))
      this.railing([at(25.9), SAFE_Z], [at(25.9), z + 1.9], f)
      this.railing([at(20.9), z + 1.9], [at(25.9), z + 1.9], f)
      this.railing([at(25.9), SAFE_Z], [cx + s * half, SAFE_Z], f)
      this.shade.spot(at(6), 0, z, 11, 2.6)
      this.hang(second ? 'Passports, gates 9 to 12' : 'All gates', second ? 5 : 2.6, at(2.6), 3.2, 60.2, 0, 3.4)
      this.safety(at(24), f, second ? 9 : 0, second ? [-12, -8, 8, 12].map((p) => p / 2) : [-4.6, 0, 4.6].slice(0, this.look.level > 2 ? 3 : 2), second)
    }
    this.railing([cx - 20.9, SAFE_Z], [cx + 20.9, SAFE_Z], f)
    // The people who just came up
    for (let i = 0; i < 6; i++) this.plan.walks.push({ path: [[cx + 23, 58], [cx + 23.4, 51], [cx + 20, 43], [cx + 23.8, 51]].map(([x, z]): Point => [i % 2 ? 2 * cx - x : x, z]), y: f, who: STAND[(i * 3) % 8], speed: 1 + i * 0.06, start: i / 6 })
    // A row of lamps under the upper floor and above the check
    for (const x of [cx - 24, cx + 24]) kit.surface(LAMP, block(14, 0.05, 0.2, x, f - 0.53, 58 - 4.2))
    this.plan.lamps.push({ at: [cx + 24, f + Math.min(5, high - f - 1), 50], power: 20 })
  }

  /** Machines that look into the bags, and frames that people walk through. */
  private safety(cx: number, y: number, passport: number, lanes: number[], second: boolean) {
    const { kit, words } = this
    lanes.forEach((p, i) => {
      const x = cx + p
      const z = 50.2
      if (!passport || i % 2) {
        const c = corner(kit, x - 0.95, y, z, 0)
        // Rollers, the dark tunnel, and a screen for the officer
        c.build(STEEL, block(0.86, 0.1, 5.4, 0, 0.78, 0), ...[-2.5, -1.4, 1.4, 2.5].flatMap((q) => [-0.36, 0.36].map((s) => block(0.06, 0.74, 0.06, s, 0.37, q))))
        for (let q = -2.6; q <= 2.6; q += 0.13) if (Math.abs(q) > 0.95) c.build(STEEL, new THREE.CylinderGeometry(0.032, 0.032, 0.74, 6).rotateZ(PI / 2).translate(0, 0.86, q))
        c.build({ color: '#e7eaea', rough: 0.35, metal: 0.2, casts: true }, block(1.12, 0.9, 1.9, 0, 1.33, 0), block(1.12, 0.72, 1.9, 0, 0.36, 0))
        c.build(BLUE, block(1.14, 0.16, 1.92, 0, 1.62, 0))
        c.build(RUBBER, ...[-0.97, 0.97].map((q) => block(0.76, 0.56, 0.03, 0, 1.16, q)))
        c.build(FRAME, block(0.05, 0.5, 0.05, -0.75, 1.9, 0.2), block(0.06, 0.42, 0.66, -0.78, 1.95, 0.2))
        c.build({ color: '#58b7a0', glow: 0.8 }, block(0.01, 0.34, 0.58, -0.82, 1.95, 0.2))
        for (const q of [-2, 1.6, 2.3]) if (hash(x, q) < 0.75) c.build({ color: q > 0 ? '#51626b' : '#8a5a45', rough: 0.8 }, block(0.5, 0.12, 0.38, 0, 0.96, q))
        c.put('luggage', 0, 0.9, 2, 1.2, { scale: 0.6 })
        c.put(`clerk${1 + (i % 2)}`, -1.4, 0, 0.1, -PI / 2)
        this.shade.spot(x - 0.95, y, z, 1.8, 6.4)
        // The frame with its green light
        kit.surface({ color: '#dfe3e4', rough: 0.4, casts: true }, ...[-0.44, 0.44].map((s) => block(0.12, 2.15, 0.62, x + 0.75 + s, y + 1.08, z)), block(1, 0.2, 0.62, x + 0.75, y + 2.22, z))
        kit.surface({ color: '#5fd38a', glow: 1.4 }, block(0.3, 0.06, 0.02, x + 0.75, y + 2.22, z + 0.32))
        this.person(x + 0.75, y, z + 1.4, PI)
        this.person(x + 0.8, y, z - 1.8, 0.4)
        this.person(x - 0.2, y, z + 2.6, -PI / 2 - 0.4)
      } else {
        // Glass booths for the passports
        this.counter(x, y, z + 0.6, 0, 1.7, DARKWOOD, i + 1)
        kit.surface(GLASS, block(1.7, 1.1, 0.04, x, y + 1.62, z + 0.86))
        kit.surface(FRAME, block(1.9, 0.5, 0.3, x, y + 2.5, z + 0.7), ...[-0.9, 0.9].map((s) => block(0.07, 2.3, 0.07, x + s, y + 1.15, z + 0.86)))
        words.sign('Passports', 1.6, 0.34, x, y + 2.5, z + 0.9, 0, '#3a2a56')
        for (let k = 0; k < 2; k++) this.person(x + 0.1, y, z + 1.7 + k * 1.1, PI, k > 0)
      }
      if (i) this.lane([[x - 2.2, 52.9], [x - 2.2, 53.8]], y)
    })
    if (!second && !y) return
    this.hang(second ? 'Passport control' : 'Safety check', second ? 4 : 3, cx, y + 3.6, 52.6, 0, y + 4.4, second ? '#3a2a56' : '#173f52')
  }

  /** The ground floor behind the counters: the bags come out here. */
  private bags() {
    const { kit, f, words } = this
    const [x0, x1] = [-45, 45]
    kit.surface(FLOOR, sheet(x1 - x0, SAFE_Z - 32, 0, 0.004, (SAFE_Z + 32) / 2))
    kit.surface({ ...WHITE, casts: false }, block(x1 - x0, f - 0.5, 0.3, 0, (f - 0.5) / 2, 32), ...[x0, x1].map((x) => block(0.3, f - 0.5, SAFE_Z - 32, x, (f - 0.5) / 2, (SAFE_Z + 32) / 2)))
    for (let x = x0 + 9; x < x1; x += 12) for (const z of [36, 50]) {
      kit.surface(PILLAR, new THREE.CylinderGeometry(0.32, 0.32, f - 0.5, 16).translate(x, (f - 0.5) / 2, z))
      this.shade.spot(x, 0, z, 1.5)
    }
    for (const z of [37, 41.5, 46, 50.5]) kit.surface(LAMP, block(x1 - x0 - 8, 0.05, 0.2, 0, f - 0.54, z))
    for (const [n, x] of [-24, 0, 24].slice(0, this.look.level > 2 ? 3 : 2).entries()) {
      const cx = this.look.level > 2 ? x : x + 12
      // A loop of rubber around a low steel body
      const loop = (r: number, more: number) => new THREE.Shape([...arcPoints(r, 4 + more, 0), ...arcPoints(r, 4 + more, PI)].map(([a, b]) => new THREE.Vector2(a, b)))
      const ring = loop(2, 0)
      ring.holes.push(new THREE.Path([...arcPoints(1.1, 4, 0), ...arcPoints(1.1, 4, PI)].map(([a, b]) => new THREE.Vector2(a, b))))
      const flat = (g: THREE.BufferGeometry, y: number) => g.rotateX(-PI / 2).translate(cx, y, 43)
      kit.surface(RUBBER, flat(new THREE.ExtrudeGeometry(ring, { depth: 0.03, bevelEnabled: false }), 0.42))
      kit.surface(STEEL, flat(new THREE.ExtrudeGeometry(loop(1.12, 0), { depth: 0.62, bevelEnabled: false }), 0), flat(new THREE.ExtrudeGeometry(loop(2.05, 0), { depth: 0.4, bevelEnabled: false }), 0))
      for (let i = 0; i < 11; i++) {
        const t = (i / 11) * 2 * (8 + PI * 1.55)
        const side = 8
        const bend = PI * 1.55
        const [a, b, turn] = t < side ? [-4 + t, 1.55, 0] : t < side + bend ? [4 + Math.sin((t - side) / 1.55) * 1.55, Math.cos((t - side) / 1.55) * 1.55, (t - side) / 1.55] : t < side * 2 + bend ? [4 - (t - side - bend), -1.55, PI] : [-4 - Math.sin((t - 2 * side - bend) / 1.55) * 1.55, -Math.cos((t - 2 * side - bend) / 1.55) * 1.55, PI + (t - 2 * side - bend) / 1.55]
        if (hash(i, n) < 0.78) kit.put('luggage', cx + a, 0.46, 43 + b, turn + hash(i, n + 2), { scale: 0.75 })
      }
      this.shade.spot(cx, 0, 43, 13, 5.4)
      this.hang(`Bags ${n + 1}`, 2, cx, 3.4, 43, 0, f - 0.5)
      for (let i = 0; i < 8; i++) this.person(cx - 5 + i * 1.5, 0, i % 2 ? 46.1 + hash(i, n) : 39.9 - hash(i, n), i % 2 ? PI : 0, i % 3 === 0)
      words.sign('Way out', 2, 0.42, n % 2 ? 35 : -35, 3.6, SAFE_Z - 0.8, PI, '#1f6b45')
    }
    this.plan.lamps.push({ at: [0, f - 1.6, 44], power: 24 })
    this.poster(-24, 0, 32.4, 0, 0)
    this.poster(0, 0, 32.4, 0, 1)
    this.poster(24, 0, 32.4, 0, 2)
    for (let i = 0; i < 4; i++) this.plan.walks.push({ path: [[-35, 52], [-30, 47.6], [30, 47.4], [35, 52], [30, 48.2], [-30, 48.4]], y: 0, who: STAND[(i * 3 + 2) % 8], speed: 1.1, start: i / 4 })
  }

  // Shops

  private front(cx: number, z: number, y: number, turn: number, w: number, deep: number, name: string, back: string, cover: Cover) {
    const { kit, words } = this
    const c = corner(kit, cx, y, z, turn)
    c.build({ ...WHITE, casts: false }, block(w, 3.6, 0.2, 0, 1.8, 0.1), ...[-1, 1].map((s) => block(0.24, 3.6, deep, (s * w) / 2, 1.8, deep / 2)))
    c.build(cover, block(w + 0.3, 0.8, 0.26, 0, 3.4, deep), block(w, 0.12, deep, 0, 3.05, deep / 2))
    c.build(LAMP, ...[-1, 1].map((s) => block(w / 2 - 1.2, 0.04, 0.2, (s * w) / 4, 2.98, deep / 2 + 0.4)))
    const [sx, sz] = c.at(0, deep + 0.2)
    words.sign(name, Math.min(w - 1, 5), 0.62, sx, y + 3.4, sz, turn, back, '#fff6df')
    return c
  }

  private dutyFree(cx: number) {
    const { f, look } = this
    // Between the two safety checks, or beside the only one.
    const places: [number, number][] = look.level === 1 ? [[-28, 13], [28, 13]] : [[cx - 6.6, 12.4], [cx + 6.6, 12.4]]
    const z = look.level === 1 ? BACK_Z - 0.2 : BACK_Z + 0.2
    places.forEach(([x, w], n) => {
      const c = this.front(x, z + 0, f, PI, w, 3.6, n ? 'Café' : 'Duty free', n ? '#7a2f24' : '#1f5d57', n ? DARKWOOD : SLATS)
      if (n) {
        c.build(DARKWOOD, block(5.6, 1, 0.7, 1.6, 0.5, 2.5))
        c.build(MARBLE, block(5.8, 0.06, 0.86, 1.6, 1.03, 2.5))
        c.put('bakery', 3.2, 0.96, 2.5, 0, { scale: [1, 0.8, 0.7] })
        c.put('till', 1.2, 1.06, 2.45, 0)
        c.put('clerk1', 1.3, 0, 1.6)
        c.put('CoffeeCart_01', -0.4, 0, 0.8)
        c.put('drinks', -4.2, 0, 0.6)
        c.put('snacks', -3, 0, 0.6)
        for (const p of [-4, -1.6]) {
          const [a, b] = c.at(p, 5.1)
          this.put('outdoor_table_chair_set_01', a, f, b, p, 1.2, 1.9)
        }
        const [a, b] = c.at(1.6, 3.6)
        this.person(a, f, b, 0.2)
        return
      }
      for (const p of [-4.4, -2.2, 0, 2.2, 4.4]) c.put('shelf', p, 0, 0.45, PI)
      for (let i = 0; i < 48; i++) {
        const [p, q] = [-5.2 + (i % 16) * 0.69, 0.62 + Math.floor(i / 16) * 0.42]
        // Perfume in glass, brass from the bazaar, and books
        if (i % 3 === 0) c.put('brass_vase_01', p, q, 0.6, i, { scale: 0.42, noShadow: true })
        else if (i % 3 === 1) c.put('books', p, q, 0.6, 0, { scale: 0.75, noShadow: true })
        else c.build({ color: ['#c4577a', '#d9a441', '#4a9a8f', '#7a68b8'][i % 4], rough: 0.15, metal: 0.2 }, ...[-0.16, 0, 0.16].flatMap((s) => [block(0.1, 0.17, 0.07, p + s, q + 0.085, 0.62), new THREE.CylinderGeometry(0.022, 0.022, 0.06, 8).translate(p + s, q + 0.2, 0.62)]))
      }
      for (const [p, q] of [[-2.2, 2.6], [1.6, 2.6]]) {
        c.build(MARBLE, block(1.7, 0.08, 1, p, 0.86, q))
        c.build(SLATS, block(1.5, 0.82, 0.8, p, 0.41, q))
        for (const s of [-0.5, 0, 0.5]) c.put('luggage', p + s, 0.9, q, s + 0.5, { scale: 0.62, noShadow: true })
      }
      c.put('magazines', -5, 0, 2.7, -PI / 2)
      c.build(SLATS, block(1.9, 1, 0.7, 4.4, 0.5, 2.2))
      c.put('till', 4.4, 1.01, 2.2)
      c.put('clerk2', 4.4, 0, 1.4)
      const [a, b] = c.at(-1.6, 1.9)
      this.person(a, f, b, 0)
    })
  }

  private foodCourt(cx: number) {
    const { kit, f, words } = this
    const [z0, z1] = [BACK_Z, BACK_Z + 11]
    kit.surface(FLOOR, sheet(38, z1 - z0, cx, f + 0.004, (z0 + z1) / 2))
    kit.surface(WHITE, block(38, 0.5, z1 - z0, cx, f - 0.26, (z0 + z1) / 2), ...[-1, 1].map((s) => block(0.3, 5, z1 - z0, cx + s * 19, f + 2.5, (z0 + z1) / 2)), block(38, 0.3, z1 - z0 + 0.6, cx, f + 5, (z0 + z1) / 2))
    for (const z of [z0 + 3, z0 + 6]) kit.surface(LAMP, block(32, 0.05, 0.2, cx, f + 4.82, z))
    const names: [string, string, [string, string][]][] = [['Chai Khana', '#7a2f24', [['Chai', '3'], ['Samosa', '3'], ['Jalebi', '4']]], ['Biryani House', '#8a5a14', [['Biryani', '8'], ['Raita', '2'], ['Naan', '2']]], ['Fresh juice', '#2f6b45', [['Mango', '4'], ['Orange', '4'], ['Falsa', '5']]]]
    names.forEach(([name, back, list], i) => {
      const x = cx + (i - 1) * 12
      const c = this.front(x, z1, f, PI, 11, 3.4, name, back, i === 1 ? DARKWOOD : SLATS)
      c.build(i === 1 ? DARKWOOD : SLATS, block(7, 1, 0.7, 0.6, 0.5, 2.4))
      c.build(MARBLE, block(7.2, 0.06, 0.86, 0.6, 1.03, 2.4))
      c.put('till', -1.4, 1.06, 2.35)
      c.put('bakery', 2, 0.96, 2.4, 0, { scale: [1, 0.8, 0.7] })
      c.put(`clerk${1 + (i % 2)}`, -1.3, 0, 1.5)
      const [mx, mz] = c.at(1.4, 0.32)
      words.list_(name, list, 2.6, 1.1, mx, f + 2.3, mz, PI)
      const [gx, gz] = c.at(-0.6, 3.5)
      this.person(gx, f, gz, 0)
      this.person(gx - 0.8, f, gz - 1.1, 0.3, true)
    })
    for (let i = 0; i < 10; i++) this.put('outdoor_table_chair_set_01', cx - 15 + (i % 5) * 7.4, f, z0 + 1.6 + Math.floor(i / 5) * 3.1, i * 0.7, 1.2, 1.9)
    this.hang('Food court', 3, cx, f + 3.8, z0 - 0.5, PI, f + 5)
    this.plan.lamps.push({ at: [cx, f + 3.6, z0 + 4], power: 22 })
  }

  /** Soft chairs above the check-in hall of the second terminal. */
  private lounge() {
    const { f, kit } = this
    const cx = (SECOND[0] + SECOND[1]) / 2
    kit.surface({ ...WARM, color: '#3f3a63' }, sheet(26, 7, cx, f + 0.012, 50))
    for (const x of [-9, -3, 3, 9]) {
      this.put('Sofa_01', cx + x, f, 52.4, PI, 2, 1)
      this.put('CoffeeTable_01', cx + x, f, 50.5, 0, 1.2, 0.8)
      for (const s of [-1, 1]) this.put('ArmChair_01', cx + x + s * 0.9, f, 48.6, s * 0.25, 0.9)
    }
    for (const x of [-12.6, 12.6]) this.plant(cx + x, f, 50)
    this.hang('Lounge', 2.2, cx, f + 3.4, 47, 0, f + 4.6, '#3a2a56')
    // Clocks for far cities
    for (const [i, name] of [this.look.name, 'Samarpur', 'Barfistan', 'Noor Jazeera'].entries()) {
      const x = cx - 6 + i * 4
      kit.put('wall_clock', x, f + 2.9, BACK_Z + 0.25, 0, { noShadow: true, scale: 1.9 })
      this.words.sign(name, 2.4, 0.34, x, f + 2.1, BACK_Z + 0.24, 0, '#3a2a56')
    }
  }

  // Outside the glass

  private apron() {
    const { kit, look } = this
    const [x0, x1] = [-230, look.level < 3 ? 120 : look.level < 4 ? 275 : 450]
    const y = APRON
    const far = { rough: 1 }
    kit.surface({ map: 'concrete', color: '#b4b2ab', metres: 8, ...far }, sheet(x1 - x0, 60, (x0 + x1) / 2, y, 2))
    kit.surface({ map: 'ballast', color: '#6f8449', metres: 9, ...far }, sheet(2600, 900, 0, y - 0.12, -430))
    const tar: Cover = { map: 'concrete', color: '#575a5c', metres: 7, ...far }
    kit.surface(tar, sheet(Math.max(520, x1 + 258), 12, (Math.max(258, x1) - 258) / 2, y + 0.01, LINE))
    const paint: Cover = { color: '#eeeeea', rough: 0.9 }
    for (const z of RUNWAYS.slice(0, look.level > 2 ? 2 : 1)) {
      kit.surface(tar, sheet(560, 36, 0, y + 0.02, z))
      for (const s of [-1, 1]) kit.surface(paint, sheet(548, 0.9, 0, y + 0.05, z + s * 16.5))
      for (let x = -200; x <= 200; x += 34) kit.surface(paint, sheet(17, 0.9, x, y + 0.05, z))
      for (const s of [-1, 1]) for (let q = -14; q <= 14; q += 3.6) kit.surface(paint, sheet(24, 1.7, s * 252, y + 0.05, z + q))
    }
    kit.surface(YELLOW, sheet(500, 0.3, 0, y + 0.04, LINE), ...gatesOf(look.level).map((g) => sheet(0.3, 57, g, y + 0.04, -4)))
    gatesOf(look.level).forEach((g, n) => {
      // Cars that bring bags and food to the planes
      kit.put('trolley', g - 9.5, y, 13 + (n % 3) * 2, PI + 0.25 * (n % 2), {})
      if (n % 2 === 0) kit.put('catering', g - 15, y, 5, 0.12)
      else kit.put('bagcart', g - 12.6, y, 18, 0.4)
      if (n % 3 === 1) kit.put('bagcart', g - 14.6, y, 18.6, 0.2)
      for (const [p, q, t] of [[-7.4, 17, 1], [4.6, 21.5, -2]]) if (this.rich) kit.put(`traveller${STAND[n % 8]}`, g + p, y, q, t)
    })
    for (let i = 0; i < (this.rich ? 40 : 22); i++) kit.put('models/maple', -360 + hash(i, 1) * 900, y - 0.1, -190 - hash(i, 2) * 120, i, { noShadow: true, scale: 0.9 + hash(i, 3) * 0.6 })
    for (const [i, x] of [-170, -120, -60, 300, 350].entries()) if (look.level < 4 || x < 0) kit.put(i % 2 ? 'models/house_b' : 'models/house_a', x, y - 0.1, -260 - i * 9, i, { noShadow: true })
  }

  private street() {
    const { kit, look, rich } = this
    const y = -0.12
    const [x0, x1] = [-150, look.level > 3 ? 540 : 150]
    const [wide, mid] = [x1 - x0, (x0 + x1) / 2]
    kit.surface({ map: 'paving', color: '#cfc9be', metres: 2.4, rough: 0.95, bump: 0.5 }, sheet(wide, 8, mid, y + 0.02, 83.4))
    kit.surface({ map: 'concrete', color: '#54585b', metres: 7, rough: 1 }, sheet(wide, 14, mid, y - 0.12, 94))
    kit.surface({ color: '#eeeeea', rough: 0.9 }, ...Array.from({ length: Math.floor(wide / 9) }, (_, i) => sheet(4, 0.16, x0 + i * 9, y - 0.1, 94)))
    kit.surface({ map: 'ballast', color: '#75884f', metres: 9, rough: 1 }, sheet(wide + 400, 200, mid, y - 0.16, 200))
    const { people } = look
    const kinds = people < 9000 ? ['house_a', 'house_b', 'house_c'] : people < 70_000 ? ['apt_low_b', 'office_a', 'house_b'] : ['apt_low_b', 'office_a', 'office_c', 'apt_high_b']
    const step = people < 9000 ? 26 : 56
    for (let row = 0; row < 2; row++) for (let x = x0 + 10; x < x1; x += step) kit.put(`models/${kinds[Math.floor(hash(x, row * 3.3) * kinds.length)]}`, x + hash(x, row) * 8, y - 0.1, 124 + row * 58, PI, { noShadow: true })
    for (let i = 0; i < (rich ? 26 : 14); i++) kit.put('models/maple', x0 + hash(i, 11) * wide, y - 0.1, 104 + hash(i, 12) * 5, i, { noShadow: true, scale: 0.8 + hash(i, 13) * 0.4 })
  }

  private stands() {
    const { plan, f, look } = this
    const { level } = look
    const eye = 1.68
    const up = level > 1 ? 1 : 0
    const add = (name: string, floor: number, at: Spot3, to: Spot3) => plan.spots.push({ name, floor, at, look: to })
    add('Check-in', 0, [3.4, eye + 0.3, 77.6], [-3.4, 3.1, 64])
    add('Counters', 0, [-3.4, eye, 71.6], [-20, 1.9, 65])
    if (level > 1) add('Bags', 0, level > 2 ? [19, eye + 0.1, 48.6] : [5, eye + 0.1, 48.6], level > 2 ? [3, 1.5, 40.6] : [-12, 1.5, 40.6])
    add('Safety check', up, level > 1 ? [28.8, f + eye + 0.3, 57.6] : [1.6, eye + 0.1, 57], level > 1 ? [20, f + 1.3, 48] : [-1.4, 1.5, 47])
    add('Shops', up, level > 1 ? [-9, f + eye + 0.1, 36.8] : [-18, eye + 0.1, 36.8], level > 1 ? [4, f + 1.8, 46] : [-29, 1.9, 46])
    add(level > 1 ? 'Gates 1 to 4' : 'Gates', up, level > 1 ? [30, f + eye + 0.2, 42.6] : [30, eye + 0.2, 41.6], level > 1 ? [-10, f + 1.7, 31] : [-6, 1.7, 30])
    add('At the window', up, [-36, f + eye, 31.5], [-22, f + (level > 1 ? -1.6 : 1.8), 6])
    if (level > 2) {
      add('Food court', 1, [170, f + eye + 0.2, 44.6], [146, f + 1.6, 55])
      add('Gates 5 to 8', 1, [206, f + eye + 0.2, 42.6], [150, f + 1.8, 31])
      add('Runways', 1, [264, f + eye + 0.1, 31.3], [222, f - 7, -70])
    }
    if (level > 3) {
      const cx = (SECOND[0] + SECOND[1]) / 2
      add('Second hall', 2, [cx + 4, eye + 0.4, 77.6], [cx - 5, 4, 62])
      add('Passports', 2, [cx + 26, f + eye + 0.3, 58], [cx + 20, f + 1.4, 48])
      add('Lounge', 2, [cx + 13.4, f + eye + 0.1, 53.2], [cx - 5, f + 1.1, 47.6])
      add('Gates 9 to 12', 2, [cx + 58, f + eye + 0.2, 42.6], [cx, f + 1.8, 31])
    }
  }
}

/** Half a circle at one end of a belt. */
const arcPoints = (r: number, side: number, from: number): Point[] =>
  Array.from({ length: 13 }, (_, i): Point => {
    const a = from - PI / 2 + (PI * i) / 12
    return [(from ? -side : side) + Math.cos(a) * r, Math.sin(a) * r]
  })
