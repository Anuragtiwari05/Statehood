import * as THREE from 'three'
import type { Relief } from '../game/cityLand'
import { clamp } from '../game/noise'

export interface Look {
  x: number
  z: number
  distance: number
  /** 0 looks north, like the map. */
  turn: number
  /** Straight down is PI / 2. */
  tilt: number
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

/** Moves the camera with fingers, mouse, keys and buttons. */
export class CameraMan {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 1, 24000)
  /** Where the camera should go, and where it is now. */
  want: Look
  now: Look
  moving = true
  private trip: { from: Look; to: Look; start: number; length: number; done: () => void } | null = null
  private fingers = new Map<number, { x: number; y: number }>()
  private keys = new Set<string>()
  private stop: (() => void)[] = []
  /** A short press that did not move. */
  onTap: (x: number, y: number) => void = () => {}
  /** True when the finger takes hold of the preview instead of the land. */
  onGrab: (x: number, y: number) => boolean = () => false
  onPull: (x: number, y: number) => void = () => {}

  constructor(
    private element: HTMLElement,
    private land: Relief,
    private reach: number,
    start: Look,
  ) {
    this.want = { ...start }
    this.now = { ...start }
    this.listen()
  }

  private on<K extends keyof HTMLElementEventMap>(name: K, run: (e: HTMLElementEventMap[K]) => void) {
    this.element.addEventListener(name, run as EventListener, { passive: false })
    this.stop.push(() => this.element.removeEventListener(name, run as EventListener))
  }

