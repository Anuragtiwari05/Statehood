import * as THREE from 'three'
import { COLOURS, type Design } from '../game/bridges'
import { Builder } from './built'
import type { Spot3 } from './roomKit'

// Every bridge is made here from its design.
// x runs along the bridge from bank to bank, z goes across it, y is 0 on the water.

export interface Span {
  /** Metres from end to end. A little of it lies on the land. */
  long: number
  /** Half of the road or of the tracks. */
  half: number
  /** Height of the road. */
  deck: number
  rail: boolean
}
type Line = (x: number) => number

const DARK = '#3b4348'
const CONCRETE = '#c2bcae'
const STONE = '#d3c3a0'
const BRICK = '#b58a66'
const CABLE = '#dfe3e2'
const WARM = '#ffdca0'
const { PI } = Math

export function bridgeBody(d: Design, s: Span): Builder {
  return new Bridge(d, s).b
}

class Bridge {
  readonly b = new Builder()
  private paint: string
  private pale: string
  /** Edge of the footpath, and the plane of cables, ribs and trusses beside it. */
  private edge: number
  private out: number
  private end: number
  /** Points for lights along the great lines of the bridge. */
  private pearls: Spot3[] = []
  /** Lines of light that follow the towers, ribs or piers. */
  private lines: [Spot3, Spot3][] = []

  constructor(private d: Design, private s: Span) {
    this.paint = COLOURS[d.colour][1]
    this.pale = `#${new THREE.Color(this.paint).lerp(new THREE.Color('#f4f0e6'), 0.55).getHexString()}`
    this.edge = s.half + (s.rail ? 0.4 : 1.5)
    this.out = this.edge + 0.75
    this.end = s.long / 2
    this[d.type]()
    this.deck()
    this.railing()
    this.lights()
  }

  // Tools

  private pair(draw: (side: number) => void) {
    for (const side of [-1, 1]) draw(side)
  }
  /** A thin flat bar in the plane of a railing or a wall. */
  private flat(x0: number, y0: number, x1: number, y1: number, z: number, w: number, color: string) {
    const [dx, dy] = [x1 - x0, y1 - y0]
    const long = Math.hypot(dx, dy) || 1
    const [px, py] = [(-dy / long) * w * 0.5, (dx / long) * w * 0.5]
    this.b.skin('steel', color, [[[x0 + px, y0 + py, z], [x0 - px, y0 - py, z]], [[x1 + px, y1 + py, z], [x1 - px, y1 - py, z]]])
  }
  /** A long body whose lower edge follows a line. */
  private girder(surface: 'stone' | 'steel', color: string, xs: number[], top: Line, below: Line, z0: number, z1: number) {
    const row = (f: (x: number) => Spot3) => xs.map(f)
    this.b.skin(surface, color, [row((x) => [x, top(x), z1]), row((x) => [x, below(x), z1])])
    this.b.skin(surface, color, [row((x) => [x, below(x), z0]), row((x) => [x, top(x), z0])])
    this.b.skin(surface, color, [row((x) => [x, below(x), z1]), row((x) => [x, below(x), z0])])
    this.b.skin(surface, color, [row((x) => [x, top(x), z0]), row((x) => [x, top(x), z1])])
  }
  private along(from: number, to: number, step: number) {
    const n = Math.max(1, Math.round((to - from) / step))
    return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
  }
  /** A foot in the water that parts the stream. */
  private foot(x: number, wide: number, z: number, top: number, color = CONCRETE) {
    const { b } = this
    b.box('stone', color, [x - wide / 2, -8, -z], [x + wide / 2, top, z])
    this.pair((s) => b.pipe('stone', color, [x, -8, s * z], [x, top, s * z], wide / 2, wide / 2, 12).add('stone', color, new THREE.CircleGeometry(wide / 2, 12).rotateX(-PI / 2).translate(x, top, s * z)))
    b.box('stone', '#a49c8c', [x - wide / 2 - 0.35, top - 0.5, -z - wide / 2 - 0.2], [x + wide / 2 + 0.35, top + 0.02, z + wide / 2 + 0.2])
  }
  /** A small round roof on four posts, as on old palaces. */
  private dome(x: number, y: number, z: number, r: number) {
    const { b, paint } = this
    b.box('stone', STONE, [x - r, y, z - r], [x + r, y + 0.35, z + r])
    for (const p of [-0.72, 0.72]) for (const q of [-0.72, 0.72]) b.pipe('stone', STONE, [x + p * r, y + 0.3, z + q * r], [x + p * r, y + r * 1.7, z + q * r], r * 0.13, r * 0.13, 6)
    b.box('stone', STONE, [x - r * 1.18, y + r * 1.7, z - r * 1.18], [x + r * 1.18, y + r * 1.88, z + r * 1.18])
    b.add('steel', paint, new THREE.SphereGeometry(r * 0.92, 12, 7, 0, PI * 2, 0, PI / 2).scale(1, 1.15, 1).translate(x, y + r * 1.88, z))
    b.pipe('steel', '#d8b04a', [x, y + r * 2.9, z], [x, y + r * 3.7, z], r * 0.07, 0.01, 5)
  }

  // Road, ends and railings

  private deck() {
    const { b, end, edge } = this
    const { deck, rail } = this.s
    b.box('stone', '#8f8c84', [-end, deck - 0.6, -edge], [end, deck - 0.1, edge], 12)
    if (!rail) this.pair((s) => b.box('stone', '#bdb6a6', [-end, deck - 0.2, Math.min(s * edge, s * this.s.half)], [end, deck + 0.13, Math.max(s * edge, s * this.s.half)], 12))
    this.pair((s) => b.box('steel', this.d.type === 'arch' && this.d.shape === 4 ? STONE : this.paint, [-end, deck - 0.85, s * (edge + 0.12) - 0.14], [end, deck + 0.2, s * (edge + 0.12) + 0.14], 12))
    // The ends stand on the banks.
    this.pair((s) => b.box('stone', CONCRETE, [s > 0 ? end - 8 : -end, -5, -edge - 0.4], [s > 0 ? end : -end + 8, deck - 0.25, edge + 0.4]))
  }

