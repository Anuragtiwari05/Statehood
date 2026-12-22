import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { makeRandom } from '../game/noise'
import { pointAt } from '../game/path'
import { SHIP_LANE } from '../game/terrain'
import { env } from './env'
import { ball, box, cyl, instanced, merge, paint, roof, type Geo } from './geo'
import { lampMaterial, paintMaterial } from './materials'
import { C, CARGO } from './palette'

const QUAY = 0.82
/** Edge of the quay. Ships dock on this line. */
const EDGE = 19.6

function crane(z: number): Geo[] {
  const x = EDGE - 0.55
  const parts: Geo[] = []
  for (const a of [-0.3, 0.3]) for (const b of [-0.35, 0.35]) parts.push(box(0.07, 1.35, 0.07, x + a, QUAY, z + b, C.coral))
  parts.push(
    box(0.7, 0.08, 0.8, x, QUAY + 1.3, z, C.coral),
    box(2.3, 0.08, 0.1, x + 0.65, QUAY + 1.55, z - 0.12, C.coral),
    box(2.3, 0.08, 0.1, x + 0.65, QUAY + 1.55, z + 0.12, C.coral),
    box(0.08, 0.75, 0.08, x, QUAY + 1.35, z, C.coral),
    box(0.3, 0.2, 0.3, x - 0.2, QUAY + 1.38, z, C.white),
    box(0.02, 0.6, 0.02, x + 1.25, QUAY + 0.95, z, C.dark),
    box(0.44, 0.17, 0.18, x + 1.25, QUAY + 0.8, z, C.gold),
  )
  return parts
}

function buildPort() {
  const random = makeRandom(9)
  const parts: Geo[] = [
    box(4.2, 2.6, 7.4, EDGE - 2.1, QUAY - 2.6, 10.4, C.concrete),
    box(0.16, 0.06, 7.4, EDGE - 0.08, QUAY, 10.4, C.gold),
    // Pier with the lighthouse.
    box(3.4, 2.4, 0.7, EDGE + 1.5, QUAY - 2.55, 14.4, C.concrete),
    cyl(0.2, 0.3, 1.3, 8, EDGE + 2.8, QUAY - 0.15, 14.4, C.white),
    cyl(0.235, 0.265, 0.3, 8, EDGE + 2.8, QUAY + 0.25, 14.4, C.coral),
    cyl(0.15, 0.15, 0.2, 8, EDGE + 2.8, QUAY + 1.15, 14.4, C.glass),
    cyl(0, 0.22, 0.2, 8, EDGE + 2.8, QUAY + 1.35, 14.4, C.coral),
    ...crane(8.6),
    ...crane(11.2),
  ]
  for (const z of [7.5, 8.8]) {
    parts.push(box(1, 0.5, 1.1, EDGE - 3.4, QUAY, z, C.cream), roof(1.1, 0.26, 1.2, EDGE - 3.4, QUAY + 0.5, z, C.teal))
  }
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 5; k++) {
      const high = Math.floor(random() * 3.4)
      for (let level = 0; level < high; level++) {
        parts.push(box(0.46, 0.18, 0.19, EDGE - 3.6 + row * 0.56, QUAY + level * 0.185, 11 + k * 0.32 + (k > 2 ? 0.25 : 0), CARGO[Math.floor(random() * CARGO.length)]))
      }
    }
  }
  const lamps: Geo[] = [ball(0.21, EDGE + 2.8, QUAY + 1.25, 14.4, '#fff0bd')]
  for (let k = 0; k < 6; k++) lamps.push(ball(0.045, EDGE - 0.2, QUAY + 0.35, 7.1 + k * 1.3, C.lamp))
  for (const z of [8.6, 11.2]) lamps.push(ball(0.05, EDGE + 1.75, QUAY + 1.68, z, '#ff5038'), ball(0.05, EDGE - 0.55, QUAY + 2.15, z, '#ff5038'))
  const port = new THREE.Mesh(merge(parts), paintMaterial)
  port.castShadow = port.receiveShadow = true
  return [port, new THREE.Mesh(merge(lamps), lampMaterial)]
}

