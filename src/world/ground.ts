import * as THREE from 'three'
import { AIRPORT } from '../game/balance'
import { BUILDS, grownTo, sizeOf, type Kind } from '../game/builds'
import { PORT_HEIGHT, type Relief } from '../game/cityLand'
import { TRACK_OFF, type RailPath, type Shape } from '../game/cityLines'
import type { Growth, Plan, Quarter, Road, Site } from '../game/cityPlan'
import type { Placed } from '../game/game'
import { smoothstep } from '../game/noise'

export const BRIDGE_HEIGHT = 5
const ROAD_UP = 0.14
const PAD_UP = 0.26

function geometry(attributes: Record<string, [ArrayLike<number>, number]>, index?: number[]) {
  const g = new THREE.BufferGeometry()
  for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new THREE.BufferAttribute(data instanceof Float32Array ? data : new Float32Array(data), size))
  if (index) g.setIndex(index)
  return g
}

/** The land, cut into pieces so that what is behind the camera is not drawn. */
export function landMeshes(land: Relief, woods: Float32Array, material: THREE.Material, pieces: number, hole = 0, sink = 0) {
  const n = land.size
  const position = new Float32Array(n * n * 3)
  const normal = new Float32Array(n * n * 3)
  const cover = new Float32Array(n * n * 4)
  const h = land.heights
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      const [x, z] = [i * land.step - land.half, j * land.step - land.half]
      // Under the edge of the near land it lies a little lower, but dry land never goes under the sea.
      const low = sink && Math.max(Math.abs(x), Math.abs(z)) < hole + land.step * 1.5
      position.set([x, low ? Math.max(h[k] - sink, Math.min(h[k], 2.6)) : h[k], z], k * 3)
      const dx = (h[k + (i < n - 1 ? 1 : 0)] - h[k - (i ? 1 : 0)]) / (2 * land.step)
      const dz = (h[k + (j < n - 1 ? n : 0)] - h[k - (j ? n : 0)]) / (2 * land.step)
      const l = Math.hypot(dx, 1, dz)
      normal.set([-dx / l, 1 / l, -dz / l], k * 3)
      const slope = Math.hypot(dx, dz)
      const beach = (1 - smoothstep(22, 42, land.coast[k])) * (1 - smoothstep(4, 6, h[k]))
      const bank = (1 - smoothstep(64, 76, land.river[k])) * 0.75
      cover.set([Math.max(beach, h[k] < 0 ? 0.8 : 0), bank, Math.max(smoothstep(0.36, 0.7, slope), smoothstep(110, 240, h[k]) * 0.8), smoothstep(210, 390, h[k]) * (1 - smoothstep(0.6, 1.1, slope) * 0.65)], k * 4)
    }
  }
  const all = geometry({ position: [position, 3], normal: [normal, 3], cover: [cover, 4], wood: [woods, 1] })
  const meshes: THREE.Mesh[] = []
  const side = Math.ceil((n - 1) / pieces)
  for (let pj = 0; pj < pieces; pj++) {
    for (let pi = 0; pi < pieces; pi++) {
      const index: number[] = []
      for (let j = pj * side; j < Math.min(n - 1, (pj + 1) * side); j++) {
        for (let i = pi * side; i < Math.min(n - 1, (pi + 1) * side); i++) {
          const k = j * n + i
          const far = Math.max(Math.abs((i + 0.5) * land.step - land.half), Math.abs((j + 0.5) * land.step - land.half))
          if (far + land.step < hole) continue
          // Deep sea floor is never seen.
          if (Math.max(h[k], h[k + 1], h[k + n], h[k + n + 1]) < -9) continue
          index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1)
        }
      }
      if (!index.length) continue
      const g = new THREE.BufferGeometry()
      for (const [name, a] of Object.entries(all.attributes)) g.setAttribute(name, a)
      g.setIndex(index)
      g.boundingBox = new THREE.Box3()
      const v = new THREE.Vector3()
      for (let j = pj * side; j <= Math.min(n - 1, (pj + 1) * side); j++) for (let i = pi * side; i <= Math.min(n - 1, (pi + 1) * side); i++) g.boundingBox.expandByPoint(v.fromArray(position, (j * n + i) * 3))
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere())
      const mesh = new THREE.Mesh(g, material)
      mesh.receiveShadow = true
      meshes.push(mesh)
    }
  }
  return meshes
}