  private railing() {
    const { b, end, paint, pale } = this
    const y = this.s.deck + 0.2
    const wide = this.along(-end, end, 3)
    const color = this.d.colour === 1 ? '#5d6a70' : paint
    this.pair((s) => {
      const z = s * (this.edge + 0.12)
      const rail = (up: number, w: number, c = color) => b.box('steel', c, [-end, y + up - w / 2, z - w / 2], [end, y + up + w / 2, z + w / 2], 14)
      const post = (x: number, c = color, w = 0.12, h = 1.16) => b.box('steel', c, [x - w / 2, y, z - w / 2], [x + w / 2, y + h, z + w / 2])
      switch (this.d.rail) {
        case 0:
          rail(1.12, 0.12), rail(0.12, 0.07)
          wide.forEach((x) => post(x))
          for (const x of this.along(-end, end, 0.75)) this.flat(x, y + 0.1, x, y + 1.1, z, 0.06, color)
          break
        case 1:
          rail(1.12, 0.12), rail(0.12, 0.08)
          wide.forEach((x, n) => {
            post(x)
            if (!n) return
            const from = wide[n - 1]
            this.flat(from, y + 0.12, x, y + 1.1, z + 0.02, 0.08, color)
            this.flat(from, y + 1.1, x, y + 0.12, z - 0.02, 0.08, color)
          })
          break
        case 2:
          for (const up of [0.3, 0.58, 0.86]) rail(up, 0.07)
          rail(1.15, 0.15, pale)
          wide.forEach((x) => post(x, DARK, 0.16, 1.1))
          break
        case 3:
          b.box('stone', STONE, [-end, y, z - 0.2], [end, y + 0.25, z + 0.2], 14).box('stone', STONE, [-end, y + 0.95, z - 0.22], [end, y + 1.15, z + 0.22], 14)
          wide.forEach((x) => b.box('stone', STONE, [x - 0.28, y, z - 0.26], [x + 0.28, y + 1.3, z + 0.26]))
          for (const x of this.along(-end, end, 1)) this.flat(x, y + 0.2, x, y + 1, z, 0.3, '#c9b993')
          break
        case 4:
          rail(1.18, 0.09, '#d3dadc')
          b.box('glass', '#ffffff', [-end, y + 0.08, z - 0.02], [end, y + 1.1, z + 0.02], 14)
          wide.forEach((x) => post(x, '#aab4b8', 0.09, 1.15))
          break
        default:
          rail(1.12, 0.1), rail(0.1, 0.1)
          for (const x of wide) {
            post(x)
            if (x > end - 2) continue
            const points = Array.from({ length: 11 }, (_, k): [number, number] => [x + 1.5 + Math.cos((k / 10) * PI * 2) * 0.48, y + 0.6 + Math.sin((k / 10) * PI * 2) * 0.42])
            points.forEach(([px, py], k) => k && this.flat(points[k - 1][0], points[k - 1][1], px, py, z, 0.08, color))
          }
      }
    })
  }

