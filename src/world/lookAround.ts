import * as THREE from 'three'

export interface Stance {
  at: [number, number, number]
  look: [number, number, number]
}

const ease = (t: number) => t * t * (3 - 2 * t)

/** Standing in a room: drag to look around, pinch or use the wheel to look closer. */
export class LookAround {
  /** A tap that did not drag. */
  onTap?: () => void
  private turn = 0
  private tilt = 0
  private wide = 60
  private closer = 1
  private fly: { from: THREE.Vector3; to: THREE.Vector3; turn: [number, number]; tilt: [number, number]; start: number } | null = null
  private listeners = new AbortController()

  constructor(private camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement, private changed: () => void = () => {}) {
    const { signal } = this.listeners
    const down = new Map<number, { x: number; y: number }>()
    let gap = 0
    let still = 0
    const apart = () => {
      const [a, b] = [...down.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    canvas.addEventListener('pointerdown', (e) => {
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.fly = null
      still = down.size === 1 ? performance.now() : 0
      if (down.size === 2) gap = apart()
      canvas.setPointerCapture(e.pointerId)
    }, { signal })
    canvas.addEventListener('pointermove', (e) => {
      const last = down.get(e.pointerId)
      if (!last) return
      const [dx, dy] = [e.clientX - last.x, e.clientY - last.y]
      // A finger is never quite still.
      if (still && Math.hypot(dx, dy) < 5) return
      still = 0
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (down.size > 1) {
        const now = apart()
        if (gap) this.zoom(gap / now)
        gap = now
        return
      }
      const k = (camera.fov / canvas.clientHeight) * 0.0175
      this.aim(this.turn + dx * k, this.tilt + dy * k)
    }, { signal })
    const end = (e: PointerEvent) => {
      if (e.type === 'pointerup' && still && performance.now() - still < 500) this.onTap?.()
      still = 0
      gap = 0
      down.delete(e.pointerId)
    }
    canvas.addEventListener('pointerup', end, { signal })
    canvas.addEventListener('pointercancel', end, { signal })
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault()
      this.zoom(Math.exp(e.deltaY * 0.001))
    }, { signal, passive: false })
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]
      if (!step) return
      e.preventDefault()
      this.aim(this.turn + step[0], this.tilt + step[1])
    }, { signal })
  }

  private aim(turn: number, tilt: number) {
    this.turn = turn
    this.tilt = Math.max(-1, Math.min(1.1, tilt))
    this.changed()
  }

  private toward({ at, look }: Stance) {
    const [dx, dy, dz] = [0, 1, 2].map((k) => look[k] - at[k])
    return { turn: Math.atan2(-dx, -dz), tilt: Math.atan2(dy, Math.hypot(dx, dz)) }
  }

  stand(s: Stance) {
    this.fly = null
    this.camera.position.set(...s.at)
    const { turn, tilt } = this.toward(s)
    this.aim(turn, tilt)
  }

  goTo(s: Stance) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return this.stand(s)
    const to = this.toward(s)
    const near = this.turn + Math.atan2(Math.sin(to.turn - this.turn), Math.cos(to.turn - this.turn))
    this.fly = { from: this.camera.position.clone(), to: new THREE.Vector3(...s.at), turn: [this.turn, near], tilt: [this.tilt, to.tilt], start: performance.now() }
    this.changed()
  }

  zoom(f: number) {
    this.closer = Math.max(0.3, Math.min(1.15, this.closer * f))
    this.lens()
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h
    this.wide = w < h ? 74 : w / h > 1.6 ? 56 : 64
    this.lens()
  }

  private lens() {
    this.camera.fov = this.wide * this.closer
    this.camera.updateProjectionMatrix()
    this.changed()
  }

  /** Turn the camera for this picture. True while it still moves to another place. */
  step(now: number) {
    const f = this.fly
    if (f) {
      const t = ease(Math.min(1, Math.max(0, now - f.start) / 1100))
      this.camera.position.lerpVectors(f.from, f.to, t)
      this.turn = f.turn[0] + (f.turn[1] - f.turn[0]) * t
      this.tilt = f.tilt[0] + (f.tilt[1] - f.tilt[0]) * t
      if (t >= 1) this.fly = null
    }
    this.camera.rotation.set(this.tilt, this.turn, 0, 'YXZ')
    return !!this.fly
  }

  dispose() {
    this.listeners.abort()
  }
}