export function waterMesh(land: Relief, material: THREE.Material, hole = 0) {
  const n = land.size
  const position: number[] = []
  const deep: number[] = []
  const index: number[] = []
  const place = new Map<number, number>()
  const corner = (k: number) => {
    let at = place.get(k)
    if (at === undefined) {
      at = deep.length
      place.set(k, at)
      position.push((k % n) * land.step - land.half, 0, Math.floor(k / n) * land.step - land.half)
      deep.push(-land.heights[k])
    }
    return at
  }
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const k = j * n + i
      const far = Math.max(Math.abs((i + 0.5) * land.step - land.half), Math.abs((j + 0.5) * land.step - land.half))
      if (far < hole - land.step * 0.49 || Math.min(land.heights[k], land.heights[k + 1], land.heights[k + n], land.heights[k + n + 1]) > 0.3) continue
      index.push(corner(k), corner(k + n), corner(k + 1), corner(k + 1), corner(k + n), corner(k + n + 1))
    }
  }
  if (!index.length) return null
  const mesh = new THREE.Mesh(geometry({ position: [position, 3], normal: [position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3], deep: [deep, 1] }, index), material)
  mesh.receiveShadow = true
  mesh.renderOrder = 2
  return mesh
}

/** Height of the road surface at each of its points. */
export function roadHeights(land: Relief, road: Road) {
  return road.points.map(([x, z]) => {
    const h = land.height(x, z) + ROAD_UP
    return road.bridge ? Math.max(h, BRIDGE_HEIGHT) : h
  })
}

