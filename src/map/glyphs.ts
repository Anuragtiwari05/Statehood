import { makeRandom } from '../game/noise'
import type { Raw, WorkKind } from '../game/works'
import { INK } from './ink'

type Ctx = CanvasRenderingContext2D
/** One drawing, kept in several sizes so it stays sharp when drawn small. */
export type Sprite = HTMLCanvasElement[]

const SIZES = [256, 128, 64, 32, 16]

function sprite(draw: (g: Ctx) => void): Sprite {
  return SIZES.map((size) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const g = canvas.getContext('2d')!
    // Every drawing uses a 100 by 100 sheet, standing on y = 92.
    g.scale(size / 100, size / 100)
    g.lineJoin = g.lineCap = 'round'
    draw(g)
    return canvas
  })
}

export function stamp(g: Ctx, s: Sprite, x: number, y: number, width: number, pixels: number) {
  let k = 0
  while (k < SIZES.length - 1 && SIZES[k + 1] >= pixels) k++
  g.drawImage(s[k], x - width / 2, y - width * 0.92, width, width)
}

const shape = (g: Ctx, points: number[][], fill: string) => {
  g.beginPath()
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.fillStyle = fill
  g.fill()
}
const stroke = (g: Ctx, points: number[][], width: number, color = INK.line) => {
  g.beginPath()
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.lineWidth = width
  g.strokeStyle = color
  g.stroke()
}

/** A jagged hand-drawn slope from the top to the foot. */
function slope(random: () => number, top: number[], foot: number[], steps = 6) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const wild = i === 0 || i === steps ? 0 : 1
    return [
      top[0] + (foot[0] - top[0]) * (t ** 1.12) + (random() - 0.5) * 5 * wild,
      top[1] + (foot[1] - top[1]) * t + (random() - 0.5) * 5 * wild,
    ]
  })
}

function mountain(seed: number, snowy: boolean): Sprite {
  const random = makeRandom(seed)
  const top = [44 + random() * 12, 14 + random() * 14]
  const left = slope(random, top, [3 + random() * 6, 92])
  const right = slope(random, top, [92 + random() * 6, 92])
  const spine = slope(random, top, [54 + random() * 12, 92], 7)
  const hatches = Array.from({ length: 7 }, (_, i) => {
    const t = 0.16 + (i / 7) * 0.72
    const a = spine[Math.round(t * 7)]
    const reach = 5 + t * 20 * (0.6 + random() * 0.5)
    return [[a[0] + 3 + random() * 4, a[1] + random() * 4], [a[0] + 3 + reach, a[1] + reach * 0.95]]
  })
  const jag = [0.3, 0.42, 0.28, 0.45, 0.3].map((v) => v + (random() - 0.5) * 0.08)
  const twig = [[left[2][0] + 7, left[2][1] + 10], [left[3][0] + 6, left[3][1] + 10]]
  return sprite((g) => {
    shape(g, [...left, ...[...right].reverse()], INK.rock)
    shape(g, [...spine, ...[...right].reverse()], INK.rockShade)
    if (snowy) {
      const at = (line: number[][], t: number) => {
        const f = t * (line.length - 1)
        const i = Math.floor(f)
        const b = line[Math.min(line.length - 1, i + 1)]
        return [line[i][0] + (b[0] - line[i][0]) * (f - i), line[i][1] + (b[1] - line[i][1]) * (f - i)]
      }
      const l = at(left, jag[0])
      const m = at(spine, jag[2])
      const r = at(right, jag[4])
      shape(g, [top, ...left.filter((p) => p[1] < l[1]), l, [(l[0] + m[0]) / 2, 92 * jag[1] + 14], m, [(m[0] + r[0]) / 2, 92 * jag[3] + 10], r, ...right.filter((p) => p[1] < r[1]).reverse()], INK.snow)
      shape(g, [top, m, [(m[0] + r[0]) / 2, 92 * jag[3] + 10], r, ...right.filter((p) => p[1] < r[1]).reverse()], '#dfe6ea')
    }
    for (const h of hatches) stroke(g, h, 1.5, 'rgba(42,58,67,0.55)')
    stroke(g, twig, 1.5, 'rgba(42,58,67,0.35)')
    stroke(g, left, 3)
    stroke(g, right, 3.4)
  })
}

