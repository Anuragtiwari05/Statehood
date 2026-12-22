import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { Camera } from './Camera'
import { Cars, City } from './City'
import { Labels } from './Labels'
import { Port, Ships } from './Port'
import { Railway, Train } from './Railway'
import { Clouds, Sky } from './Sky'
import { Terrain } from './Terrain'
import { Trees } from './Trees'
import { Water } from './Water'

const SHARPEST = Math.min(window.devicePixelRatio || 1, 1.75)

/** Prepares every shader at the same time before the first picture, which makes opening much faster. */
function Prepare({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    let open = true
    gl.compileAsync(scene, camera).finally(() => open && onReady())
    return () => {
      open = false
    }
  }, [gl, scene, camera, onReady])
  return null
}

export function World({ ready, onReady }: { ready: boolean; onReady: () => void }) {
  // Slow phones get a softer picture instead of a jerky one.
  const [dpr, setDpr] = useState(SHARPEST)
  return (
    <Canvas
      dpr={dpr}
      shadows={{ type: THREE.PCFShadowMap }}
      camera={{ fov: 35, near: 2, far: 1400 }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
      frameloop={ready ? 'always' : 'never'}
    >
      <PerformanceMonitor
        bounds={() => [38, 55]}
        flipflops={3}
        onDecline={() => setDpr((d) => Math.max(0.8, d - 0.25))}
        onIncline={() => setDpr((d) => Math.min(SHARPEST, d + 0.25))}
      >
        <Sky />
        <Camera />
        <Terrain />
        <Water />
        <Trees />
        <City />
        <Cars />
        <Port />
        <Ships />
        <Railway />
        <Train />
        <Clouds />
        <Labels />
        <Prepare onReady={onReady} />
      </PerformanceMonitor>
    </Canvas>
  )
}
