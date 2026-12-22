import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { makeRandom } from '../game/noise'
import { pointAt } from '../game/path'
import { CITY, ROADS, TOWNS, groundHeight } from '../game/terrain'
import { env } from './env'
import { ball, box, cyl, gable, instanced, merge, paint, ribbon, type Geo, type Item } from './geo'
import { buildingMaterial, lampMaterial, paintMaterial, plainMaterial } from './materials'
import { C, ROOFS, TOWERS, WALLS } from './palette'

const PITCH = 1.55
const BLOCK = 1.16
const Y = 0.7
const TOP = Y + 0.13

function layout() {
  const random = makeRandom(5)
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)]
  const walls: Item[] = []
  const roofs: Item[] = []
  const props: Geo[] = []
  const lamps: Geo[] = []

  const building = (x: number, z: number, w: number, h: number, d: number, color: string, turn = 0, y = TOP) =>
    walls.push({ x, y, z, sx: w, sy: h, sz: d, color, turn })
  const house = (x: number, z: number, size: number, turn: number, y = TOP) => {
    const h = size * (0.5 + random() * 0.3)
    building(x, z, size, h, size * 1.25, pick(WALLS), turn, y)
    roofs.push({ x, y: y + h, z, sx: size * 1.18, sy: size * 0.48, sz: size * 1.4, color: pick(ROOFS), turn })
  }

  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      const r = Math.hypot(i, j)
      if (r > 3.7) continue
      const x = CITY.x + i * PITCH
      const z = CITY.z + j * PITCH
      props.push(box(PITCH, 0.2, PITCH, x, Y - 0.12, z, C.asphalt))
      const park = (i === -2 && j === 1) || (i === 2 && j === -2) || (i === 1 && j === 3)
      props.push(box(BLOCK, 0.1, BLOCK, x, TOP - 0.1, z, park ? C.grass : C.pavement))
      for (const s of [-1, 1]) lamps.push(ball(0.035, x + s * 0.6, TOP + 0.24, z + s * 0.6, C.lamp))

      if (i === 0 && j === 0) {
        // Government square with the flag.
        props.push(
          box(0.95, 0.12, 0.6, x, TOP, z - 0.18, C.white),
          box(0.8, 0.34, 0.42, x, TOP + 0.12, z - 0.18, C.cream),
          cyl(0.2, 0.22, 0.16, 12, x, TOP + 0.46, z - 0.18, C.white),
          paint(new THREE.SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, TOP + 0.62, z - 0.18), C.teal),
          cyl(0.02, 0.02, 0.24, 5, x, TOP + 0.8, z - 0.18, C.gold),
          cyl(0.018, 0.024, 1.5, 5, x, TOP, z + 0.36, C.white),
        )
        for (let k = -3; k <= 3; k++) props.push(cyl(0.025, 0.025, 0.3, 6, x + k * 0.12, TOP + 0.12, z + 0.08, C.white))
      } else if (park) {
        for (let k = 0; k < 9; k++) {
          const tx = x + (random() - 0.5) * 0.95
          const tz = z + (random() - 0.5) * 0.95
          props.push(cyl(0.02, 0.03, 0.12, 4, tx, TOP, tz, C.trunk), ball(0.12 + random() * 0.05, tx, TOP + 0.2, tz, C.leaf))
        }
      } else if (r < 1.5) {
        const h = 2 + random() * 1.6 - r * 0.45
        const twin = random() > 0.45
        building(x + (twin ? -0.28 : 0), z, twin ? 0.46 : 0.8, h, 0.8, pick(TOWERS))
        if (twin) building(x + 0.28, z + 0.05, 0.44, h * (0.55 + random() * 0.3), 0.7, pick(TOWERS))
        props.push(box(0.2, 0.12, 0.24, x + (twin ? -0.28 : 0), TOP + h, z, C.steel))
        if (random() > 0.5) props.push(cyl(0.008, 0.014, 0.5, 4, x + (twin ? -0.28 : 0), TOP + h + 0.1, z, C.dark))
      } else if (r < 2.7) {
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const h = 0.5 + random() * random() * 1.5
          building(x + a * 0.28, z + b * 0.28, 0.42 + random() * 0.08, h, 0.42 + random() * 0.08, pick(random() > 0.6 ? TOWERS : WALLS))
        }
      } else {
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) house(x + a * 0.28, z + b * 0.28, 0.32, random() > 0.5 ? 0 : Math.PI / 2)
      }
    }
  }

  // Other towns are small and simple.
  for (const t of TOWNS) {
    const count = t.capital ? 46 : 22
    const spread = t.capital ? 2.9 : 2.1
    for (let k = 0; k < count; k++) {
      const a = k * 2.39996
      const r = Math.sqrt((k + 0.6) / count) * spread
      const x = t.x + Math.cos(a) * r
      const z = t.z + Math.sin(a) * r
      const y = groundHeight(x, z) - 0.05
      const turn = Math.round(random() * 4) * 0.39 + t.x
      if (t.capital && r < 1.7) building(x, z, 0.46, 0.7 + random() * 1.7 * (1.9 - r), 0.46, pick(TOWERS), t.x, y)
      else house(x, z, 0.36 + random() * 0.08, turn, y)
    }
    const y = groundHeight(t.x, t.z)
    props.push(cyl(spread + 0.25, spread + 0.35, 0.06, 14, t.x, y - 0.03, t.z, C.concrete))
    lamps.push(ball(0.05, t.x, y + 0.5, t.z, C.lamp))
  }

  for (const road of ROADS) {
    const points = road.points.map((p) => ({ ...p, y: groundHeight(p.x, p.z) + 0.07 }))
    props.push(ribbon(points, 0.42, C.road))
  }
  return { walls, roofs, props, lamps, random }
}

