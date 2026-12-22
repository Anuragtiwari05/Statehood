import * as THREE from 'three'
import type { Model } from './library'

const SIDES: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
]

/** A camera without perspective that sees the whole model from one side, or from above (side 4). */
function lookFrom(side: number, box: THREE.Box3) {
  const size = box.getSize(new THREE.Vector3())
  const mid = box.getCenter(new THREE.Vector3())
  const far = size.length()
  const wide = side === 1 || side === 3 ? size.z : size.x
  const tall = side === 4 ? size.z : size.y
  const camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, tall / 2, -tall / 2, 0.1, far * 2)
  if (side === 4) {
    camera.up.set(0, 0, -1)
    camera.position.set(mid.x, mid.y + far, mid.z)
  } else camera.position.set(mid.x + SIDES[side][0] * far, mid.y, mid.z + SIDES[side][1] * far)
  camera.lookAt(mid)
  return camera
}

/** Take pictures of models. One row for each model, one column for each side. */
function photograph(renderer: THREE.WebGLRenderer, models: Model[], sides: number[], cell: [number, number], ground: THREE.Color | null) {
  const target = new THREE.WebGLRenderTarget(cell[0] * sides.length, cell[1] * models.length, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace })
  target.texture.anisotropy = 4
  const oldColor = renderer.getClearColor(new THREE.Color())
  const oldAlpha = renderer.getClearAlpha()
  const auto = renderer.autoClear
  const shadows = renderer.shadowMap.autoUpdate
  renderer.shadowMap.autoUpdate = false
  renderer.autoClear = false
  target.scissorTest = false
  renderer.setRenderTarget(target)
  if (ground) renderer.setClearColor(ground, 1)
  else renderer.setClearColor('#000000', 0)
  renderer.clear()
  models.forEach((model, row) => {
    const scene = new THREE.Scene()
    const materials = model.lods[0].map((part) => {
      const m = new THREE.MeshBasicMaterial({ map: part.map, vertexColors: !!part.geometry.attributes.color, toneMapped: false, side: part.leaves || part.holes ? THREE.DoubleSide : THREE.FrontSide, alphaTest: part.leaves || part.holes ? 0.4 : 0 })
      if (part.map && !part.leaves) m.color.setScalar(model.gain)
      scene.add(new THREE.Mesh(part.geometry, m))
      return m
    })
    const box = new THREE.Box3().setFromObject(scene)
    sides.forEach((side, column) => {
      target.viewport.set(column * cell[0] + 1, row * cell[1] + 1, cell[0] - 2, cell[1] - 2)
      renderer.setRenderTarget(target)
      renderer.render(scene, lookFrom(side, box))
    })
    materials.forEach((m) => m.dispose())
  })
  target.viewport.set(0, 0, target.width, target.height)
  renderer.setRenderTarget(null)
  renderer.setClearColor(oldColor, oldAlpha)
  renderer.autoClear = auto
  renderer.shadowMap.autoUpdate = shadows
  return target
}

/** A few blocks with the outline of the model, for buildings far away. */
export function farBuilding(renderer: THREE.WebGLRenderer, model: Model) {
  const target = photograph(renderer, [model], [0, 1, 2, 3, 4], [128, 192], new THREE.Color('#8b8982'))
  return { target, geometry: blocks(model) }
}