function pine(g: Ctx, x: number, y: number, s: number) {
  const tree = [[x, y - s], [x + s * 0.17, y - s * 0.62], [x + s * 0.1, y - s * 0.62], [x + s * 0.27, y - s * 0.12], [x - s * 0.27, y - s * 0.12], [x - s * 0.1, y - s * 0.62], [x - s * 0.17, y - s * 0.62]]
  stroke(g, [[x, y - s * 0.12], [x, y]], 2.6)
  shape(g, tree, INK.pine)
  shape(g, [[x, y - s], [x + s * 0.17, y - s * 0.62], [x + s * 0.1, y - s * 0.62], [x + s * 0.27, y - s * 0.12], [x + s * 0.04, y - s * 0.12]], INK.pineShade)
  stroke(g, [...tree, tree[0]], 1.9)
}

function leafy(g: Ctx, x: number, y: number, s: number) {
  stroke(g, [[x, y - s * 0.4], [x, y]], 2.8)
  const crown = () => {
    g.beginPath()
    g.arc(x - s * 0.17, y - s * 0.48, s * 0.21, 0.6 * Math.PI, 1.55 * Math.PI)
    g.arc(x, y - s * 0.68, s * 0.23, 1.05 * Math.PI, 1.95 * Math.PI)
    g.arc(x + s * 0.17, y - s * 0.48, s * 0.21, 1.45 * Math.PI, 0.4 * Math.PI)
    g.closePath()
  }
  crown()
  g.fillStyle = INK.leaf
  g.fill()
  g.save()
  crown()
  g.clip()
  g.beginPath()
  g.arc(x + s * 0.3, y - s * 0.36, s * 0.34, 0, 7)
  g.fillStyle = INK.leafShade
  g.fill()
  g.restore()
  crown()
  g.lineWidth = 1.9
  g.strokeStyle = INK.line
  g.stroke()
}

function grove(seed: number, tree: typeof pine): Sprite {
  const random = makeRandom(seed)
  const trees = Array.from({ length: 3 }, (_, i) => [17 + i * 29 + random() * 7, 66 + random() * 26, 40 + random() * 13]).sort((a, b) => a[1] - b[1])
  return sprite((g) => trees.forEach(([x, y, s]) => tree(g, x, y, s)))
}

function hill(seed: number): Sprite {
  const random = makeRandom(seed)
  const h = 34 + random() * 12
  return sprite((g) => {
    g.beginPath()
    g.moveTo(8, 92)
    g.quadraticCurveTo(26, 92 - h * 1.5, 52, 92 - h)
    g.quadraticCurveTo(80, 92 - h * 0.5, 94, 92)
    g.fillStyle = '#dfcf98'
    g.fill()
    g.lineWidth = 2.6
    g.strokeStyle = 'rgba(42,58,67,0.7)'
    g.stroke()
    for (let i = 0; i < 4; i++) stroke(g, [[56 + i * 8, 92 - h * (0.8 - i * 0.14)], [63 + i * 8, 92 - h * (0.42 - i * 0.09)]], 1.7, 'rgba(42,58,67,0.45)')
  })
}

export function makeGlyphs() {
  return {
    peaks: [1, 2, 3, 4, 5, 6].map((s) => mountain(s * 31, true)),
    rocks: [1, 2, 3, 4].map((s) => mountain(s * 57 + 5, false)),
    hills: [1, 2, 3].map((s) => hill(s * 13)),
    pines: [1, 2, 3, 4].map((s) => grove(s * 17, pine)),
    leafy: [1, 2, 3, 4].map((s) => grove(s * 23, leafy)),
  }
}

// City icons. Drawn straight onto the map, because they grow all the time.

function house(g: Ctx, x: number, y: number, w: number, h: number) {
  shape(g, [[x, y], [x, y - h], [x + w, y - h], [x + w, y]], INK.wall)
  shape(g, [[x + w * 0.62, y], [x + w * 0.62, y - h], [x + w, y - h], [x + w, y]], INK.wallShade)
  shape(g, [[x - w * 0.12, y - h], [x + w * 0.31, y - h - w * 0.55], [x + w * 0.62, y - h]], INK.roofShade)
  shape(g, [[x + w * 0.31, y - h - w * 0.55], [x + w * 0.9, y - h - w * 0.55], [x + w * 1.12, y - h], [x + w * 0.62, y - h]], INK.roof)
  stroke(g, [[x, y - h], [x, y], [x + w, y], [x + w, y - h]], 1.1)
  stroke(g, [[x - w * 0.12, y - h], [x + w * 0.31, y - h - w * 0.55], [x + w * 0.9, y - h - w * 0.55], [x + w * 1.12, y - h], [x - w * 0.12, y - h]], 1.1)
}

