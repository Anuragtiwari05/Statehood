import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { TRAIN } from '../game/balance'
import { RAIL, RAIL_HEIGHT, STATION, TRAIN_LOOP, VISIBLE_LINE, isBridge, railPoint } from '../game/terrain'
import { stepTrain, type TrainState } from '../game/train'
import { smoothstep } from '../game/noise'
import { env } from './env'
import { ball, box, cyl, instanced, merge, ribbon, type Geo, type Item } from './geo'
import { lampMaterial, paintMaterial, plainMaterial } from './materials'
import { C } from './palette'

function buildLine() {
  const points = RAIL.points.map((p, i) => ({ ...p, y: RAIL_HEIGHT[i] }))
  const raise = (dy: number) => points.map((p) => ({ ...p, y: p.y + dy }))
  const parts: Geo[] = [
    ribbon(raise(0.03), 0.6, '#a59a8b'),
    ribbon(raise(0.1), 0.045, C.steel, -0.13),
    ribbon(raise(0.1), 0.045, C.steel, 0.13),
  ]
  const sleepers: Item[] = []
  for (let s = 0; s < RAIL.length; s += 0.21) {
    const p = railPoint(s)
    sleepers.push({ x: p.x, y: p.y + 0.03, z: p.z, turn: Math.atan2(-p.dz, p.dx) })
  }
  // Bridge: a red deck with stone piers.
  let since = 0
  RAIL.points.forEach((p, i) => {
    if (!isBridge(i)) return
    const { dx, dz } = railPoint(i * RAIL.step)
    const turn = Math.atan2(-dz, dx)
    const y = RAIL_HEIGHT[i]
    parts.push(box(0.3, 0.12, 0.74, p.x, y - 0.11, p.z, C.concrete, turn))
    for (const side of [-0.36, 0.36]) parts.push(box(0.3, 0.12, 0.05, p.x - dz * side, y + 0.02, p.z + dx * side, C.coral, turn))
    if (since++ % 4 === 1) parts.push(box(0.2, 2, 0.6, p.x, y - 2.05, p.z, C.concrete, turn))
  })
  // The only station in the country, in the capital.
  const { x, z } = STATION
  const y = RAIL_HEIGHT[Math.round(STATION.s / RAIL.step)]
  parts.push(
    box(4.4, 0.55, 0.62, x, y - 0.42, z - 0.68, C.pavement),
    box(1.5, 0.52, 0.4, x, y + 0.13, z - 0.78, C.cream),
    box(1.7, 0.07, 0.6, x, y + 0.65, z - 0.74, C.terracotta),
    box(0.26, 0.85, 0.26, x + 0.5, y + 0.13, z - 0.82, C.white),
    cyl(0, 0.24, 0.24, 4, x + 0.5, y + 0.98, z - 0.82, C.terracotta),
    box(4.2, 0.05, 0.55, x, y + 0.6, z - 0.55, C.teal),
  )
  for (let k = -3; k <= 3; k++) if (Math.abs(k) > 1) parts.push(box(0.04, 0.5, 0.04, x + k * 0.62, y + 0.13, z - 0.6, C.white))
  const lamps: Geo[] = []
  for (let k = -3; k <= 3; k++) lamps.push(ball(0.04, x + k * 0.62, y + 0.55, z - 0.42, C.lamp))

  const line = new THREE.Mesh(merge(parts), paintMaterial)
  line.castShadow = line.receiveShadow = true
  return [
    line,
    instanced(box(0.09, 0.05, 0.42, 0, 0, 0, C.trunk), paintMaterial, sleepers, false),
    new THREE.Mesh(merge(lamps), lampMaterial),
  ]
}

/** Bold line drawn over the railway in country view. */
function buildMapLine() {
  const points = RAIL.points.map((p, i) => ({ ...p, y: RAIL_HEIGHT[i] + 0.4 }))
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 })
  const under = points.map((p) => ({ ...p, y: p.y - 0.05 }))
  const mesh = new THREE.Mesh(merge([ribbon(under, 0.95, C.dark), ribbon(points, 0.5, '#fff4d6')]), material)
  mesh.renderOrder = 3
  return { mesh, material }
}

function engineGeometry() {
  return merge([
    box(0.92, 0.1, 0.3, 0, 0.1, 0, C.dark),
    box(0.9, 0.26, 0.34, 0, 0.2, 0, C.coral),
    box(0.9, 0.05, 0.345, 0, 0.27, 0, C.white),
    box(0.28, 0.18, 0.32, 0.18, 0.46, 0, C.coral),
    box(0.03, 0.11, 0.26, 0.33, 0.49, 0, C.dark),
    box(0.34, 0.05, 0.36, 0.18, 0.64, 0, C.white),
    cyl(0.04, 0.05, 0.12, 6, -0.22, 0.46, 0, C.dark),
  ])
}

function wagonGeometry() {
  return merge([
    box(0.86, 0.1, 0.28, 0, 0.1, 0, C.dark),
    box(0.88, 0.34, 0.34, 0, 0.2, 0, C.cream),
    box(0.885, 0.08, 0.345, 0, 0.2, 0, C.teal),
    box(0.74, 0.11, 0.348, 0, 0.35, 0, C.navy),
    box(0.9, 0.05, 0.3, 0, 0.54, 0, C.slate),
  ])
}

const spot = new THREE.Object3D()

interface Puff {
  x: number
  y: number
  z: number
  age: number
  size: number
}
const PUFFS = 48
const CHIMNEY = { x: 17.2, y: 1.95, z: 7.1 }