function buildCity() {
  const { walls, roofs, props, lamps, random } = layout()
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const sizes = new Float32Array(walls.length * 4)
  walls.forEach((w, i) => sizes.set([w.sx!, w.sy!, w.sz!, random()], i * 4))
  unit.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 4))
  const propMesh = new THREE.Mesh(merge(props), paintMaterial)
  propMesh.castShadow = propMesh.receiveShadow = true
  return [
    instanced(unit, buildingMaterial, walls),
    instanced(gable(), plainMaterial, roofs),
    propMesh,
    new THREE.Mesh(merge(lamps), lampMaterial),
  ]
}

/** Warm light on the ground round each town at night. */
function buildGlow() {
  const geo = new THREE.RingGeometry(0, 1, 28, 8).rotateX(-Math.PI / 2)
  const colors: number[] = []
  const c = new THREE.Color('#ff9d45')
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const k = 0.3 * (1 - Math.min(1, Math.hypot(geo.attributes.position.getX(i), geo.attributes.position.getZ(i)))) ** 2.2
    colors.push(c.r * k, c.g * k, c.b * k)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const items = [
    { x: CITY.x, y: 1.05, z: CITY.z, sx: 9, sy: 1, sz: 9 },
    { x: 17, y: 1.0, z: 10, sx: 4.5, sy: 1, sz: 5 },
    ...TOWNS.map((t) => ({ x: t.x, y: 1.0, z: t.z, sx: 4.6, sy: 1, sz: 4.6 })),
  ]
  return instanced(geo, lampMaterial, items, false)
}

function flagTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 64
  const g = canvas.getContext('2d')!
  g.fillStyle = C.teal
  g.fillRect(0, 0, 96, 64)
  g.fillStyle = C.white
  g.fillRect(0, 42, 96, 22)
  g.fillStyle = C.gold
  g.beginPath()
  g.arc(48, 42, 17, Math.PI, 0)
  g.fill()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function Flag() {
  const { geo, material } = useMemo(() => {
    const material = new THREE.MeshLambertMaterial({ map: flagTexture(), side: THREE.DoubleSide })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = env.u.time
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(uv.x * 7.0 - uTime * 5.0) * 0.05 * uv.x;')
    }
    return { geo: new THREE.PlaneGeometry(0.66, 0.44, 12, 2).translate(0.35, 0, 0), material }
  }, [])
  return <mesh geometry={geo} material={material} position={[CITY.x, TOP + 1.26, CITY.z + 0.36]} castShadow />
}

