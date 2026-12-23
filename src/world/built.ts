import * as THREE from 'three'
import type { Spot3 } from './roomKit'

/** What a thing made in code is made of. */
export type Surface = 'stone' | 'steel' | 'glass' | 'lamp'
/** Moves one point, and turns its light with it. */
export type Bend = (x: number, y: number, z: number) => { x: number; y: number; z: number; turn: number }

export const flatTurn = (x: number, y: number, z: number, turn: number): Bend => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  return (p, up, q) => ({ x: x + p * c + q * s, y: y + up, z: z - p * s + q * c, turn })
}

/** Collects platforms, roofs, bridges and frames, and makes one shape for each surface. */
export class Builder {
  private parts = new Map<Surface, { geometry: THREE.BufferGeometry; color: THREE.Color }[]>()

  add(surface: Surface, color: string, ...list: THREE.BufferGeometry[]) {
    const c = new THREE.Color(color)
    const row = this.parts.get(surface) ?? []
    for (const geometry of list) row.push({ geometry, color: c })
    this.parts.set(surface, row)
    return this
  }

  /** A box from corner to corner. Long ones have joints, so that they follow a bend. */
  box(surface: Surface, color: string, [x0, y0, z0]: Spot3, [x1, y1, z1]: Spot3, step = 8) {
    const [w, h, d] = [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)]
    return this.add(surface, color, new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / step)), 1, 1).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
  }

  /** A straight beam between two points. */
  beam(surface: Surface, color: string, a: Spot3, b: Spot3, w: number, h = w) {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
    const long = from.distanceTo(to)
    if (long < 0.01) return this
    const way = to.clone().sub(from).normalize()
    const side = Math.abs(way.y) > 0.999 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), way).normalize()
    const up = new THREE.Vector3().crossVectors(way, side)
    const m = new THREE.Matrix4().makeBasis(side, up, way).setPosition(from.add(to).multiplyScalar(0.5))
    return this.add(surface, color, new THREE.BoxGeometry(w, h, long).applyMatrix4(m))
  }

  /** A round post or pipe between two points. */
  pipe(surface: Surface, color: string, a: Spot3, b: Spot3, r: number, r2 = r, sides = 7) {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
    const way = to.clone().sub(from)
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())
    const g = new THREE.CylinderGeometry(r2, r, way.length(), sides, 1, true).applyQuaternion(turn).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    return this.add(surface, color, g)
  }

  /** A flat or bent sheet through rows of points. */
  skin(surface: Surface, color: string, rows: Spot3[][]) {
    const [position, index]: number[][] = [[], []]
    const n = rows[0].length
    rows.forEach((row, j) => {
      for (const p of row) position.push(...p)
      if (j) for (let i = 1; i < n; i++) index.push((j - 1) * n + i - 1, j * n + i - 1, (j - 1) * n + i, (j - 1) * n + i, j * n + i - 1, j * n + i)
    })
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return this.add(surface, color, g)
  }

  /** Soft lights that shine at night. */
  readonly glows: { at: [number, number, number]; color: string }[] = []

  finish(bend: Bend): Map<Surface, THREE.BufferGeometry> {
    const out = new Map<Surface, THREE.BufferGeometry>()
    for (const [surface, parts] of this.parts) {
      const points = parts.reduce((n, p) => n + p.geometry.attributes.position.count, 0)
      const corners = parts.reduce((n, p) => n + (p.geometry.index?.count ?? p.geometry.attributes.position.count), 0)
      const [position, normal, color, index] = [new Float32Array(points * 3), new Float32Array(points * 3), new Float32Array(points * 3), new Uint32Array(corners)]
      let [at, k] = [0, 0]
      for (const { geometry: g, color: c } of parts) {
        const [p, n] = [g.attributes.position, g.attributes.normal]
        for (let i = 0; i < p.count; i++) {
          const to = bend(p.getX(i), p.getY(i), p.getZ(i))
          position.set([to.x, to.y, to.z], (at + i) * 3)
          const [cos, sin, nx, nz] = [Math.cos(to.turn), Math.sin(to.turn), n.getX(i), n.getZ(i)]
          normal.set([nx * cos + nz * sin, n.getY(i), nz * cos - nx * sin], (at + i) * 3)
          color.set([c.r, c.g, c.b], (at + i) * 3)
        }
        const count = g.index?.count ?? p.count
        for (let i = 0; i < count; i++) index[k++] = at + (g.index ? g.index.getX(i) : i)
        at += p.count
        g.dispose()
      }
      const all = new THREE.BufferGeometry()
      all.setAttribute('position', new THREE.BufferAttribute(position, 3)).setAttribute('normal', new THREE.BufferAttribute(normal, 3)).setAttribute('color', new THREE.BufferAttribute(color, 3)).setIndex(new THREE.BufferAttribute(index, 1))
      all.computeBoundingSphere()
      out.set(surface, all)
    }
    return out
  }
}