/** Directions across the road, to the right of somebody who goes from a to b. */
export function roadSides(road: Road): [number, number][] {
  const p = road.points
  return p.map((_, i) => {
    const [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  })
}

export function roadGeometry(land: Relief, plan: Plan, visible: Set<string>) {
  const [position, normal, data, ends, index]: number[][] = [[], [], [], [], []]
  const shown = plan.roads.filter((r) => visible.has(r.id))
  /** Crossings where a road of the other direction arrives too. */
  const across = new Set<string>()
  for (const r of shown) for (const n of [r.a, r.b]) across.add(`${r.id[0]}|${n}`)
  for (const r of shown) {
    const heights = roadHeights(land, r)
    const sides = roadSides(r)
    const other = r.id[0] === 'u' ? 'v' : 'u'
    const stop = [across.has(`${other}|${r.a}`) ? r.ends[0] : -100, across.has(`${other}|${r.b}`) ? r.ends[1] : -100]
    const along = [0]
    for (let i = 1; i < r.points.length; i++) along.push(along[i - 1] + Math.hypot(r.points[i][0] - r.points[i - 1][0], r.points[i][1] - r.points[i - 1][1]))
    const base = position.length / 3
    r.points.forEach(([x, z], i) => {
      for (const s of [-1, 0, 1]) {
        const [px, pz] = [x + sides[i][0] * s * r.half, z + sides[i][1] * s * r.half]
        position.push(px, r.bridge ? heights[i] : Math.max(land.height(px, pz) + ROAD_UP, heights[i] - 1.5), pz)
        normal.push(0, 1, 0)
        data.push(s * r.half, along[i], along.at(-1)!, r.half)
        ends.push(stop[0], stop[1])
      }
      if (!i) return
      const k = base + i * 3
      for (const c of [0, 1]) index.push(k - 3 + c, k - 2 + c, k + c, k - 2 + c, k + 1 + c, k + c)
    })
  }
  return geometry({ position: [position, 3], normal: [normal, 3], road: [data, 4], ends: [ends, 2] }, index)
}

const KIND = { garden: 0, paved: 1, park: 2, earth: 3 }
const COLS = 5
const ROWS = 4
type Pad = { position: Float32Array; pad: Float32Array }

/** Sidewalks, gardens, paving and parks. Pieces that did not change are taken from the memory. */
export function padGeometry(land: Relief, plan: Plan, ground: Growth['ground'], memory: Map<Quarter, Pad>) {
  const count = (COLS + 1) * (ROWS + 1)
  const position = new Float32Array(ground.size * count * 3)
  const normal = new Float32Array(ground.size * count * 3)
  const pad = new Float32Array(ground.size * count * 3)
  const index: number[] = []
  let n = 0
  for (const [q, kind] of ground) {
    let piece = memory.get(q)
    if (!piece) {
      piece = { position: new Float32Array(count * 3), pad: new Float32Array(count * 3) }
      for (let j = 0; j <= ROWS; j++) {
        for (let i = 0; i <= COLS; i++) {
          const u = q.u0 + ((q.u1 - q.u0) * i) / COLS
          const v = q.v0 + ((q.v1 - q.v0) * j) / ROWS
          const [x, z] = plan.at(u, v)
          const k = (j * (COLS + 1) + i) * 3
          piece.position.set([x, land.height(x, z) + PAD_UP, z], k)
          piece.pad.set([q.n % 2 ? q.block.u1 - u : u - q.block.u0, q.n > 1 ? q.block.v1 - v : v - q.block.v0, 0], k)
        }
      }
      memory.set(q, piece)
    }
    position.set(piece.position, n * count * 3)
    pad.set(piece.pad, n * count * 3)
    for (let k = 0; k < count; k++) {
      normal[(n * count + k) * 3 + 1] = 1
      pad[(n * count + k) * 3 + 2] = KIND[kind]
    }
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = n * count + j * (COLS + 1) + i
        index.push(k, k + COLS + 1, k + 1, k + 1, k + COLS + 1, k + COLS + 2)
      }
    }
    n++
  }
  return geometry({ position: [position, 3], normal: [normal, 3], pad: [pad, 3] }, index)
}

/** Height of the flat ground under something the player built. */
export const siteLevel = (p: Placed, land: Relief) => (p.kind === 'port' ? PORT_HEIGHT : land.height(p.x, p.z)) + 0.24

const GROUND = { port: 1, station: 2, parliament: 4, office: 4, court: 4, hospital: 4, school: 4 } as Partial<Record<Kind, number>>

/** The ground of everything the player built: paving, runway, quay or lawn, with walls down into the earth or water. */
export function siteGeometry(land: Relief, sites: Site[]) {
  const [position, normal, spot, size, index]: number[][] = [[], [], [], [], []]
  for (const { placed, kind } of sites) {
    const [w, d] = BUILDS[kind].size!
    const [c, s] = [Math.cos(placed.turn), Math.sin(placed.turn)]
    const y = siteLevel(placed, land)
    // The ground of an airport also needs its level, and whether people build there.
    const what = kind === 'airport' ? sizeOf(placed) / 10 + (placed.upgrade ? 0.05 : 0) : (GROUND[kind] ?? 3)
    const { behind, right } = kind === 'airport' ? AIRPORT.levels[grownTo(placed) - 1] : { behind: 0, right: 0 }
    const point = (p: number, q: number, height: number, n: [number, number, number]) => {
      position.push(placed.x + p * c + q * s, height, placed.z - p * s + q * c)
      normal.push(n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c)
      spot.push(p, q, n[1] ? what : 5)
      size.push(w / 2, d / 2)
      return position.length / 3 - 1
    }
    const quad = (a: number, b: number, e: number, f: number) => index.push(a, b, e, a, e, f)
    const [x, z] = [w / 2, d / 2]
    const up: [number, number, number] = [0, 1, 0]
    const [r, b] = [x + right, -z - behind]
    quad(point(-x, z, y, up), point(r, z, y, up), point(r, b, y, up), point(-x, b, y, up))
    const low = y - (kind === 'port' ? 12 : 5)
    for (const [ax, az, bx, bz, nx, nz] of [[-x, z, r, z, 0, 1], [r, z, r, b, 1, 0], [r, b, -x, b, 0, -1], [-x, b, -x, z, -1, 0]]) {
      // Low edges get the same light as the ground beside them.
      const n: [number, number, number] = kind === 'port' ? [nx, 0, nz] : [0, 1, 0]
      quad(point(ax, az, low, n), point(bx, bz, low, n), point(bx, bz, y, n), point(ax, az, y, n))
    }
  }
  return geometry({ position: [position, 3], normal: [normal, 3], spot: [spot, 3], size: [size, 2] }, index)
}

