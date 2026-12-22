import * as THREE from 'three'
import { TIME } from '../game/balance'

/** Values shared by every shader and moving object. Changed once per frame, never through React. */
export const env = {
  timeOfDay: TIME.startTimeOfDay,
  /** Seconds the world moved this frame, after pause and speed. */
  delta: 0,
  /** 0 close to the ground, 1 in country view. */
  far: 0,
  /** Camera distance with the shape of the screen taken out. */
  viewDistance: 40,
  u: {
    time: { value: 0 },
    night: { value: 0 },
    far: { value: 0 },
    lightDir: { value: new THREE.Vector3(0, 1, 0) },
    lightColor: { value: new THREE.Color() },
    ambient: { value: new THREE.Color() },
    haze: { value: new THREE.Color() },
    fogNear: { value: 60 },
    fogFar: { value: 260 },
  },
}

/** Tall screens see less width, so the camera has to stand further back. */
export const screenFactor = (aspect: number) => (aspect < 1 ? Math.pow(1 / aspect, 0.86) : 1)