/** The train, only shown near the capital, with its smoke. */
export function Train() {
  const parts = useMemo(() => {
    const wagons = Array.from({ length: TRAIN.wagons }, () => ({ x: 0, y: 0, z: 0 }))
    return {
      engine: instanced(engineGeometry(), paintMaterial, [{ x: 0, y: 0, z: 0 }]),
      wagons: instanced(wagonGeometry(), paintMaterial, wagons),
      engineLights: instanced(merge([ball(0.05, 0.47, 0.3, 0, '#fff3cc'), box(1.5, 0.005, 0.3, 1.25, 0.13, 0, '#5c4c26')]), lampMaterial, [{ x: 0, y: 0, z: 0 }], false),
      wagonLights: instanced(merge([box(0.72, 0.09, 0.36, 0, 0.36, 0, '#d9994a')]), lampMaterial, wagons, false),
      smoke: instanced(new THREE.IcosahedronGeometry(1, 0), plainMaterial.clone(), Array.from({ length: PUFFS }, () => ({ x: 0, y: -9, z: 0, sx: 0, sy: 0, sz: 0, color: '#eef0ee' })), false),
      chimney: (() => {
        const mesh = new THREE.Mesh(merge([box(0.8, 0.5, 0.7, 17.2, 0.8, 7.1, C.brick), cyl(0.09, 0.13, 1.15, 8, CHIMNEY.x, 0.8, CHIMNEY.z, C.terracotta), cyl(0.1, 0.1, 0.12, 8, CHIMNEY.x, 1.72, CHIMNEY.z, C.white)]), paintMaterial)
        mesh.castShadow = true
        return mesh
      })(),
    }
  }, [])
  const train = useRef<TrainState>({ s: 9, speed: TRAIN.maxSpeed, waiting: 0 })
  const puffs = useRef<Puff[]>(Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, age: 99, size: 0 })))
  const smoke = useRef({ next: 0, engine: 0, chimney: 0 })
  const stops = useMemo(() => [STATION.s - VISIBLE_LINE.start + 1.9], [])

  useFrame(() => {
    const show = env.far < 0.5
    parts.engine.visible = parts.wagons.visible = parts.engineLights.visible = parts.wagonLights.visible = parts.smoke.visible = show
    train.current = stepTrain(train.current, env.delta, stops, TRAIN_LOOP)
    if (!show) return

    /** Put one vehicle on the track. It shrinks away where the visible line ends. */
    const place = (travelled: number, meshes: THREE.InstancedMesh[], index: number) => {
      const s = VISIBLE_LINE.start + travelled
      const size = travelled < 0 ? 0 : smoothstep(0, 1.6, travelled) * smoothstep(0, 1.6, VISIBLE_LINE.end - s)
      const p = railPoint(s)
      const ahead = railPoint(s + 0.4)
      const behind = railPoint(s - 0.4)
      spot.position.set(p.x, p.y + 0.02, p.z)
      spot.rotation.set(0, Math.atan2(-(ahead.z - behind.z), ahead.x - behind.x), Math.atan2(ahead.y - behind.y, 0.8), 'YXZ')
      spot.scale.setScalar(size)
      spot.updateMatrix()
      for (const m of meshes) {
        m.setMatrixAt(index, spot.matrix)
        m.instanceMatrix.needsUpdate = true
      }
      return { p, size, turn: spot.rotation.y }
    }
    const engine = place(train.current.s, [parts.engine, parts.engineLights], 0)
    for (let i = 0; i < TRAIN.wagons; i++) place(train.current.s - (i + 1) * TRAIN.wagonGap, [parts.wagons, parts.wagonLights], i)

    const emit = (x: number, y: number, z: number, size: number) => {
      puffs.current[smoke.current.next] = { x, y, z, age: 0, size }
      smoke.current.next = (smoke.current.next + 1) % PUFFS
    }
    smoke.current.engine += env.delta * (0.35 + train.current.speed)
    smoke.current.chimney += env.delta
    if (smoke.current.engine > 0.5) {
      smoke.current.engine = 0
      if (engine.size > 0.9) emit(engine.p.x - engine.p.dx * 0.22, engine.p.y + 0.62, engine.p.z - engine.p.dz * 0.22, 0.1)
    }
    if (smoke.current.chimney > 0.42) {
      smoke.current.chimney = 0
      emit(CHIMNEY.x, CHIMNEY.y, CHIMNEY.z, 0.14)
    }
    puffs.current.forEach((p, i) => {
      p.age += env.delta
      const life = p.age / 3.2
      const size = life >= 1 ? 0 : p.size * (0.7 + life * 2) * smoothstep(1, 0.55, life)
      spot.position.set(p.x + p.age * 0.16, p.y + p.age * 0.34, p.z - p.age * 0.05)
      spot.rotation.set(i, i * 2 + p.age * 0.4, 0)
      spot.scale.setScalar(size)
      spot.updateMatrix()
      parts.smoke.setMatrixAt(i, spot.matrix)
    })
    parts.smoke.instanceMatrix.needsUpdate = true
  })
  return Object.values(parts).map((m) => <primitive key={m.uuid} object={m} />)
}

export function Railway() {
  const meshes = useMemo(buildLine, [])
  const map = useMemo(buildMapLine, [])
  useFrame(() => {
    map.material.opacity = env.far
    map.mesh.visible = env.far > 0.01
  })
  return (
    <>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      <primitive object={map.mesh} />
    </>
  )
}
