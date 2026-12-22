import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Style } from '../game/gov'
import { useVotes } from '../ui/hallVotes'
import { firstQuality, QUALITY } from './quality'
import { RoomKit } from './roomKit'
import { furnish, voteText, type RoomFacts, type RoomId, type RoomPlan, type Spot } from './rooms'

const ease = (t: number) => t * t * (3 - 2 * t)

/** One room in 3D. It only draws when something changes, so that a phone stays cool. */
class RoomScene {
  private renderer: THREE.WebGLRenderer
  private camera = new THREE.PerspectiveCamera(60, 1, 0.08, 90)
  private kit: RoomKit
  private plan: RoomPlan
  private turn = 0
  private tilt = 0
  private fly: { from: THREE.Vector3; to: THREE.Vector3; turn: [number, number]; tilt: [number, number]; start: number } | null = null
  private frame = 0
  private stopped = false
  private watcher: ResizeObserver
  private lights: THREE.Points | null = null
  private env: THREE.Texture | null = null
  private listeners = new AbortController()

  constructor(private box: HTMLElement, canvas: HTMLCanvasElement, room: RoomId, style: Style, facts: RoomFacts) {
    const settings = QUALITY[firstQuality()]
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, settings.pixels))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.kit = new RoomKit(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()))
    this.plan = furnish(this.kit, room, style, facts)
    const { scene } = this.kit
    scene.background = new THREE.Color(this.plan.sky ?? '#2a221a')
    const maker = new THREE.PMREMGenerator(this.renderer)
    this.env = maker.fromScene(new RoomEnvironment(), 0.04).texture
    maker.dispose()
    scene.environment = this.env
    scene.environmentIntensity = 0.42 * this.plan.soft
    scene.add(new THREE.HemisphereLight('#fff6e6', '#8f7a62', 0.95 * this.plan.soft))
    for (const l of this.plan.lamps) {
      if (l.shadow) {
        const lamp = this.kit.keep(new THREE.SpotLight(l.color ?? '#fff6e8', l.power * 2.2, 0, 1.25, 0.7, 1.7))
        lamp.position.set(...l.at)
        lamp.target.position.set(l.at[0] + 0.6, 0, l.at[2] - 0.8)
        lamp.castShadow = true
        lamp.shadow.mapSize.setScalar(Math.min(2048, settings.shadow))
        lamp.shadow.bias = -0.0006
        lamp.shadow.normalBias = 0.03
        lamp.shadow.radius = 4
        scene.add(lamp, lamp.target)
      } else {
        const lamp = this.kit.keep(new THREE.PointLight(l.color ?? '#fff1da', l.power, 0, 1.8))
        lamp.position.set(...l.at)
        scene.add(lamp)
      }
    }
    if (this.plan.seats) this.makeLights(this.plan.seats)
    this.look(this.plan.spots[0])
    this.watcher = new ResizeObserver(() => this.resize())
    this.watcher.observe(box)
    this.resize()
    this.listen()
  }

  get spots() {
    return this.plan.spots
  }

  /** A small lamp above each seat: green for yes and red for no. */
  private makeLights(seats: RoomPlan['seats'] & object) {
    const g = this.kit.keep(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(seats.flatMap((s) => [s.x, s.y + 1.52, s.z]), 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(seats.length * 3), 3))
    const dot = document.createElement('canvas')
    dot.width = dot.height = 64
    const c = dot.getContext('2d')!
    const glow = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, '#ffffff')
    glow.addColorStop(0.3, '#ffffff')
    glow.addColorStop(0.42, '#ffffff66')
    glow.addColorStop(1, '#ffffff00')
    c.fillStyle = glow
    c.fillRect(0, 0, 64, 64)
    const map = this.kit.keep(new THREE.CanvasTexture(dot))
    this.lights = new THREE.Points(g, this.kit.keep(new THREE.PointsMaterial({ map, size: 0.42, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })))
    this.lights.visible = false
    this.lights.frustumCulled = false
    this.kit.scene.add(this.lights)
  }

  showVotes(votes: boolean[] | null, shown: number, title: string) {
    if (!this.lights) return
    const color = this.lights.geometry.attributes.color as THREE.BufferAttribute
    const seats = color.count
    for (let n = 0; n < seats; n++) {
      if (!votes || n >= shown) color.setXYZ(n, 0, 0, 0)
      else if (votes[n]) color.setXYZ(n, 0.12, 1, 0.4)
      else color.setXYZ(n, 1, 0.16, 0.08)
    }
    color.needsUpdate = true
    this.lights.visible = !!votes
    const yes = votes ? votes.slice(0, shown).filter(Boolean).length : 0
    this.plan.votes?.redraw(voteText(yes, votes ? shown - yes : 0, votes ? title : 'The house is sitting'))
    this.draw()
  }

  private aim(s: Spot) {
    const [dx, dy, dz] = [0, 1, 2].map((k) => s.look[k] - s.at[k])
    return { turn: Math.atan2(-dx, -dz), tilt: Math.atan2(dy, Math.hypot(dx, dz)) }
  }

  private look(s: Spot) {
    this.camera.position.set(...s.at)
    Object.assign(this, this.aim(s))
  }

  goTo(s: Spot) {
    const to = this.aim(s)
    const near = this.turn + Math.atan2(Math.sin(to.turn - this.turn), Math.cos(to.turn - this.turn))
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.look(s)
      return this.draw()
    }
    this.fly = { from: this.camera.position.clone(), to: new THREE.Vector3(...s.at), turn: [this.turn, near], tilt: [this.tilt, to.tilt], start: performance.now() }
    this.draw()
  }

  private listen() {
    const { signal } = this.listeners
    const canvas = this.renderer.domElement
    let last: { x: number; y: number; id: number } | null = null
    canvas.addEventListener('pointerdown', (e) => {
      last = { x: e.clientX, y: e.clientY, id: e.pointerId }
      this.fly = null
      canvas.setPointerCapture(e.pointerId)
    }, { signal })
    canvas.addEventListener('pointermove', (e) => {
      if (!last || last.id !== e.pointerId) return
      const k = (this.camera.fov / this.box.clientHeight) * 0.0175
      this.turn += (e.clientX - last.x) * k
      this.tilt = Math.max(-1, Math.min(1.1, this.tilt + (e.clientY - last.y) * k))
      last = { x: e.clientX, y: e.clientY, id: e.pointerId }
      this.draw()
    }, { signal })
    const end = () => (last = null)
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
      this.turn += step[0]
      this.tilt = Math.max(-1, Math.min(1.1, this.tilt + step[1]))
      this.draw()
    }, { signal })
  }

  private wide = 60
  private closer = 1
  zoom(f: number) {
    this.closer = Math.max(0.4, Math.min(1.15, this.closer * f))
    this.resize()
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.box
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.wide = w < h ? 74 : w / h > 1.6 ? 56 : 64
    this.camera.fov = this.wide * this.closer
    this.camera.updateProjectionMatrix()
    this.draw()
  }

  private ready = false
  async load(progress: (part: number) => void) {
    await this.kit.build(progress)
    if (this.stopped) return
    await this.renderer.compileAsync(this.kit.scene, this.camera)
    this.ready = true
    this.renderer.shadowMap.needsUpdate = true
    this.draw()
  }

  private draw() {
    if (this.frame || this.stopped || !this.ready) return
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0
      if (this.stopped) return
      const f = this.fly
      if (f) {
        const t = ease(Math.min(1, (now - f.start) / 1100))
        this.camera.position.lerpVectors(f.from, f.to, t)
        this.turn = f.turn[0] + (f.turn[1] - f.turn[0]) * t
        this.tilt = f.tilt[0] + (f.tilt[1] - f.tilt[0]) * t
        if (t >= 1) this.fly = null
        else setTimeout(() => this.draw())
      }
      this.camera.rotation.set(this.tilt, this.turn, 0, 'YXZ')
      this.renderer.render(this.kit.scene, this.camera)
    })
  }

  stats = () => ({ ...this.renderer.info.render, ...this.renderer.info.memory })

  dispose() {
    if (this.stopped) return
    this.stopped = true
    cancelAnimationFrame(this.frame)
    this.listeners.abort()
    this.watcher.disconnect()
    this.kit.dispose()
    this.env?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

export default function RoomView({ room, style, facts }: { room: RoomId; style: Style; facts: RoomFacts }) {
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<RoomScene | null>(null)
  const [part, setPart] = useState(0)
  const [phase, setPhase] = useState<'loading' | 'open' | 'failed'>('loading')
  const [spots, setSpots] = useState<Spot[]>([])
  const [spot, setSpot] = useState(0)
  const [first] = useState(facts)

  useEffect(() => {
    const el = box.current!
    const canvas = document.createElement('canvas')
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', 'The room in 3D. Drag or use the arrow keys to look around.')
    el.prepend(canvas)
    setPhase('loading')
    setPart(0)
    setSpot(0)
    let gone = false
    let s: RoomScene | null = null
    const timer = setTimeout(() => {
      try {
        s = scene.current = new RoomScene(el, canvas, room, style, first)
      } catch (e) {
        console.error(e)
        return setPhase('failed')
      }
      setSpots(s.spots)
      if (import.meta.env.MODE !== 'production') Object.assign(window, { roomScene: s })
      s.load((p) => !gone && setPart(p)).then(
        () => {
          if (gone) return
          const { votes, shown, title } = useVotes.getState()
          if (votes) s!.showVotes(votes, shown, title)
          setPhase('open')
        },
        (e) => {
          console.error(e)
          if (!gone) setPhase('failed')
        },
      )
    }, 30)
    const off = useVotes.subscribe((v) => s?.showVotes(v.votes, v.shown, v.title))
    return () => {
      gone = true
      clearTimeout(timer)
      off()
      s?.dispose()
      scene.current = null
      canvas.remove()
    }
  }, [room, style, first])

  return (
    <div className={`room3d ${phase}`} ref={box}>
      {phase === 'loading' && (
        <div className="building" role="status">
          <p>Opening the door</p>
          <div className="track">
            <i style={{ transform: `scaleX(${part})` }} />
          </div>
        </div>
      )}
      {phase === 'failed' && <p className="building">The 3D room could not open. Everything in the panel still works.</p>}
      {phase === 'open' && spots.length > 1 && (
        <div className="spots" role="group" aria-label="Where you stand">
          {spots.map((s, n) => (
            <button
              key={s.name}
              aria-pressed={n === spot}
              onClick={() => {
                setSpot(n)
                scene.current?.goTo(s)
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
