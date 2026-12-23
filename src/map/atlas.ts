import { LAND } from '../game/balance'
import { COUNTRIES, insideAll, insideRegion, STATES, type Region } from '../game/countries'
import { DAM_AT } from './dam'
import { coastDistance, forest, LAKE, landHeight, riverDistance, RIVERS } from '../game/land'
import { clamp, hash, noise, smoothstep } from '../game/noise'
import { contour, makeGrid, makeGrids, sample, toPath, type Grid } from './contour'
import { makeGlyphs, type Sprite } from './glyphs'
import { EDGE, INK, WASH } from './ink'
import { COUNTRY_NAMES, STATE_NAMES, underName, WATER_NAMES } from './names'

const H = LAND.halfSize
export const MAP_HALF = H

export interface Glyph {
  sprite: Sprite
  x: number
  z: number
  width: number
}

export interface Atlas {
  land: Path2D
  /** Thin lines in the sea that follow the coast. */
  waterlines: { path: Path2D; alpha: number }[]
  borders: Path2D
  homeBorder: Path2D
  /** Everything outside the player's country. */
  abroad: Path2D
  states: Path2D
  /** below: this part is below the dam of Sangistan. */
  rivers: { path: Path2D; width: number; below: boolean }[]
  lake: Path2D
  seaPaint: HTMLCanvasElement
  landPaint: HTMLCanvasElement
  /** Sorted from north to south, so nearer ones cover farther ones. */
  glyphs: Glyph[]
  /** Paint the land again, with captured countries in the colours of the player. */
  capture: (fallen: number[]) => void
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

type Color = number[]
/** Moves a colour towards another without making a new list, because this runs for every dot. */
function tint(c: Color, to: Color, t: number) {
  c[0] += (to[0] - c[0]) * t
  c[1] += (to[1] - c[1]) * t
  c[2] += (to[2] - c[2]) * t
}

function paint(size: number, color: (c: Color, x: number, z: number, i: number, j: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  const image = g.createImageData(size, size)
  const c: Color = [0, 0, 0]
  for (let j = 0, k = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      color(c, ((i + 0.5) / size) * 2 * H - H, ((j + 0.5) / size) * 2 * H - H, i, j)
      image.data[k++] = c[0]
      image.data[k++] = c[1]
      image.data[k++] = c[2]
      image.data[k++] = 255
    }
  }
  g.putImageData(image, 0, 0)
  return canvas
}

const set = (c: Color, to: Color) => tint(c, to, 1)

function paintSea(coast: Grid) {
  const [near, far] = [rgb(INK.seaNear), rgb(INK.seaFar)]
  return paint(160, (c, x, z) => {
    const cloud = (noise(x * 0.06 + 3, z * 0.06) - 0.5) * 6
    set(c, near)
    tint(c, far, smoothstep(0, 24, cloud - sample(coast, x, z)))
  })
}

function paintLand(coast: Grid, height: Grid, inside: Grid[], fallen: number[] = []) {
  const [low, mid, high, peak] = [INK.low, INK.mid, INK.high, INK.peak].map(rgb)
  const wash = WASH.map(rgb)
  const edge = EDGE.map(rgb)
  // Slow clouds of colour, worked out once on a coarse grid.
  const [cloud, brush] = makeGrids(2, 141, H, (x, z) => [noise(x * 0.14, z * 0.14 + 7) - 0.5, noise(x * 0.4, z * 0.4 + 30) - 0.5])
  return paint(400, (c, x, z, i, j) => {
    const shore = sample(coast, x, z)
    set(c, low)
    if (shore < -1) return
    const h = sample(height, x, z)
    let owner = 0
    let border = -Infinity
    for (let n = 0; n < inside.length; n++) {
      const v = sample(inside[n], x, z)
      if (v > border) {
        border = v
        owner = n
      }
    }
    if (fallen.includes(owner)) owner = 0
    tint(c, mid, smoothstep(0.75, 1.5, h + sample(cloud, x, z) * 0.9))
    if (h > 1.5) tint(c, high, smoothstep(1.5, 3, h))
    if (h > 3.2) tint(c, peak, smoothstep(3.2, 5.5, h))
    // Neighbours are washed in their own colour. The player's land keeps its natural colours.
    tint(c, wash[owner], owner === 0 ? 0.12 : 0.74)
    if (border < 4.5) tint(c, edge[owner], 0.5 * smoothstep(owner === 0 ? 1.5 : 1.1, 0.1, border) + 0.13 * smoothstep(4.5, 0.6, border))
    // Light from the north-west, and darker paint where the brush met the coast.
    const relief = (sample(height, x - 0.5, z - 0.5) - sample(height, x + 0.5, z + 0.5)) * -5
    const shade = clamp(relief, -16, 12) - 13 * smoothstep(1, 0.05, shore) + (hash(i, j, 9) - 0.5) * 5 + sample(brush, x, z) * 9
    c[0] += shade
    c[1] += shade
    c[2] += shade
  })
}

function placeGlyphs(coast: Grid, height: Grid): Glyph[] {
  const art = makeGlyphs()
  const list: Glyph[] = []
  const clear = [...COUNTRY_NAMES, ...STATE_NAMES, ...WATER_NAMES]
  const pick = (set: Sprite[], a: number, b: number) => set[Math.floor(hash(a, b, 41) * set.length)]
  const scatter = (gap: number, seed: number, place: (x: number, z: number, h: number, i: number, j: number) => void) => {
    const n = Math.floor((2 * H) / gap)
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -H + (i + 0.5 + (j % 2) * 0.5 + (hash(i, j, seed) - 0.5) * 0.9) * gap
        const z = -H + (j + 0.5 + (hash(i, j, seed + 1) - 0.5) * 1.1) * gap
        if (sample(coast, x, z) > 1.1 && !underName(clear, x, z - 0.5)) place(x, z, sample(height, x, z), i, j)
      }
    }
  }
  scatter(2.45, 51, (x, z, h, i, j) => {
    if (h < 2.7 || riverDistance(x, z) < 1.4) return
    const width = 2 + clamp((h - 2.7) / 4) * 2.3 + hash(i, j, 53) * 1
    list.push({ sprite: pick(h > 4.1 ? art.peaks : art.rocks, i, j), x, z: z + width * 0.3, width })
  })
  scatter(2.6, 61, (x, z, h, i, j) => {
    if (h < 1.35 || h > 2.6 || riverDistance(x, z) < 1.2 || hash(i, j, 63) < 0.35) return
    list.push({ sprite: pick(art.hills, i, j), x, z, width: 1.9 + hash(i, j, 64) * 0.6 })
  })
  scatter(1.12, 71, (x, z, h, i, j) => {
    if (hash(i, j, 73) > forest(x, z, h) * 1.15 || riverDistance(x, z) < 0.75) return
    const cold = h > 1.5 || z < -22 + hash(i, j, 74) * 20
    list.push({ sprite: pick(cold ? art.pines : art.leafy, i, j), x, z, width: 1.35 + hash(i, j, 75) * 0.3 })
  })
  return list.sort((a, b) => a.z - b.z)
}

