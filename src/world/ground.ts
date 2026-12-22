import * as THREE from 'three'
import type { Relief } from '../game/cityLand'
import type { Growth, Plan, Quarter, Road, Zone } from '../game/cityPlan'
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
      position.set([x, h[k] - (sink && Math.max(Math.abs(x), Math.abs(z)) < hole + land.step * 1.5 ? sink : 0), z], k * 3)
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

/** Edges, underside and piers of the bridges. */
export function bridgeGeometry(land: Relief, plan: Plan) {
  const position: number[] = []
  const quad = (a: number[], b: number[], c: number[], d: number[]) => position.push(...a, ...b, ...c, ...a, ...c, ...d)
  for (const r of plan.roads) {
    if (!r.bridge) continue
    const heights = roadHeights(land, r)
    const sides = roadSides(r)
    const at = (i: number, off: number, y: number) => [r.points[i][0] + sides[i][0] * off, heights[i] + y, r.points[i][1] + sides[i][1] * off]
    for (let i = 1; i < r.points.length; i++) {
      for (const s of [-1, 1]) {
        const [inner, outer] = [s * (r.half - 0.1), s * (r.half + 0.5)]
        const flip = (a: number[], b: number[], c: number[], d: number[]) => (s > 0 ? quad(a, b, c, d) : quad(d, c, b, a))
        flip(at(i - 1, outer, -1.5), at(i - 1, outer, 1), at(i, outer, 1), at(i, outer, -1.5))
        flip(at(i - 1, outer, 1), at(i - 1, inner, 1), at(i, inner, 1), at(i, outer, 1))
        flip(at(i - 1, inner, 1), at(i - 1, inner, -0.2), at(i, inner, -0.2), at(i, inner, 1))
      }
      quad(at(i - 1, r.half + 0.5, -1.5), at(i, r.half + 0.5, -1.5), at(i, -r.half - 0.5, -1.5), at(i - 1, -r.half - 0.5, -1.5))
    }
    for (const i of [2, 5, 8]) {
      const [x, z] = r.points[i]
      const floor = land.height(x, z)
      if (floor > heights[i] - 2.4) continue
      const [sx, sz] = sides[i]
      const corner = (s: number, t: number, y: number) => [x + sx * s * r.half * 0.75 - sz * t * 1.1, y, z + sz * s * r.half * 0.75 + sx * t * 1.1]
      const ring = [[1, 1], [1, -1], [-1, -1], [-1, 1]]
      ring.forEach(([s, t], k) => {
        const [s2, t2] = ring[(k + 1) % 4]
        quad(corner(s, t, floor - 1), corner(s, t, heights[i] - 1.4), corner(s2, t2, heights[i] - 1.4), corner(s2, t2, floor - 1))
      })
    }
  }
  if (!position.length) return null
  const g = geometry({ position: [position, 3] })
  g.computeVertexNormals()
  return g
}

const KIND = { garden: 0, paved: 1, park: 2 }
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

/** The marked places for rail, station, airport and port. */
export function markGeometry(land: Relief, zones: Zone[]) {
  const [position, mark, index]: number[][] = [[], [], []]
  for (const zone of zones) {
    const c = zone.corners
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
        position.push(x, Math.max(0.1, land.height(x, z)) + 0.4, z)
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