  private listen() {
    let turning = false
    let press: { x: number; y: number; time: number; still: boolean; holds: boolean } | null = null
    this.on('contextmenu', (e) => e.preventDefault())
    this.on('pointerdown', (e) => {
      this.element.focus({ preventScroll: true })
      this.element.setPointerCapture(e.pointerId)
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      turning = e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey
      if (e.button === 1) e.preventDefault()
      press = this.fingers.size === 1 && !turning && !this.trip ? { x: e.clientX, y: e.clientY, time: performance.now(), still: true, holds: this.onGrab(e.clientX, e.clientY) } : null
    })
    this.on('pointermove', (e) => {
      const before = this.fingers.get(e.pointerId)
      if (!before || this.trip) return
      const after = { x: e.clientX, y: e.clientY }
      if (press?.still) {
        // Fingers are never quite still.
        if (Math.hypot(after.x - press.x, after.y - press.y) < (e.pointerType === 'mouse' ? 4 : 9)) return
        press.still = false
      }
      if (this.fingers.size === 1) {
        if (turning) this.rotate(-(after.x - before.x) * 0.006, (after.y - before.y) * 0.005)
        else if (press?.holds) this.onPull(after.x, after.y)
        else this.drag(before, after)
      } else if (this.fingers.size === 2) {
        const other = [...this.fingers].find(([k]) => k !== e.pointerId)![1]
        const [a, b] = [Math.hypot(before.x - other.x, before.y - other.y), Math.hypot(after.x - other.x, after.y - other.y)]
        if (a > 10 && b > 10) this.zoom(a / b)
        let twist = Math.atan2(after.y - other.y, after.x - other.x) - Math.atan2(before.y - other.y, before.x - other.x)
        if (twist > Math.PI) twist -= Math.PI * 2
        if (twist < -Math.PI) twist += Math.PI * 2
        // Both fingers move the middle: across moves the city, up and down tilts it.
        this.rotate(twist, (after.y - before.y) * 0.0032)
        this.drag({ x: before.x / 2, y: 0 }, { x: after.x / 2, y: 0 })
      }
      this.fingers.set(e.pointerId, after)
    })
    const up = (e: PointerEvent) => {
      this.fingers.delete(e.pointerId)
      if (e.type === 'pointerup' && press?.still && performance.now() - press.time < 600) this.onTap(e.clientX, e.clientY)
      press = null
    }
    this.on('pointerup', up)
    this.on('pointercancel', up)
    this.on('wheel', (e) => {
      e.preventDefault()
      if (!this.trip) this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * 0.0016))
    })
    this.on('keydown', (e) => this.keys.add(e.key))
    this.on('keyup', (e) => this.keys.delete(e.key))
    this.on('blur', () => this.keys.clear())
  }

  zoom(factor: number) {
    this.want.distance = clamp(this.want.distance * factor, 55, 2600)
  }

  rotate(turn: number, tilt: number) {
    this.want.turn += turn
    this.want.tilt = clamp(this.want.tilt + tilt, 0.14, 1.5)
  }

  private drag(a: { x: number; y: number }, b: { x: number; y: number }) {
    const metres = (2 * this.now.distance * Math.tan((this.camera.fov * Math.PI) / 360)) / this.element.clientHeight
    this.move(-(b.x - a.x) * metres, (-(b.y - a.y) * metres) / Math.max(0.35, Math.sin(this.now.tilt)))
  }

  /** right and down are metres on the screen. */
  move(right: number, down: number) {
    const [c, s] = [Math.cos(this.want.turn), Math.sin(this.want.turn)]
    this.want.x += right * c + down * s
    this.want.z += -right * s + down * c
    const l = Math.hypot(this.want.x, this.want.z)
    if (l > this.reach) {
      this.want.x *= this.reach / l
      this.want.z *= this.reach / l
    }
  }

  fly(to: Look, length: number) {
    return new Promise<void>((done) => {
      this.trip = { from: { ...this.now }, to, start: performance.now(), length, done }
    })
  }

  update(seconds: number, now: number) {
    const before = { ...this.now }
    if (this.trip) {
      const t = Math.min(1, (now - this.trip.start) / this.trip.length)
      const k = ease(Math.max(0, t))
      const { from, to, done } = this.trip
      for (const key of ['x', 'z', 'turn', 'tilt'] as const) this.now[key] = from[key] + (to[key] - from[key]) * k
      this.now.distance = from.distance * (to.distance / from.distance) ** k
      this.want = { ...this.now }
      if (t >= 1) {
        this.trip = null
        done()
      }
    } else {
      const step = this.now.distance * seconds * 0.9
      if (this.keys.has('ArrowLeft') || this.keys.has('a')) this.move(-step, 0)
      if (this.keys.has('ArrowRight') || this.keys.has('d')) this.move(step, 0)
      if (this.keys.has('ArrowUp') || this.keys.has('w')) this.move(0, -step)
      if (this.keys.has('ArrowDown') || this.keys.has('s')) this.move(0, step)
      if (this.keys.has('q')) this.rotate(seconds * 1.3, 0)
      if (this.keys.has('e')) this.rotate(-seconds * 1.3, 0)
      if (this.keys.has('+') || this.keys.has('=')) this.zoom(1 - seconds)
      if (this.keys.has('-')) this.zoom(1 + seconds)
      const k = 1 - Math.exp(-seconds * 13)
      for (const key of ['x', 'z', 'turn', 'tilt', 'distance'] as const) this.now[key] += (this.want[key] - this.now[key]) * k
    }
    const { x, z, distance, turn, tilt } = this.now
    this.moving = Math.abs(before.x - x) + Math.abs(before.z - z) > distance * 1e-5 || Math.abs(before.turn - turn) + Math.abs(before.tilt - tilt) > 1e-5 || Math.abs(before.distance / distance - 1) > 1e-5
    const y = Math.max(0, this.land.height(x, z)) + 6
    const flat = Math.cos(tilt) * distance
    const [px, pz] = [x + Math.sin(turn) * flat, z + Math.cos(turn) * flat]
    const c = this.camera
    c.position.set(px, Math.max(y + Math.sin(tilt) * distance, Math.max(0, this.land.height(px, pz)) + 7), pz)
    c.up.set(-Math.sin(turn) * Math.sin(tilt), Math.cos(tilt), -Math.cos(turn) * Math.sin(tilt))
    c.lookAt(x, y, z)
    const near = clamp(distance * 0.03, 1, 60)
    if (c.near !== near) {
      c.near = near
      c.updateProjectionMatrix()
    }
    c.updateMatrixWorld()
  }

  dispose() {
    this.stop.forEach((f) => f())
  }
}
