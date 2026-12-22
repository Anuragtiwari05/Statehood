import { MapControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type ComponentRef } from 'react'
import * as THREE from 'three'
import { clamp } from '../game/noise'
import { CAPITAL_VIEW, useLook, type FlyTo } from '../ui/store'
import { screenFactor } from './env'

const TURN = 0.32
const goal = new THREE.Vector3()

function standAt(to: FlyTo, factor: number, out: THREE.Vector3) {
  const d = to.distance * factor
  return out.set(
    to.x + Math.sin(TURN) * Math.sin(to.tilt) * d,
    Math.cos(to.tilt) * d,
    to.z + Math.cos(TURN) * Math.sin(to.tilt) * d,
  )
}

/** The port is on the right of the capital, so tall screens look a little further that way. */
const opening = (tall: boolean): FlyTo => (tall ? { ...CAPITAL_VIEW, x: 10.5 } : CAPITAL_VIEW)

export function Camera() {
  const controls = useRef<ComponentRef<typeof MapControls>>(null)
  const { camera, size } = useThree()
  const factor = screenFactor(size.width / size.height)

  useEffect(() => {
    const view = opening(factor > 1)
    standAt(view, factor, camera.position)
    controls.current?.target.set(view.x, 0, view.z)
    controls.current?.update()
    // Only when the game opens. Turning the phone must not move the player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame((_, delta) => {
    const c = controls.current
    if (!c) return
    const { flight: asked, land } = useLook.getState()
    if (asked) {
      const flight = asked === CAPITAL_VIEW ? opening(factor > 1) : asked
      const k = 1 - Math.exp(-Math.min(delta, 0.05) * 4)
      standAt(flight, factor, goal)
      camera.position.lerp(goal, k)
      c.target.lerp(goal.clone().set(flight.x, 0, flight.z), k)
      standAt(flight, factor, goal)
      if (camera.position.distanceTo(goal) < 0.15) land()
    }
    c.target.set(clamp(c.target.x, -70, 70), 0, clamp(c.target.z, -70, 70))
  })

  return (
    <MapControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.09}
      minDistance={11 * factor}
      maxDistance={250 * factor}
      minPolarAngle={0.12}
      maxPolarAngle={1.24}
      zoomSpeed={1.1}
      onStart={() => useLook.getState().land()}
    />
  )
}