const BALLAST = TRACK_OFF + 3
/** Two tracks on their bed of stones. crossings: middle and half width of the roads that pass over them. */
export function railGeometry(rail: RailPath, crossings: [number, number, number][], more: ((n: number) => number | null)[] = []) {
  const [position, normal, track, index]: number[][] = [[], [], [], []]
  // Finer beside the roads across, so that these have a clean edge.
  const fine = 5
  const middle: [number, number, number][] = []
  const spots: number[] = []
  const put = (n: number, t: number) => {
    spots.push(n + t)
    const [a, b] = [rail.points[n], rail.points[n + 1]]
    middle.push([a[0] + (b[0] - a[0]) * t, rail.heights[n] + (rail.heights[n + 1] - rail.heights[n]) * t, a[1] + (b[1] - a[1]) * t])
  }
  const last = rail.points.length - 1
  for (let n = 0; n < last; n++) {
    const [x, z] = rail.points[n]
    const near = crossings.some(([cx, cz, half]) => Math.hypot(cx - x, cz - z) < half + 14)
    const cuts = near || more.some((off) => off(n) !== null || off(n + 1) !== null) ? fine : 1
    for (let k = 0; k < cuts; k++) put(n, k / fine)
  }
  put(last - 1, 1)
  const count = middle.length
  const profile: [number, number][] = [[-BALLAST - 2.4, -0.9], [-BALLAST, 0.2], [0, 0.2], [BALLAST, 0.2], [BALLAST + 2.4, -0.9]]
  let along = 0
  const rows = middle.map(([x, y, z], k) => {
    const [a, b] = [middle[Math.max(0, k - 1)], middle[Math.min(count - 1, k + 1)]]
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    if (k) along += Math.hypot(x - middle[k - 1][0], z - middle[k - 1][2])
    let road = 99
    for (const [cx, cz, half] of crossings) road = Math.min(road, Math.hypot(cx - x, cz - z) - half)
    return { x, y, z, sx: -(b[2] - a[2]) / l, sz: (b[0] - a[0]) / l, along, road }
  })
  const strip = (points: [number, number][], up: (n: number) => number, steel: number) => {
    const base = position.length / 3
    rows.forEach((r, k) => {
      points.forEach(([off, y], n) => {
        position.push(r.x + r.sx * off, r.y + y, r.z + r.sz * off)
        const lean = up(n)
        normal.push(r.sx * lean, Math.sqrt(1 - lean * lean), r.sz * lean)
        track.push(off, r.along, r.road, steel)
      })
      if (!k) return
      for (let n = 1; n < points.length; n++) {
        const [a, b, c, d] = [base + (k - 1) * points.length + n - 1, base + (k - 1) * points.length + n, base + k * points.length + n - 1, base + k * points.length + n]
        index.push(a, b, c, b, d, c)
      }
    })
  }
  strip(profile, (n) => [-0.4, 0, 0, 0, 0.4][n], 0)
  for (const side of [-TRACK_OFF, TRACK_OFF]) for (const r of [-0.75, 0.75]) strip([[side + r - 0.05, 0.18], [side + r - 0.05, 0.37], [side + r + 0.05, 0.37], [side + r + 0.05, 0.18]], (n) => [-0.9, -0.3, 0.3, 0.9][n], 1)
  // Extra tracks beside a station, one by one. Each lies on its own stones and bends to the others.
  const side = (off: (n: number) => number | null, points: [number, number][], lean: number[], steel: number) => {
    let before = -1
    rows.forEach((r, k) => {
      const c = off(spots[k])
      if (c === null) return void (before = -1)
      const base = position.length / 3
      points.forEach(([p, y], n) => {
        position.push(r.x + r.sx * (c + p), r.y + y, r.z + r.sz * (c + p))
        normal.push(r.sx * lean[n], Math.sqrt(1 - lean[n] ** 2), r.sz * lean[n])
        track.push(TRACK_OFF + p, r.along, r.road, steel)
      })
      if (before >= 0) {
        for (let n = 1; n < points.length; n++) {
          const [a, b, e, d] = [before + n - 1, before + n, base + n - 1, base + n]
          index.push(a, b, e, b, d, e)
        }
      }
      before = base
    })
  }
  for (const off of more) {
    side(off, [[-3.2, -0.6], [-2.2, 0.17], [2.2, 0.17], [3.2, -0.6]], [-0.4, 0, 0, 0.4], 0)
    for (const r of [-0.75, 0.75]) side(off, [[r - 0.05, 0.16], [r - 0.05, 0.36], [r + 0.05, 0.36], [r + 0.05, 0.16]], [-0.9, -0.3, 0.3, 0.9], 1)
  }
  const g = geometry({ position: [position, 3], normal: [normal, 3], track: [track, 4] }, index)
  g.computeBoundingSphere()
  return g
}