  private lights() {
    const { b, end, edge } = this
    const { deck } = this.s
    // Outside of the steel beams, where everybody can see it
    const side = this.d.type === 'truss' ? this.out + 0.44 : edge + 0.34
    const glow = (at: Spot3, color: string) => b.glows.push({ at, color })
    const posts = (step: number) => {
      for (const x of this.along(-end + 6, end - 6, step))
        this.pair((s) => {
          const z = s * (edge + 0.12)
          b.pipe('steel', DARK, [x, deck, z], [x, deck + 6.6, z], 0.1, 0.06, 6).beam('steel', DARK, [x, deck + 6.6, z], [x, deck + 6.9, z - s * 1.8], 0.09)
          b.box('lamp', WARM, [x - 0.25, deck + 6.7, z - s * 1.8 - 0.5], [x + 0.25, deck + 6.84, z - s * 1.8 + 0.5])
          glow([x, deck + 6.5, z - s * 1.8], WARM)
        })
    }
    const band = (color: string) =>
      this.pair((s) => {
        b.box('lamp', color, [-end, deck - 1.1, s * side - 0.1], [end, deck - 0.75, s * side + 0.1], 14)
        for (const x of this.along(-end + 1, end - 1, 3)) glow([x, deck - 0.9, s * (side + 0.26)], color)
      })
    switch (this.d.lights) {
      case 0:
        return posts(24)
      case 1:
        return void band('#3aa8ff')
      case 2:
        // Pearls on the cables, the arch or the top of the frame
        for (const [x, y, z] of this.pearls) {
          b.add('lamp', '#fff3d6', new THREE.OctahedronGeometry(0.4).translate(x, y, z))
          glow([x, y, z], '#fff0cf')
        }
        return
      case 3:
        for (const [from, to] of this.lines) {
          b.beam('lamp', '#ffc65e', from, to, 0.26)
          const n = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 3))
          for (let i = 0; i < n; i++) glow([0, 1, 2].map((k) => from[k] + ((to[k] - from[k]) * (i + 0.5)) / n) as Spot3, '#ffb648')
        }
        return posts(40)
      case 4:
        band('#b04dff')
        for (const x of this.along(-end + 5, end - 5, 12)) this.pair((s) => (b.box('lamp', '#ff6ad0', [x - 0.6, deck - 0.75, s * side - 0.1], [x + 0.6, deck - 0.35, s * side + 0.1]), glow([x, deck - 0.5, s * (side + 0.36)], '#ff6ad0')))
        return
      default:
        for (const x of this.along(-end + 2, end - 2, 6)) this.pair((s) => (b.box('lamp', '#e9f6ff', [x - 0.6, deck + 1.3, s * (edge + 0.12) - 0.14], [x + 0.6, deck + 1.5, s * (edge + 0.12) + 0.14]), glow([x, deck + 1.5, s * (edge + 0.12)], '#cfe9ff')))
    }
  }

  /** Beams under the road that hang on the cables or ribs. */
  private crossbeams(xs: number[], color = DARK) {
    const { deck } = this.s
    for (const x of xs) this.b.box('steel', color, [x - 0.2, deck - 1.25, -this.out - 0.25], [x + 0.2, deck - 0.6, this.out + 0.25])
  }

  // Suspension bridge

  private susp() {
    const { b, d, end, out, pale } = this
    const { deck } = this.s
    const at = end * 0.58
    const high = at * 2 * [0.2, 0.26, 0.33][d.height]
    const top = deck + high
    const low = deck + [1.6, high * 0.42, 2.2][d.curve]
    /** Height of the cable. The side spans go down to the banks. */
    const cable: Line = (x) => {
      const a = Math.abs(x)
      if (a <= at) return low + (top - low) * (a / at) ** 2
      const k = (a - at) / (end - 1 - at)
      return top + (deck + 0.8 - top) * k - (d.curve === 2 ? 0 : 4 * high * 0.07 * k * (1 - k))
    }
    const xs = [...this.along(-end + 1, -at, 5), ...this.along(-at, at, 5).slice(1), ...this.along(at, end - 1, 5).slice(1)]
    this.pair((s) => {
      for (let i = 1; i < xs.length; i++) b.pipe('steel', d.colour === 4 ? CABLE : pale, [xs[i - 1], cable(xs[i - 1]), s * out], [xs[i], cable(xs[i]), s * out], 0.24, 0.24, 6)
      b.box('stone', CONCRETE, [s * (end - 3.4), -4, -out - 1.6], [s * end, deck + 1.6, -out + 0.9]).box('stone', CONCRETE, [s * (end - 3.4), -4, out - 0.9], [s * end, deck + 1.6, out + 1.6])
    })
    const every = this.along(-end + 8, end - 8, 5).filter((x) => Math.abs(Math.abs(x) - at) > 1.5 && (d.curve !== 2 || Math.abs(x) < at))
    this.crossbeams(this.along(-end + 8, end - 8, 5))
    const hang = (x0: number, x1: number, r = 0.055) => this.pair((s) => b.pipe('steel', CABLE, [x0, cable(x0), s * out], [x1, deck - 0.7, s * out], r, r, 4))
    every.forEach((x, n) => {
      if (d.pattern === 0) hang(x, x)
      if (d.pattern === 1) hang(x, x - 2.5), hang(x, x + 2.5)
      if (d.pattern === 2) hang(x, x)
      if (d.pattern === 3 && every[n + 1] - x < 6) hang(x, every[n + 1]), hang(every[n + 1], x)
      this.pair((s) => this.pearls.push([x, cable(x) + 0.4, s * out]))
    })
    if (d.pattern === 2) for (const t of [-at, at]) for (const k of [8, 14, 20, 26]) for (const w of [-1, 1]) if (Math.abs(t + w * k) < end - 3) this.pair((s) => b.pipe('steel', CABLE, [t, top - 0.8, s * out], [t + w * k, deck, s * out], 0.08, 0.08, 4))
    for (const x of [-at, at]) {
      this.foot(x, 6.4, out + 0.6, deck - 1.3)
      this.gate(x, deck - 1.4, top, d.shape)
    }
  }

  /** Towers that people drive through. */
  private gate(x: number, from: number, top: number, shape: number) {
    const { b, out, paint, pale } = this
    const { deck } = this.s
    const z = out
    const [side, lean] = [[2.5, 1.2, 1.75, 1.25, 1.7][shape], shape === 3 ? 0.72 : 1]
    for (const p of [-side, side]) this.pair((s) => this.lines.push([[x + p, deck + 1, s * z * (shape === 3 ? 1.1 : 1)], [x + p, top - 1.2, s * z * lean]]))
    if (shape === 0) {
      // Stone with a pointed arch
      const inner = this.edge + 0.1
      const legs = Math.max(1.5, (z + 1.5 - inner) / 1)
      this.pair((s) => {
        const [a, c] = [s * inner, s * (inner + legs + 0.9)]
        b.box('stone', STONE, [x - 2.4, from, Math.min(a, c)], [x + 2.4, top - 0.8, Math.max(a, c)]).box('stone', BRICK, [x - 2.7, deck + (top - deck) * 0.5, Math.min(a, c) - 0.2], [x + 2.7, deck + (top - deck) * 0.5 + 0.7, Math.max(a, c) + 0.2])
      })
      const arch = deck + (top - deck) * 0.62
      const rise = Math.min(inner, (top - arch) * 0.72)
      const n = 7
      const under = (k: number) => arch + rise * (1 - (Math.abs(k) / n) ** 1.7)
      const zs = Array.from({ length: n * 2 + 1 }, (_, i) => i - n)
      for (const p of [-2.4, 2.4]) b.skin('stone', STONE, [zs.map((k): Spot3 => [x + p, top - 0.8, (k / n) * inner]), zs.map((k): Spot3 => [x + p, under(k), (k / n) * inner])])
      b.skin('stone', BRICK, [zs.map((k): Spot3 => [x - 2.4, under(k), (k / n) * inner]), zs.map((k): Spot3 => [x + 2.4, under(k), (k / n) * inner])])
      const w = inner + legs + 0.9
      b.box('stone', STONE, [x - 2.9, top - 0.9, -w - 0.4], [x + 2.9, top, w + 0.4])
      for (const q of this.along(-w, w, 2.4)) b.box('stone', STONE, [x - 2.9, top, q - 0.5], [x + 2.9, top + 0.9, q + 0.5])
      return
    }
    if (shape === 1) {
      this.pair((s) => b.box('steel', paint, [x - 1.1, from, s * z - 0.85], [x + 1.1, top, s * z + 0.85]).box('steel', pale, [x - 1.4, top, s * z - 1.1], [x + 1.4, top + 0.7, s * z + 1.1]))
      for (const k of [0.42, 0.7, 0.97]) b.box('steel', paint, [x - 0.8, deck + (top - deck) * k - 1.1, -z], [x + 0.8, deck + (top - deck) * k, z])
      for (const [k, l] of [[0.44, 0.66], [0.72, 0.92]]) this.pair((s) => b.beam('steel', paint, [x, deck + (top - deck) * k, s * z], [x, deck + (top - deck) * l, -s * z], 0.5))
      return
    }
    if (shape === 2) {
      // Each part is a little smaller than the one below.
      const parts = [0, 0.36, 0.64, 0.86, 1.05]
      for (let i = 0; i < 4; i++) {
        const [y0, y1] = [i ? deck + (top - deck) * parts[i] : from, deck + (top - deck) * parts[i + 1]]
        const w = 1.7 - i * 0.28
        this.pair((s) => {
          b.box('steel', paint, [x - w, y0, s * z - w * 0.72], [x + w, y1, s * z + w * 0.72])
          for (const p of [-0.45, 0.45]) b.box('steel', pale, [x + p * w - 0.12, y0 + 0.5, s * z - w * 0.72 - 0.08], [x + p * w + 0.12, y1 - 0.5, s * z + w * 0.72 + 0.08])
        })
        if (i) b.box('steel', paint, [x - w * 0.7, y0 - 1.7 + i * 0.2, -z], [x + w * 0.7, y0, z]).box('steel', pale, [x - w * 0.75, y0 - 0.95, -z + 1.4], [x + w * 0.75, y0 - 0.7, z - 1.4])
      }
      return
    }
    if (shape === 3) {
      // Legs that lean to each other over the road
      const k = 0.72
      this.pair((s) => b.beam('steel', paint, [x, from, s * (z + 1.6)], [x, top, s * z * k], 1.5, 2.1).beam('steel', pale, [x, top, s * z * k], [x, top - 0.4, s * z], 0.5, 0.9))
      b.box('steel', paint, [x - 0.9, top - 1.6, -z * k], [x + 0.9, top + 0.3, z * k])
      const y = deck + (top - deck) * 0.5
      b.box('steel', paint, [x - 0.7, y, -z * 0.9], [x + 0.7, y + 1, z * 0.9])
      for (const p of [-0.5, 0, 0.5]) b.pipe('steel', pale, [x, y + 1, p * z], [x, top - 1.6, p * z], 0.14, 0.14, 5)
      return
    }
    // Round columns with rings and domes
    this.pair((s) => {
      b.pipe('stone', STONE, [x, from, s * z], [x, top - 0.4, s * z], 1.6, 1.15, 14)
      for (const k of [0.02, 0.33, 0.66, 0.97]) b.pipe('steel', paint, [x, deck + (top - deck) * k - 0.5, s * z], [x, deck + (top - deck) * k + 0.1, s * z], 1.85 - k * 0.45, 1.85 - k * 0.45, 14)
      this.dome(x, top - 0.4, s * z, 1.7)
    })
    for (const k of [0.6, 0.94]) b.box('stone', STONE, [x - 0.6, deck + (top - deck) * k - 1.3, -z], [x + 0.6, deck + (top - deck) * k - 0.2, z]).box('steel', paint, [x - 0.66, deck + (top - deck) * k - 0.95, -z], [x + 0.66, deck + (top - deck) * k - 0.6, z])
  }

  // Cable bridge

  private cable() {
    const { b, d, end, out, pale } = this
    const { deck } = this.s
    const two = d.curve === 0
    const lean = d.curve === 2 ? -1 : 0
    const towers = two ? [-end * 0.52, end * 0.52] : lean ? [-end * 0.3] : [0]
    const reach = two ? end * 0.5 : end * 0.94
    const high = reach * (two ? [0.62, 0.78, 0.96] : [0.46, 0.56, 0.68])[d.height]
    const top = deck + high
    this.crossbeams(this.along(-end + 8, end - 8, 7), this.paint)
    for (const t of towers) {
      const slope = lean * 0.3
      const on = (y: number) => t + (y - deck) * slope
      /** How far the tower stands from the middle at this height, where the cables begin. */
      const side: Line = (y) => {
        const k = Math.max(0, Math.min(1, (y - deck) / high))
        if (d.shape === 1) return out
        if (d.shape === 0) return Math.max(0.5, out * (1 - k))
        if (d.shape === 2 || d.shape === 3) return k > 0.55 ? 0.4 : out * (1 - k / 0.55) + 0.4
        return out * Math.sqrt(Math.max(0.01, 1 - k ** 2.4)) + 0.2
      }
      this.foot(t, 6.6, out + 1.2, deck - 1.5)
      this.mast(on, side, top)
      const ys = this.along(deck + 1, top, high / 9)
      const wide = [1.45, 1.4, 1.45, 1.45, 1.35][d.shape]
      for (const p of [-wide, wide]) this.pair((s) => ys.forEach((y, i) => i && this.lines.push([[on(ys[i - 1]) + p, ys[i - 1], s * (side(ys[i - 1]) + 0.5)], [on(y) + p, y, s * (side(y) + 0.5)]])))
      const n = Math.round(reach / 7.5)
      for (const w of [-1, 1]) {
        const far = w > 0 ? Math.min(reach, end - 5 - t) : Math.min(reach, end - 5 + t)
        for (let i = 1; i <= n; i++) {
          const k = i / n
          const x = t + w * (4 + (far - 4) * k)
          const up = d.pattern === 0 ? 0.94 - (1 - k) * 0.08 : d.pattern === 1 ? 0.24 + 0.72 * k : d.pattern === 2 ? 0.58 + 0.38 * k : 0.95 - 0.55 * k
          const y = deck + high * up
          this.pair((s) => {
            b.pipe('steel', d.colour === 1 || d.colour === 10 ? pale : i % 2 && d.colour > 5 ? pale : CABLE, [on(y), y, s * side(y)], [x, deck - 0.2, s * out], 0.085, 0.085, 5)
            this.pearls.push([(on(y) + x) / 2, (y + deck) / 2, (s * (side(y) + out)) / 2], [x, deck + 0.3, s * out])
          })
        }
      }
    }
  }

  private mast(on: Line, side: Line, top: number) {
    const { b, d, out, paint, pale } = this
    const { deck } = this.s
    const base = deck - 1.6
    const high = top - deck
    const white = d.colour % 2 ? CONCRETE : paint
    const surface = d.colour % 2 ? 'stone' : 'steel'
    const cross = (y: number, half: number, w = 1.2) => b.beam(surface, white, [on(y), y, -half], [on(y), y, half], w, 1)
    if (d.shape === 1) {
      this.pair((s) => {
        b.beam(surface, white, [on(base), base, s * (out + 0.7)], [on(top + 1.5), top + 1.5, s * (out + 0.7)], 1.5, 2.3)
        b.beam('steel', paint, [on(top + 1.4), top + 1.4, s * (out + 0.7)], [on(top + 4), top + 4, s * (out + 0.7)], 0.8, 1.2)
      })
      cross(deck + high * 0.62, out)
      return
    }
    if (d.shape === 0) {
      this.pair((s) => b.beam(surface, white, [on(base), base, s * (out + 1.1)], [on(top + 1), top + 1, s * 0.5], 1.5, 2.4))
      cross(deck + high * 0.45, out * 0.56)
      b.beam('steel', paint, [on(top), top, 0], [on(top + 6), top + 6, 0], 0.7)
      return
    }
    if (d.shape === 2 || d.shape === 3) {
      const neck = deck + high * 0.55
      if (d.shape === 2) this.pair((s) => b.beam(surface, white, [on(base), base, s * (out + 1.1)], [on(neck), neck, s * 0.4], 1.6, 2.3))
      else this.pair((s) => b.beam(surface, white, [on(base - 4), base - 4, s * 1.6], [on(deck + 1.2), deck + 1.2, s * (out + 1.2)], 1.6, 2.3).beam(surface, white, [on(deck + 1), deck + 1, s * (out + 1.2)], [on(neck), neck, s * 0.4], 1.5, 2.2))
      b.beam(surface, white, [on(neck - 0.8), neck - 0.8, 0], [on(top + 1.5), top + 1.5, 0], 1.7, 2.6).beam('steel', paint, [on(top + 1.5), top + 1.5, 0], [on(top + 5), top + 5, 0], 0.9)
      b.beam('steel', pale, [on(neck + 1), neck + 1, 0], [on(top), top, 0], 1.9, 0.7)
      return
    }
    // One great ring over the road
    const ys = Array.from({ length: 13 }, (_, i) => deck + high * Math.sin((i / 12) * (PI / 2)))
    this.pair((s) => {
      b.beam(surface, white, [on(base), base, s * (out + 0.9)], [on(deck), deck, s * (out + 0.7)], 1.6, 2.2)
      for (let i = 1; i < ys.length; i++) b.beam(surface, white, [on(ys[i - 1]), ys[i - 1], s * (side(ys[i - 1]) + 0.5)], [on(ys[i]), ys[i], s * (i === 12 ? 0 : side(ys[i]) + 0.5)], 1.5, 2.1)
    })
    b.beam('steel', paint, [on(top), top, 0], [on(top + 5), top + 5, 0], 0.7)
  }

  // Arch bridge

  private arch() {
    const { b, d, end, out, paint, pale } = this
    const { deck } = this.s
    if (d.shape === 4) return this.stones()
    const parts = d.curve === 2 ? 2 : 1
    const from = end - 7
    const half = from / parts
    const rise = half * 2 * [0.2, 0.26, 0.33][d.height] * (parts > 1 ? 1.15 : 1)
    const lean = d.shape === 2 ? 0.55 : 0
    for (let p = 0; p < parts; p++) {
      const mid = parts === 1 ? 0 : (p ? 1 : -1) * half
      const at = (k: number) => deck - 0.6 + rise * (d.curve === 1 ? 1 - Math.abs(k) ** 3.2 : 1 - k * k)
      /** The ribs come nearer to each other above. */
      const z = (y: number) => out * (1 - lean * Math.max(0, (y - deck) / rise))
      const ks = this.along(-1, 1, 1 / 13)
      const spot = (k: number, s: number, up = 0): Spot3 => [mid + k * half, at(k) + up, s * z(at(k) + up)]
      this.pair((s) => {
        for (let i = 1; i < ks.length; i++) {
          const [a, c] = [spot(ks[i - 1], s), spot(ks[i], s)]
          if (d.shape === 1) b.pipe('steel', paint, a, c, 0.75, 0.75, 9)
          else if (d.shape === 3) {
            const [e, g] = [spot(ks[i - 1], s, -1.9), spot(ks[i], s, -1.9)]
            b.beam('steel', paint, a, c, 0.6, 0.45).beam('steel', paint, e, g, 0.6, 0.45).beam('steel', pale, i % 2 ? a : e, i % 2 ? g : c, 0.25)
          } else b.beam('steel', paint, a, c, 1.1, 1.5).beam('steel', pale, [a[0], a[1], a[2] + s * 0.5], [c[0], c[1], c[2] + s * 0.5], 0.25, 0.5)
          if (i % 2) this.pearls.push([a[0], a[1] + 1.1, a[2]])
          this.lines.push([[a[0], a[1] + 0.3, a[2] + s * 0.85], [c[0], c[1] + 0.3, c[2] + s * 0.85]])
        }
      })
      // Beams between the two ribs, high enough for lorries
      ks.forEach((k, i) => {
        const y = at(k)
        if (y < deck + 6.5) return
        b.beam('steel', paint, spot(k, -1), spot(k, 1), 0.5, 0.7)
        if (i < ks.length - 1 && at(ks[i + 1]) > deck + 6.5 && d.height !== 1) b.beam('steel', pale, spot(k, i % 2 ? 1 : -1), spot(ks[i + 1], i % 2 ? -1 : 1), 0.28)
      })
      const xs = this.along(mid - half + 5, mid + half - 5, 5.6)
      this.crossbeams(xs)
      const hang = (x0: number, x1: number, r = 0.07) => {
        const k = (x0 - mid) / half
        if (at(k) < deck + 1.5) return
        this.pair((s) => b.pipe('steel', CABLE, spot(k, s, -0.4), [x1, deck - 0.5, s * out], r, r, 4))
      }
      xs.forEach((x, n) => {
        if (d.pattern === 0) hang(x, x, 0.09)
        if (d.pattern === 1) hang(x, Math.max(mid - half + 3, x - 11)), hang(x, Math.min(mid + half - 3, x + 11))
        if (d.pattern === 2) hang(x, x - 2.8), hang(x, x + 2.8)
        if (d.pattern === 3 && n % 2 === 0) hang(x - 0.6, x - 0.6), hang(x + 0.6, x + 0.6)
      })
    }
    for (const x of parts === 1 ? [-from, from] : [-from, 0, from]) this.foot(x, 5.5, out + 0.6, deck - 1)
  }

  /** Old stone arches below the road, with small towers over the piers. */
  private stones() {
    const { b, d, end, edge } = this
    const { deck } = this.s
    const count = [Math.round((end * 2) / 34), Math.round((end * 2) / 46), Math.round((end * 2) / 25)][d.curve]
    const [from, wide] = [-end + 5, (end * 2 - 10) / count]
    const pier = 3.4
    const xs: number[] = []
    for (let i = 0; i < count; i++) {
      const [a, c] = [from + i * wide + pier / 2, from + (i + 1) * wide - pier / 2]
      xs.push(a - pier / 2, a - 0.001, ...this.along(a, c, (c - a) / 14), c + 0.001)
    }
    xs.push(-from)
    const below: Line = (x) => {
      const i = Math.min(count - 1, Math.floor((x - from) / wide))
      const k = (x - (from + (i + 0.5) * wide)) / ((wide - pier) / 2)
      return Math.abs(k) > 1 ? -8 : -0.6 + (deck - 1) * Math.sqrt(1 - k * k)
    }
    const z = edge + 0.35
    this.girder('stone', STONE, xs, () => deck - 0.15, below, -z, z)
    for (let i = 0; i <= count; i++) {
      const x = from + i * wide
      this.foot(x, pier + 0.6, z + 0.6, 1.2, '#b3a583')
      this.pair((s) => {
        b.box('stone', STONE, [x - 1.2, 1, s * z - 0.7], [x + 1.2, deck + 1.5, s * z + 0.7])
        if (d.height === 1) this.dome(x, deck + 1.4, s * (z + 0.3), 1.2)
        if (d.height === 2) {
          b.box('stone', STONE, [x - 1, deck + 1.4, s * (z + 0.3) - 1], [x + 1, deck + 6.5, s * (z + 0.3) + 1]).box('steel', this.paint, [x - 1.15, deck + 3.4, s * (z + 0.3) - 1.15], [x + 1.15, deck + 3.9, s * (z + 0.3) + 1.15])
          this.dome(x, deck + 6.5, s * (z + 0.3), 1.35)
        }
        this.pearls.push([x, deck + [2, 4.4, 9.6][d.height], s * (z + 1.6)])
      })
      for (const p of [-1.22, 1.22]) this.pair((s) => this.lines.push([[x + p, 1.4, s * (z + 0.75)], [x + p, deck + 1.4, s * (z + 0.75)]]))
      if (d.height === 2) this.pair((s) => this.lines.push([[x, deck + 1.4, s * (z + 1.35)], [x, deck + 6.4, s * (z + 1.35)]]))
      if (i === count) break
      const mid = x + wide / 2
      this.pair((s) => {
        const face = s * (z + 0.03)
        const disc = (px: number, py: number, r: number) => b.add('stone', '#6b5f49', new THREE.CircleGeometry(r, 14).rotateY(s > 0 ? 0 : PI).translate(px, py, face))
        if (d.pattern === 1) disc(x, 3.1, 0.75), this.ring(mid, wide - pier, deck, face)
        if (d.pattern === 2) for (const p of [-1, 1]) disc(x + p * 2.3, deck - 1.1, 0.42), disc(x + p * 3.6, deck - 0.9, 0.3)
        if (d.pattern === 3) this.ring(mid, wide - pier, deck, face), this.flat(x - wide / 2, deck - 0.7, x + wide / 2, deck - 0.7, face, 0.35, BRICK)
      })
    }
    this.pair((s) => b.box('stone', BRICK, [-end, deck - 0.45, s * (z + 0.1) - 0.14], [end, deck - 0.12, s * (z + 0.1) + 0.14], 14))
  }
  /** A row of darker stones around an arch. */
  private ring(mid: number, wide: number, deck: number, z: number) {
    const spot = (a: number): [number, number] => [mid - Math.cos(a) * (wide / 2 + 0.25), -0.6 + Math.sin(a) * (deck - 0.75)]
    for (let i = 1; i <= 14; i++) {
      const [a, c] = [spot((PI * (i - 1)) / 14), spot((PI * i) / 14)]
      this.flat(...a, ...c, z, 0.45, BRICK)
    }
  }

  // Steel frame

  private truss() {
    const { b, d, end, out, paint, pale } = this
    const { deck } = this.s
    const from = end - 6
    const count = Math.max(1, Math.round((from * 2) / 58))
    const wide = (from * 2) / count
    const high = [6.8, 8.6, 11][d.height]
    const cells = Math.round(wide / 7 / 2) * 2
    const step = wide / cells
    const y0 = deck - 0.9
    const steel = d.colour === 9 ? pale : paint
    for (let p = 0; p < count; p++) {
      const x0 = -from + p * wide
      /** Height of the upper beam over the road, for each post. */
      const top = (i: number) => {
        const k = (i / cells) * 2 - 1
        if (d.curve === 1) return deck + high * (0.72 + 0.62 * (1 - k * k))
        if (d.curve === 2) return deck + high * (0.86 + 0.75 * Math.abs(k) ** 1.8)
        return deck + high
      }
      const slope = d.shape === 1
      const first = slope ? 1 : 0
      const post = (i: number, s: number, up: boolean): Spot3 => [x0 + i * step, up ? top(i) : y0, s * out]
      this.pair((s) => {
        b.box('steel', steel, [x0, y0 - 0.35, s * out - 0.35], [x0 + wide, y0 + 0.35, s * out + 0.35], 20)
        for (let i = first; i < cells - first; i++) b.beam('steel', steel, post(i, s, true), post(i + 1, s, true), 0.65)
        if (slope) b.beam('steel', steel, post(0, s, false), post(1, s, true), 0.65).beam('steel', steel, post(cells, s, false), post(cells - 1, s, true), 0.65)
        for (let i = 0; i <= cells; i++) {
          if (slope && (i === 0 || i === cells)) continue
          if (d.pattern !== 1 || i === 0 || i === cells) b.beam('steel', steel, post(i, s, false), post(i, s, true), 0.42)
          this.pearls.push([x0 + i * step, top(i) + 0.6, s * out])
        }
        for (let i = first; i < cells - first; i++) {
          const left = i < cells / 2
          if (d.pattern === 0) b.beam('steel', pale, post(left ? i : i + 1, s, true), post(left ? i + 1 : i, s, false), 0.36)
          if (d.pattern === 1) b.beam('steel', steel, post(i + (i % 2 ? 1 : 0), s, true), post(i + (i % 2 ? 0 : 1), s, false), 0.5)
          if (d.pattern === 2) b.beam('steel', pale, post(i, s, true), post(i + 1, s, false), 0.32).beam('steel', pale, post(i, s, false), post(i + 1, s, true), 0.32)
          if (d.pattern === 3) {
            const m: Spot3 = [x0 + (left ? i + 1 : i) * step, (y0 + top(left ? i + 1 : i)) / 2, s * out]
            const j = left ? i : i + 1
            b.beam('steel', pale, post(j, s, true), m, 0.32).beam('steel', pale, post(j, s, false), m, 0.32)
          }
        }
      })
      this.crossbeams(Array.from({ length: cells + 1 }, (_, i) => x0 + i * step))
      for (let i = first; i <= cells - first; i++) {
        const y = top(i)
        if (y < deck + 5.4) continue
        b.box('steel', steel, [x0 + i * step - 0.2, y - 0.3, -out], [x0 + i * step + 0.2, y + 0.2, out])
        if (i < cells - first && (d.shape === 4 || i % 2)) b.beam('steel', pale, [x0 + i * step, y, -out], [x0 + (i + 1) * step, top(i + 1), out], 0.24).beam('steel', pale, [x0 + i * step, y, out], [x0 + (i + 1) * step, top(i + 1), -out], 0.24)
      }
    }
    for (let p = 0; p <= count; p++) {
      const x = -from + p * wide
      this.foot(x, p && p < count ? 4.4 : 3.6, out - 0.2, deck - 1.4)
      this.pair((s) => this.lines.push([[x, deck, s * (out + 0.42)], [x, deck + high * 0.8, s * (out + 0.42)]]))
    }
    for (const x of [-from - 2.2, from + 2.2]) {
      if (d.shape === 2) this.gate(x, deck - 1.2, deck + high + 4, 0)
      if (d.shape === 3)
        this.pair((s) => {
          b.box('stone', STONE, [x - 1.4, -4, s * (out + 0.5) - 1.4], [x + 1.4, deck + high, s * (out + 0.5) + 1.4]).box('steel', paint, [x - 1.55, deck + high * 0.6, s * (out + 0.5) - 1.55], [x + 1.55, deck + high * 0.6 + 0.6, s * (out + 0.5) + 1.55])
          this.dome(x, deck + high, s * (out + 0.5), 1.7)
        })
    }
    this.pair((s) => this.lines.push([[-from, deck + 0.35, s * (out + 0.4)], [from, deck + 0.35, s * (out + 0.4)]]))
  }

  // Beam bridge

  private beam() {
    const { b, d, end, edge, out, paint, pale } = this
    const { deck } = this.s
    const count = Math.max(2, Math.round((end * 2 - 10) / [21, 31, 42][d.height]))
    const from = end - 5
    const wide = (from * 2) / count
    const deep = [1.1, 1.4, 1.7][d.height]
    const bottom: Line = (x) => {
      const k = (((x + from) / wide) % 1) * 2 - 1
      const more = d.curve === 0 ? 0 : d.curve === 1 ? 0.9 * Math.abs(k) ** 2.4 : 2 * Math.abs(k) ** 1.7
      return deck - 0.5 - deep * (d.curve ? 0.75 : 1) - more
    }
    const xs = this.along(-from, from, d.curve ? wide / 12 : wide)
    const lines = d.pattern === 0 ? [[-edge * 0.72, edge * 0.72]] : [-0.86, -0.32, 0.32, 0.86].map((k) => [k * edge - 0.35, k * edge + 0.35])
    const [surface, color] = d.pattern === 1 || d.pattern === 3 ? (['steel', paint] as const) : (['stone', d.colour % 2 ? CONCRETE : '#d7d0c0'] as const)
    for (const [z0, z1] of lines) this.girder(surface, color, xs, () => deck - 0.4, bottom, z0, z1)
    this.pair((s) => {
      const z = s * (edge * (d.pattern === 0 ? 0.72 : 0.86) + (d.pattern === 0 ? 0 : 0.36))
      for (const x of this.along(-from, from, d.pattern === 2 ? 2.2 : 3.6)) {
        const y = bottom(x)
        if (d.pattern === 1) b.box('steel', pale, [x - 0.09, y + 0.05, Math.min(z, z + s * 0.35)], [x + 0.09, deck - 0.6, Math.max(z, z + s * 0.35)])
        if (d.pattern === 2) b.beam('stone', paint, [x, y + 0.4, z], [x, deck - 0.55, s * (edge + 0.2)], 0.3, 0.6)
        if (d.pattern === 3 && x < from - 2) this.flat(x, y + 0.2, x + 3.6, deck - 0.7, z + s * 0.06, 0.2, pale), this.flat(x, deck - 0.7, x + 3.6, y + 0.2, z + s * 0.08, 0.2, pale)
        if (d.pattern === 0 && Math.round((x + from) / 3.6) % 2 === 0) b.box('steel', paint, [x - 0.8, deck - 0.78, s * (edge + 0.2) - 0.05], [x + 0.8, deck - 0.5, s * (edge + 0.2) + 0.12])
      }
    })
    for (let i = 0; i <= count; i++) {
      const x = -from + i * wide
      const top = bottom(x + (i === count ? -0.01 : 0.01))
      this.pair((s) => this.lines.push([[x - wide * 0.3, deck - 1, s * (edge + 0.32)], [x + wide * 0.3, deck - 1, s * (edge + 0.32)]]))
      this.pearls.push([x, deck + 1.9, -edge - 0.12], [x, deck + 1.9, edge + 0.12], [x + wide / 2, deck + 1.9, -edge - 0.12], [x + wide / 2, deck + 1.9, edge + 0.12])
      if (!i || i === count) continue
      const z = edge * 0.86
      switch (d.shape) {
        case 0:
          this.foot(x, 2.6, z, top)
          break
        case 1:
          this.foot(x, 4.4, z, 0.6)
          this.pair((s) => b.pipe('stone', CONCRETE, [x, 0.4, s * z * 0.72], [x, top, s * z * 0.72], 1.15, 1.15, 14))
          b.box('stone', CONCRETE, [x - 1.3, top - 0.6, -z], [x + 1.3, top, z])
          break
        case 2:
          this.foot(x, 4, z * 0.7, 0.5)
          for (const s of [-1, 1]) for (const q of [-0.62, 0, 0.62]) b.beam('stone', CONCRETE, [x + s * 0.5, 0.3, q * z], [x + s * 3.2, top + 0.2, q * z], 1.3, 0.9)
          b.box('steel', paint, [x - 3.8, top - 0.05, -z], [x + 3.8, top + 0.25, z])
          break
        case 3:
          this.foot(x, 3, z * 0.36, top - 1.3)
          this.girder('stone', CONCRETE, [x - 1.2, x + 1.2], () => top, () => top - 0.55, -z, z)
          this.pair((s) => b.beam('stone', CONCRETE, [x, top - 1.9, s * z * 0.3], [x, top - 0.4, s * z * 0.95], 2.4, 0.7))
          break
        default:
          this.foot(x, 5, z * 0.5, 0.4)
          b.pipe('stone', CONCRETE, [x, 0.3, 0], [x, top - 1, 0], Math.min(3.2, z * 0.5), Math.min(2.8, z * 0.44), 18).pipe('stone', CONCRETE, [x, top - 1, 0], [x, top, 0], Math.min(2.8, z * 0.44), z * 0.86, 18).pipe('steel', paint, [x, 1.1, 0], [x, 1.6, 0], Math.min(3.35, z * 0.53), Math.min(3.3, z * 0.52), 18)
      }
    }
    // Two posts mark each end.
    if (out) for (const x of [-end + 1.4, end - 1.4]) this.pair((s) => b.box('stone', STONE, [x - 0.7, deck - 0.4, s * (edge + 0.5) - 0.6], [x + 0.7, deck + 2.6 + d.height * 1.4, s * (edge + 0.5) + 0.6]).box('steel', paint, [x - 0.85, deck + 2.6 + d.height * 1.4, s * (edge + 0.5) - 0.75], [x + 0.85, deck + 2.95 + d.height * 1.4, s * (edge + 0.5) + 0.75]))
  }
}