function church(g: Ctx, x: number, y: number, s: number) {
  shape(g, [[x, y], [x, y - s], [x + s * 0.42, y - s], [x + s * 0.42, y]], INK.wall)
  shape(g, [[x + s * 0.26, y], [x + s * 0.26, y - s], [x + s * 0.42, y - s], [x + s * 0.42, y]], INK.wallShade)
  shape(g, [[x - s * 0.05, y - s], [x + s * 0.21, y - s * 1.75], [x + s * 0.47, y - s]], INK.roof)
  stroke(g, [[x, y - s], [x, y], [x + s * 0.42, y], [x + s * 0.42, y - s]], 1.1)
  stroke(g, [[x - s * 0.05, y - s], [x + s * 0.21, y - s * 1.75], [x + s * 0.47, y - s], [x - s * 0.05, y - s]], 1.1)
}

function block(g: Ctx, x: number, y: number, w: number, h: number, glass: boolean) {
  const [light, shade] = glass ? [INK.glass, INK.glassShade] : [INK.wall, INK.wallShade]
  shape(g, [[x, y], [x, y - h], [x + w, y - h], [x + w, y]], light)
  shape(g, [[x + w * 0.64, y], [x + w * 0.64, y - h], [x + w, y - h], [x + w, y]], shade)
  for (let line = y - h + 3; line < y - 2; line += 3) stroke(g, [[x + w * 0.12, line], [x + w * 0.52, line]], 0.7, 'rgba(42,58,67,0.5)')
  stroke(g, [[x, y], [x, y - h], [x + w, y - h], [x + w, y], [x, y]], 1.1)
}

/** Width of a city icon in pixels before zoom. It grows a little with every new citizen. */
export const iconSize = (population: number) => 23 + 13.5 * Math.max(0, Math.log10(population / 1000))

/** Draws a village, town, city or metro standing on (0, 0). The width is 1. */
export function drawCity(g: Ctx, level: number, seed: number) {
  const random = makeRandom(seed)
  g.save()
  g.lineJoin = g.lineCap = 'round'
  g.scale(1 / 60, 1 / 60)
  if (level === 0) {
    house(g, -21, -7, 15, 9)
    house(g, 4, -9, 14, 9)
    house(g, -8, 2, 18, 11)
  } else if (level === 1) {
    house(g, -27, -7, 13, 9)
    church(g, -9, -7, 15)
    house(g, 9, -8, 14, 9)
    house(g, -22, 2, 14, 10)
    house(g, -4, 3, 14, 10)
    house(g, 14, 2, 13, 9)
  } else {
    const towers = level === 2 ? 5 : 8
    const tall = level === 2 ? 34 : 54
    for (let i = 0; i < towers; i++) {
      const t = (i + 0.5) / towers
      const h = tall * (0.45 + 0.55 * Math.sin(t * Math.PI)) * (0.75 + random() * 0.35)
      block(g, -26 + t * 46, -7 + (i % 2) * 2, 9, h, random() > 0.45)
    }
    for (let i = 0; i < 4; i++) house(g, -29 + i * 14.5, 3 + (i % 2), 12, 7 + random() * 3)
  }
  g.restore()
}

/** The player's flag on a pole, standing on (0, 0). The pole is 1 high. */
export function drawFlag(g: Ctx) {
  g.save()
  g.lineJoin = g.lineCap = 'round'
  g.lineWidth = 0.055
  g.strokeStyle = INK.line
  const cloth = () => {
    g.beginPath()
    g.moveTo(0, -1)
    g.bezierCurveTo(0.25, -1.12, 0.45, -0.88, 0.78, -1)
    g.lineTo(0.78, -0.52)
    g.bezierCurveTo(0.45, -0.4, 0.25, -0.64, 0, -0.52)
    g.closePath()
  }
  g.save()
  cloth()
  g.fillStyle = '#1f7f86'
  g.fill()
  g.clip()
  g.fillStyle = '#fff8e8'
  g.fillRect(0, -0.69, 1, 0.4)
  g.beginPath()
  g.arc(0.39, -0.69, 0.14, Math.PI, 0)
  g.fillStyle = '#f0b32e'
  g.fill()
  g.restore()
  cloth()
  g.stroke()
  g.beginPath()
  g.moveTo(0, -1.08)
  g.lineTo(0, 0)
  g.lineWidth = 0.075
  g.stroke()
  g.restore()
}

