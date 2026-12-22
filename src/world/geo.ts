import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Geo = THREE.BufferGeometry

/** Give every corner of a shape one colour. */
export function paint(source: Geo, color: string): Geo {
  const geo = source.index ? source.toNonIndexed() : source
  geo.deleteAttribute('uv')
  const c = new THREE.Color(color)
  const n = geo.attributes.position.count
  const colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geo
}

/** Boxes and cylinders are placed by the middle of their base. */
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, turn = 0) =>
  paint(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y + h / 2, z), color)

export const cyl = (top: number, bottom: number, h: number, sides: number, x: number, y: number, z: number, color: string) =>
  paint(new THREE.CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z), color)

export const ball = (r: number, x: number, y: number, z: number, color: string, detail = 0) =>
  paint(new THREE.IcosahedronGeometry(r, detail).translate(x, y, z), color)

/** Pitched roof, one unit wide, high and deep, sitting on y = 0. */
export function gable(): Geo {
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0, 1, 0.5]
  const d = [-0.5, 0, -0.5], e = [0.5, 0, -0.5], f = [0, 1, -0.5]
  const faces = [a, b, c, e, d, f, b, e, f, b, f, c, d, a, c, d, c, f]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3))
  geo.computeVertexNormals()
  return geo
}

export const roof = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, turn = 0) =>
  paint(gable().scale(w, h, d).rotateY(turn).translate(x, y, z), color)

export function merge(parts: Geo[]): Geo {
  const merged = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return merged
}

export interface Item {
  x: number
  y: number
  z: number
  sx?: number
  sy?: number
  sz?: number
  turn?: number
  color?: string
}

const dummy = new THREE.Object3D()
const tint = new THREE.Color()

/** Many copies of one shape in a single draw call. */
export function instanced(geo: Geo, material: THREE.Material, items: Item[], shadows = true) {
  const mesh = new THREE.InstancedMesh(geo, material, items.length)
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z)
    dummy.rotation.set(0, it.turn ?? 0, 0)
    dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    if (it.color) mesh.setColorAt(i, tint.set(it.color))
  })
  mesh.castShadow = shadows
  mesh.receiveShadow = shadows
  mesh.frustumCulled = false
  return mesh
}

/** Flat strip that follows a path over the ground. */
export function ribbon(
  points: { x: number; y: number; z: number }[],
  width: number,
  color: string,
  offset = 0,
): Geo {
  const positions: number[] = []
  const side = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(points.length - 1, i + 1)]
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const nx = -(b.z - a.z) / len
    const nz = (b.x - a.x) / len
    const at = (k: number) => [p.x + nx * k, p.y, p.z + nz * k]
    return { left: at(offset - width / 2), right: at(offset + width / 2) }
  })
  for (let i = 0; i < side.length - 1; i++) {
    const [p, q] = [side[i], side[i + 1]]
    positions.push(...p.left, ...q.left, ...p.right, ...p.right, ...q.left, ...q.right)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.computeVertexNormals()
  if (geo.attributes.normal.getY(0) < 0) {
    for (let i = 0; i < positions.length; i += 9) {
      for (let k = 0; k < 3; k++) [positions[i + k], positions[i + 3 + k]] = [positions[i + 3 + k], positions[i + k]]
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.computeVertexNormals()
  }
  return paint(geo, color)
}