interface Car {
  at: (s: number) => { x: number; y: number; z: number; turn: number }
  length: number
  speed: number
  offset: number
}

function buildCars() {
  const random = makeRandom(21)
  const cars: Car[] = []
  for (let line = -3; line <= 2; line++) {
    const k = (line + 0.5) * PITCH
    const half = Math.sqrt(Math.max(1, (3.4 * PITCH) ** 2 - k * k))
    for (const across of [true, false]) {
      for (const way of [-1, 1]) {
        for (let c = 0; c < 2; c++) {
          cars.push({
            length: half * 2,
            speed: 0.55 + random() * 0.4,
            offset: random() * half * 2,
            at: (s) => {
              const u = (s - half) * way
              const lane = 0.09 * way
              return across
                ? { x: CITY.x + u, y: TOP - 0.04, z: CITY.z + k + lane, turn: way > 0 ? 0 : Math.PI }
                : { x: CITY.x + k - lane, y: TOP - 0.04, z: CITY.z + u, turn: way > 0 ? -Math.PI / 2 : Math.PI / 2 }
            },
          })
        }
      }
    }
  }
  const road = ROADS[0]
  for (let c = 0; c < 8; c++) {
    const way = c % 2 ? 1 : -1
    cars.push({
      length: road.length,
      speed: 0.7 + random() * 0.3,
      offset: random() * road.length,
      at: (s) => {
        const p = pointAt(road, way > 0 ? s : road.length - s)
        const x = p.x - p.dz * 0.1 * way
        const z = p.z + p.dx * 0.1 * way
        return { x, y: groundHeight(x, z) + 0.07, z, turn: Math.atan2(-p.dz * way, p.dx * way) }
      },
    })
  }
  const colors = [C.coral, C.white, C.gold, C.navy, C.teal, '#d9dde0']
  const body = instanced(
    merge([box(0.19, 0.055, 0.09, 0, 0.015, 0, '#ffffff'), box(0.1, 0.045, 0.08, -0.01, 0.07, 0, '#9fb4c2')]),
    paintMaterial,
    cars.map((_, i) => ({ x: 0, y: 0, z: 0, color: colors[i % colors.length] })),
  )
  const lights = instanced(
    merge([box(0.02, 0.03, 0.08, 0.1, 0.03, 0, '#fff1c4'), box(0.26, 0.004, 0.13, 0.25, 0.004, 0, '#6b5a30'), box(0.015, 0.025, 0.08, -0.1, 0.035, 0, '#ff3020')]),
    lampMaterial,
    cars.map(() => ({ x: 0, y: 0, z: 0 })),
    false,
  )
  return { cars, body, lights }
}

const spot = new THREE.Object3D()

/** Small cars, only in the capital. */
export function Cars() {
  const { cars, body, lights } = useMemo(buildCars, [])
  const clock = useRef(0)
  useFrame(() => {
    body.visible = lights.visible = env.far < 0.5
    if (!body.visible) return
    clock.current += env.delta
    cars.forEach((car, i) => {
      const p = car.at((car.offset + clock.current * car.speed) % car.length)
      spot.position.set(p.x, p.y, p.z)
      spot.rotation.set(0, p.turn, 0)
      spot.updateMatrix()
      body.setMatrixAt(i, spot.matrix)
      lights.setMatrixAt(i, spot.matrix)
    })
    body.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={body} />
      <primitive object={lights} />
    </>
  )
}

export function City() {
  const meshes = useMemo(() => [...buildCity(), buildGlow()], [])
  return (
    <>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      <Flag />
    </>
  )
}