const STONE: Record<Raw, [string, string]> = { coal: ['#4a5156', '#2f3539'], iron: ['#b5653f', '#8a4529'], oil: ['#39434a', '#20282d'] }
const heap = (g: Ctx, x: number, y: number, s: number, [light, shade]: [string, string]) => {
  shape(g, [[x - s, y], [x - s * 0.15, y - s * 0.8], [x + s, y]], light)
  shape(g, [[x - s * 0.15, y - s * 0.8], [x + s, y], [x + s * 0.1, y]], shade)
  stroke(g, [[x - s, y], [x - s * 0.15, y - s * 0.8], [x + s, y], [x - s, y]], 1.1)
}

/** A farm, mine or oil well standing on (0, 0). The width is 1. Bigger ones have more of everything. */
export function drawWork(g: Ctx, kind: WorkKind, size: number) {
  g.save()
  g.lineJoin = g.lineCap = 'round'
  g.scale(1 / 60, 1 / 60)
  if (kind === 'farm') {
    const colors = ['#e6c95f', '#a5bd5e', '#d2a552']
    const fields = [[-27, 0], [-1, 0], [-19, -10], [7, -10], [-35, 10], [-9, 10]].slice(0, 2 + size)
    fields.sort((a, b) => a[1] - b[1]).forEach(([x, y], n) => {
      const corners = [[x, y + 9], [x + 8, y], [x + 32, y], [x + 24, y + 9]]
      shape(g, corners, colors[n % 3])
      for (let k = 1; k < 5; k++) stroke(g, [[x + k * 5, y + 9], [x + 8 + k * 5, y]], 0.7, 'rgba(42,58,67,0.35)')
      stroke(g, [...corners, corners[0]], 1)
    })
    house(g, 16, 2, 15, 10)
    if (size > 2) house(g, -34, -2, 12, 8)
  } else if (kind === 'oil') {
    const towers = [[-6, 4], [13, 6], [-22, 7], [3, 11]].slice(0, size)
    for (const [x, y] of towers) {
      shape(g, [[x - 7, y], [x, y - 33], [x + 7, y]], 'rgba(253,246,230,0.8)')
      stroke(g, [[x - 7, y], [x, y - 33], [x + 7, y]], 1.7)
      for (const t of [0.12, 0.36, 0.6]) stroke(g, [[x - 7 * (1 - t), y - 33 * t], [x + 7 * (1 - t - 0.22), y - 33 * (t + 0.22)], [x - 7 * (1 - t - 0.22), y - 33 * (t + 0.22)], [x + 7 * (1 - t), y - 33 * t]], 0.9)
    }
    house(g, -34, 10, 13, 7)
  } else {
    ;[[-20, 4, 10], [22, 7, 9], [-8, 10, 8], [10, 12, 7]].slice(0, size + 1).forEach(([x, y, s]) => heap(g, x, y, s, STONE[kind]))
    house(g, 5, 0, 15, 9)
    stroke(g, [[-9, 2], [-1, -28], [2, -28], [9, 0]], 2)
    stroke(g, [[-6.4, -8], [5.6, -10]], 1.3)
    g.beginPath()
    g.arc(0.5, -29, 5, 0, 7)
    g.fillStyle = INK.wall
    g.fill()
    g.lineWidth = 1.6
    g.stroke()
    stroke(g, [[-4.5, -29], [5.5, -29]], 1)
    stroke(g, [[0.5, -34], [0.5, -24]], 1)
  }
  g.restore()
}

/** Coal, iron or oil in the ground, before anybody digs for it. The width is 1. */
export function drawDeposit(g: Ctx, kind: Raw) {
  g.save()
  g.lineJoin = g.lineCap = 'round'
  g.scale(1 / 30, 1 / 30)
  if (kind === 'oil') {
    g.beginPath()
    g.moveTo(0, -17)
    g.bezierCurveTo(8, -7, 9, 5, 0, 5)
    g.bezierCurveTo(-9, 5, -8, -7, 0, -17)
    g.fillStyle = STONE.oil[0]
    g.fill()
    g.lineWidth = 1.3
    g.strokeStyle = INK.line
    g.stroke()
  } else for (const [x, y, s] of [[-6, 1, 7], [6, 2, 7.5], [0, 6, 7]]) heap(g, x, y, s, STONE[kind])
  g.restore()
}