/** A cargo ship pointing along +x. */
function shipGeometry() {
  const hull = (scale: number, height: number, y: number, color: string) => {
    const shape = new THREE.Shape()
    shape.moveTo(-1 * scale, -0.24 * scale)
    shape.lineTo(0.62 * scale, -0.24 * scale)
    shape.lineTo(1.05 * scale, 0)
    shape.lineTo(0.62 * scale, 0.24 * scale)
    shape.lineTo(-1 * scale, 0.24 * scale)
    return paint(new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0), color)
  }
  const parts = [
    hull(0.96, 0.16, -0.08, C.brick),
    hull(1, 0.2, 0.08, C.navy),
    box(0.3, 0.36, 0.38, -0.78, 0.28, 0, C.white),
    box(0.2, 0.1, 0.44, -0.74, 0.62, 0, C.white),
    box(0.03, 0.06, 0.36, -0.63, 0.65, 0, C.dark),
    cyl(0.05, 0.06, 0.22, 6, -0.86, 0.68, 0, C.coral),
  ]
  const random = makeRandom(3)
  for (let i = 0; i < 4; i++) {
    for (const side of [-0.11, 0.11]) {
      const high = 1 + Math.floor(random() * 2.6)
      for (let level = 0; level < high; level++) parts.push(box(0.27, 0.13, 0.19, -0.42 + i * 0.29, 0.28 + level * 0.135, side, CARGO[Math.floor(random() * CARGO.length)]))
    }
  }
  return merge(parts)
}

const SAILING = [0, 0.34, 0.68]
const spot = new THREE.Object3D()

/** Ships sail between the port and the gulf, only near the capital. */
export function Ships() {
  const { ships, wakes, lights } = useMemo(() => {
    const many = [...SAILING, 0].map(() => ({ x: 0, y: 0, z: 0 }))
    const wakeMaterial = new THREE.MeshLambertMaterial({ color: '#eefaf8', transparent: true, opacity: 0.5, depthWrite: false })
    const wakeShape = new THREE.BufferGeometry()
    wakeShape.setAttribute('position', new THREE.Float32BufferAttribute([1.05, 0, 0, -2.7, 0, -0.62, -1.5, 0, 0, 1.05, 0, 0, -1.5, 0, 0, -2.7, 0, 0.62], 3))
    wakeShape.computeVertexNormals()
    const wakes = instanced(wakeShape, wakeMaterial, SAILING.map(() => ({ x: 0, y: 0, z: 0 })), false)
    wakes.renderOrder = 2
    return {
      ships: instanced(shipGeometry(), paintMaterial, many),
      wakes,
      lights: instanced(merge([ball(0.05, -0.74, 0.82, 0, '#ffe9b0'), box(0.02, 0.05, 0.3, -0.62, 0.45, 0, C.lamp), ball(0.04, 0.9, 0.34, 0, '#ff5038')]), lampMaterial, many, false),
    }
  }, [])
  const clock = useRef(0)
  useFrame(() => {
    ships.visible = wakes.visible = lights.visible = env.far < 0.5
    if (!ships.visible) return
    clock.current += env.delta
    const t = clock.current
    for (let i = 0; i <= SAILING.length; i++) {
      const bob = Math.sin(t * 1.3 + i * 2) * 0.025
      if (i < SAILING.length) {
        const p = pointAt(SHIP_LANE, SAILING[i] * SHIP_LANE.length + t * 0.55)
        spot.position.set(p.x, 0.03, p.z)
        spot.rotation.set(0, Math.atan2(-p.dz, p.dx), 0)
        spot.updateMatrix()
        wakes.setMatrixAt(i, spot.matrix)
      } else {
        spot.position.set(EDGE + 0.45, 0, 9.9)
        spot.rotation.set(0, Math.PI / 2, 0)
      }
      spot.position.y = 0.05 + bob
      spot.rotation.x = Math.sin(t * 0.9 + i) * 0.03
      spot.scale.setScalar(1.12)
      spot.updateMatrix()
      spot.scale.setScalar(1)
      ships.setMatrixAt(i, spot.matrix)
      lights.setMatrixAt(i, spot.matrix)
    }
    ships.instanceMatrix.needsUpdate = wakes.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={ships} />
      <primitive object={wakes} />
      <primitive object={lights} />
    </>
  )
}

export function Port() {
  const meshes = useMemo(buildPort, [])
  return meshes.map((m) => <primitive key={m.uuid} object={m} />)
}