function blocks(model: Model) {
  const box = new THREE.Box3()
  for (const p of model.lods[0]) box.union(p.geometry.boundingBox!)
  const size = box.getSize(new THREE.Vector3())
  const N = 40
  const tops = new Float32Array(N * N)
  for (const { geometry } of model.lods.at(-1)!) {
    const p = geometry.attributes.position
    const index = geometry.index
    const count = index ? index.count : p.count
    for (let t = 0; t < count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => {
        const i = index ? index.getX(t + k) : t + k
        return [((p.getX(i) - box.min.x) / size.x) * N, p.getY(i) - box.min.y, ((p.getZ(i) - box.min.z) / size.z) * N]
      })
      const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
      if (Math.abs(area) < 1e-6) continue
      const lo = (k: number) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])))
      const hi = (k: number) => Math.min(N - 1, Math.floor(Math.max(a[k], b[k], c[k])))
      for (let z = lo(2); z <= hi(2); z++) {
        for (let x = lo(0); x <= hi(0); x++) {
          const [px, pz] = [x + 0.5, z + 0.5]
          const v = ((px - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (pz - a[2])) / area
          const w = ((b[0] - a[0]) * (pz - a[2]) - (px - a[0]) * (b[2] - a[2])) / area
          if (v < 0 || w < 0 || v + w > 1) continue
          tops[z * N + x] = Math.max(tops[z * N + x], a[1] + (b[1] - a[1]) * v + (c[1] - a[1]) * w)
        }
      }
    }
  }
  // Fewer cells and only a few different heights.
  const C = 8
  const cell = N / C
  const steps = size.y > 60 ? 10 : 6
  const heights: number[] = []
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < C; x++) {
      const all: number[] = []
      for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) all.push(tops[(z * cell + j) * N + x * cell + i])
      all.sort((a, b) => a - b)
      heights.push(Math.round((all[Math.floor(all.length * 0.55)] / size.y) * steps))
    }
  }
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const face = (corners: number[][], n: number[], column: number, map: (p: number[]) => [number, number]) => {
    const at = position.length / 3
    for (const c of corners) {
      position.push(box.min.x + c[0] * size.x, box.min.y + c[1] * size.y, box.min.z + c[2] * size.z)
      normal.push(...n)
      const [s, t] = map(c)
      uv.push((column + 0.02 + s * 0.96) / 5, 0.015 + t * 0.97)
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  const used = new Set<number>()
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < C; x++) {
      const h = heights[z * C + x]
      if (!h || used.has(z * C + x)) continue
      let [w, d] = [1, 1]
      const same = (i: number, j: number) => i < C && j < C && heights[j * C + i] === h && !used.has(j * C + i)
      while (same(x + w, z)) w++
      while (Array.from({ length: w }, (_, i) => same(x + i, z + d)).every(Boolean)) d++
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) used.add((z + j) * C + x + i)
      const [x0, x1, z0, z1, y] = [x / C, (x + w) / C, z / C, (z + d) / C, h / steps]
      face([[x0, 0, z1], [x1, 0, z1], [x1, y, z1], [x0, y, z1]], [0, 0, 1], 0, (c) => [c[0], c[1]])
      face([[x1, 0, z1], [x1, 0, z0], [x1, y, z0], [x1, y, z1]], [1, 0, 0], 1, (c) => [1 - c[2], c[1]])
      face([[x1, 0, z0], [x0, 0, z0], [x0, y, z0], [x1, y, z0]], [0, 0, -1], 2, (c) => [1 - c[0], c[1]])
      face([[x0, 0, z0], [x0, 0, z1], [x0, y, z1], [x0, y, z0]], [-1, 0, 0], 3, (c) => [c[2], c[1]])
      face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], 4, (c) => [c[0], 1 - c[2]])
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

/** Three crossed pictures for each far tree, all kinds in one sheet. The shape is 1 wide and 1 tall. */
export function farTrees(renderer: THREE.WebGLRenderer, models: Model[]) {
  const target = photograph(renderer, models, [0, 1, 4], [96, 144], null)
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (const [column, [ax, az]] of [[1, 0], [0, -1]].entries()) {
    const at = position.length / 3
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      position.push((s - 0.5) * ax, t, (s - 0.5) * az)
      uv.push((column + 0.01 + s * 0.98) / 3, t)
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  // The crown from above, for a camera that looks down.
  const at = position.length / 3
  for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    position.push(s - 0.5, 0.62, 0.5 - t)
    uv.push((2.01 + s * 0.98) / 3, t)
  }
  index.push(at, at + 1, at + 2, at, at + 2, at + 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return { target, geometry: g }
}
