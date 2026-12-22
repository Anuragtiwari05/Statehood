import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { nightAmount, stepTimeOfDay, sunHeight } from '../game/clock'
import { clamp, makeRandom, smoothstep } from '../game/noise'
import { useLook } from '../ui/store'
import { env, screenFactor } from './env'
import { ball, instanced, merge } from './geo'
import { lampMaterial } from './materials'

/** Light at four heights of the sun. Values between them are blended. */
const KEYS = [
  { at: -0.25, haze: '#1f3352', light: '#a9c4ff', power: 1.15, above: '#8fa6d6', below: '#4a5876', fill: 1.35 },
  { at: 0.02, haze: '#e08f74', light: '#ff8a52', power: 1.7, above: '#d3b4cf', below: '#a88478', fill: 2.1 },
  { at: 0.22, haze: '#f3cfa4', light: '#ffc383', power: 2.3, above: '#bcd0e8', below: '#9a8a68', fill: 1.55 },
  { at: 0.6, haze: '#b9dfea', light: '#fff1d8', power: 2.9, above: '#d5ebfb', below: '#a5a878', fill: 1.8 },
].map((k) => ({
  ...k,
  haze: new THREE.Color(k.haze),
  light: new THREE.Color(k.light),
  above: new THREE.Color(k.above),
  below: new THREE.Color(k.below),
}))

const target = new THREE.Vector3()

/** Runs the clock, the sun, the moon, the haze and the shadows. */
export function Sky() {
  const light = useRef<THREE.DirectionalLight>(null!)
  const fill = useRef<THREE.HemisphereLight>(null!)
  const { scene, gl } = useThree()
  const fog = useMemo(() => new THREE.Fog('#ffffff', 60, 260), [])
  const frame = useRef(0)

  useFrame(({ camera, controls, size }, realDelta) => {
    const { speed, countryView, setCountryView } = useLook.getState()
    const dt = Math.min(realDelta, 0.1)
    env.delta = dt * speed
    env.timeOfDay = stepTimeOfDay(env.timeOfDay, dt, speed)
    env.u.time.value += dt * Math.min(speed, 1)
    env.u.night.value = nightAmount(env.timeOfDay)
    lampMaterial.color.setScalar(env.u.night.value)

    const orbit = controls as unknown as { target: THREE.Vector3 } | null
    if (orbit) target.copy(orbit.target)
    const distance = camera.position.distanceTo(target)
    env.viewDistance = distance / screenFactor(size.width / size.height)
    env.far = env.u.far.value = smoothstep(52, 78, env.viewDistance)
    if (env.far > 0.5 !== countryView) setCountryView(env.far > 0.5)

    const h = sunHeight(env.timeOfDay)
    let i = 0
    while (i < KEYS.length - 2 && h > KEYS[i + 1].at) i++
    const [a, b] = [KEYS[i], KEYS[i + 1]]
    const t = clamp((h - a.at) / (b.at - a.at))

    // The sun fades out at the horizon, then the moon takes over the same lamp.
    const isMoon = h < -0.02
    const handover = smoothstep(0, 0.1, Math.abs(h + 0.02))
    const angle = (env.timeOfDay - 0.25 - (isMoon ? 0.5 : 0)) * Math.PI * 2
    const dir = env.u.lightDir.value.set(-Math.cos(angle) * -0.95, Math.max(0.14, Math.sin(angle)), 0.42).normalize()
    const power = (a.power + (b.power - a.power) * t) * handover
    light.current.color.copy(a.light).lerp(b.light, t)
    light.current.intensity = power
    env.u.lightColor.value.copy(light.current.color).multiplyScalar(power * 0.36)
    fill.current.color.copy(a.above).lerp(b.above, t)
    fill.current.groundColor.copy(a.below).lerp(b.below, t)
    fill.current.intensity = a.fill + (b.fill - a.fill) * t
    env.u.ambient.value.copy(fill.current.color).multiplyScalar(fill.current.intensity * 0.34)

    env.u.haze.value.copy(a.haze).lerp(b.haze, t)
    fog.color.copy(env.u.haze.value)
    fog.near = env.u.fogNear.value = distance * 1.25 + 25
    fog.far = env.u.fogFar.value = distance * 2.7 + 190
    if (!(scene.background instanceof THREE.Color)) scene.background = new THREE.Color()
    scene.background.copy(fog.color)

    // Keep the shadow box tight round what the camera sees.
    const reach = clamp(env.viewDistance * 0.72, 20, 100)
    const box = light.current.shadow.camera
    if (Math.abs(box.right - reach) > reach * 0.04) {
      box.left = box.bottom = -reach
      box.right = box.top = reach
      box.updateProjectionMatrix()
      light.current.shadow.normalBias = reach * 0.0016
    }
    const snap = reach / 40
    target.set(Math.round(target.x / snap) * snap, 0, Math.round(target.z / snap) * snap)
    light.current.target.position.copy(target)
    light.current.target.updateMatrixWorld()
    light.current.position.copy(target).addScaledVector(dir, 150)

    // Shadows change slowly, so drawing them every other frame is enough.
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = frame.current++ % 2 === 0
  }, -1)

  return (
    <>
      <primitive object={fog} attach="fog" />
      <hemisphereLight ref={fill} />
      <directionalLight ref={light} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-camera-near={20} shadow-camera-far={290} />
    </>
  )
}

const spot = new THREE.Object3D()

export function Clouds() {
  const { mesh, clouds } = useMemo(() => {
    const random = makeRandom(31)
    const rows = [-66, -52, -38, -28, -22, 34, 46, 58, 70]
    const clouds = rows.map((z, i) => ({ x: random() * 200 - 100, y: 10.5 + random() * 3, z, size: 1.1 + random() * 1.1, speed: 0.5 + (i % 3) * 0.16 }))
    const geo = merge([
      ball(1.5, 0, 0, 0, '#ffffff', 1).scale(1.2, 0.55, 0.9),
      ball(1.1, 1.6, -0.12, 0.3, '#ffffff', 1).scale(1, 0.55, 0.9),
      ball(1, -1.6, -0.1, -0.2, '#ffffff', 1).scale(1.1, 0.5, 0.9),
    ])
    const material = new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.9 })
    return { mesh: instanced(geo, material, clouds.map((c) => ({ x: c.x, y: c.y, z: c.z }))), clouds }
  }, [])
  useFrame(() => {
    clouds.forEach((c, i) => {
      c.x += c.speed * env.delta
      if (c.x > 110) c.x = -110
      spot.position.set(c.x, c.y, c.z)
      spot.scale.setScalar(c.size * smoothstep(110, 92, Math.abs(c.x)))
      spot.updateMatrix()
      mesh.setMatrixAt(i, spot.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}