/** A shape painted on the ground, for the preview. Lines and pieces of ground are strips between two edges. */
export function markGeometry(land: Relief, shapes: Shape[], up = 0.4) {
  const [position, mark, index]: number[][] = [[], [], []]
  for (const c of shapes) {
    const half = c.length / 2
    // Every shape is a strip between two lines with the same number of points.
    const [near, far] = [c.slice(0, half), c.slice(half).reverse()]
    const long = near.slice(1).map((p, i) => Math.hypot(p[0] - near[i][0], p[1] - near[i][1]))
    const total = long.reduce((a, b) => a + b, 0)
    const wide = Math.hypot(far[0][0] - near[0][0], far[0][1] - near[0][1])
    const cols = Math.max(4, Math.round(total / 12))
    const rows = Math.max(2, Math.round(wide / 12))
    const base = position.length / 3
    for (let i = 0; i <= cols; i++) {
      const s = (i / cols) * total
      let [n, rest] = [0, s]
      while (n < long.length - 1 && rest > long[n]) rest -= long[n++]
      const t = Math.min(1, rest / long[n])
      const mix = (line: [number, number][], k: number) => line[n][k] + (line[n + 1][k] - line[n][k]) * t
      for (let j = 0; j <= rows; j++) {
        const f = j / rows
        const x = mix(near, 0) * (1 - f) + mix(far, 0) * f
        const z = mix(near, 1) * (1 - f) + mix(far, 1) * f
        position.push(x, Math.max(0.1, land.height(x, z)) + up, z)
        mark.push(s, f * wide, total, wide)
        if (i && j) {
          const k = base + i * (rows + 1) + j
          index.push(k, k - 1, k - rows - 2, k, k - rows - 2, k - rows - 1)
        }
      }
    }
  }
  return geometry({ position: [position, 3], mark: [mark, 4] }, index)
}