/** Everything on the map that never changes. Built once when the game opens. */
/** Lines between states, only inside the country. */
export function stateLines(regions: Region[]) {
  const states = new Path2D()
  regions.forEach((_, index) => {
    const grid = makeGrid(121, 34, (x, z) => insideRegion(regions, index, x, z))
    for (const line of contour(grid)) {
      let open = false
      for (const [x, z] of line) {
        if (insideRegion(COUNTRIES, 0, x, z) < 0.3) open = false
        else if (open) states.lineTo(x, z)
        else {
          states.moveTo(x, z)
          open = true
        }
      }
    }
  })
  return states
}

export function buildAtlas(): Atlas {
  const size = 265
  const coast = makeGrid(size, H, coastDistance)
  const height = makeGrid(size, H, (x, z, i) => landHeight(x, z, coast.values[i]))
  const inside = makeGrids(COUNTRIES.length, 177, H, (x, z) => insideAll(COUNTRIES, x, z))

  const lake = new Path2D()
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const r = LAKE.radius * (0.88 + noise(Math.cos(a) * 1.4 + 5, Math.sin(a) * 1.4 + 5) * 0.35)
    lake.lineTo(LAKE.x + Math.cos(a) * r * 1.15, LAKE.z + Math.sin(a) * r * 0.85)
  }
  lake.closePath()

  const homeLines = contour(inside[0])
  const abroad = toPath(homeLines)
  abroad.rect(-H, -H, 2 * H, 2 * H)

  const atlas: Atlas = {
    abroad,
    land: toPath(contour(coast)),
    waterlines: [[-1, 0.5], [-2.1, 0.32], [-3.5, 0.2], [-5.2, 0.12]].map(([level, alpha]) => ({ path: toPath(contour(coast, level)), alpha })),
    borders: toPath(inside.slice(1).flatMap((grid) => contour(grid))),
    homeBorder: toPath(homeLines),
    states: stateLines(STATES),
    // Rivers get wider on their way to the sea.
    rivers: RIVERS.flatMap((river, r) => {
      const pieces = 7
      const n = river.points.length
      return Array.from({ length: pieces }, (_, k) => {
        const path = new Path2D()
        const from = Math.floor((k / pieces) * (n - 1))
        const to = Math.min(n - 1, Math.floor(((k + 1) / pieces) * (n - 1)) + 1)
        for (let i = from; i <= to; i++) {
          const p = river.points[i]
          path.lineTo(p.x + (noise(i * 0.35, 3) - 0.5) * 0.5, p.z + (noise(i * 0.35, 9) - 0.5) * 0.5)
        }
        return { path, width: 0.2 + (k / pieces) * (r === 4 ? 0.12 : 0.42), below: r === 0 || (r === 4 && from >= DAM_AT - 1) }
      })
    }),
    lake,
    seaPaint: paintSea(coast),
    landPaint: paintLand(coast, height, inside),
    glyphs: placeGlyphs(coast, height),
    capture: (fallen) => {
      atlas.landPaint = paintLand(coast, height, inside, fallen)
    },
  }
  return atlas
}
