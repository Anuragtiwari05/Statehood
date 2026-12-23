import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TRAINS } from '../game/balance'
import { clamp, smoothstep } from '../game/noise'
import { plain } from './library'
import { LookAround } from './lookAround'
import { trainMaterial } from './materials'
import type { Settings } from './quality'
import { RoomKit, type Spot3 } from './roomKit'
import type { Stand, StationPlan } from './station'

const PI = Math.PI
export const DAY = 1440

export interface Copies {
  meshes: THREE.InstancedMesh[]
  used: number
}

/** A building that is ready to be shown. */
export interface Building {
  readonly plan: StationPlan
  finish: (sharp: number) => { planes: THREE.BufferGeometry[]; material: THREE.Material }[]
}

/** Where the sun stands, and the piece of ground that gets its shadows. */
export interface Sunlight {
  from: Spot3
  to: Spot3
  wide: number
  tall: number
}

/** The inside of a large building, with a clock, daylight, boards and people who walk. */
export abstract class InsideScene {
  readonly look: LookAround
  onClock?: (minute: number) => void
  /** Minutes of the day. */
  clock = 540
  protected renderer: THREE.WebGLRenderer
  protected camera = new THREE.PerspectiveCamera(60, 1, 0.12, 1400)
  protected kit: RoomKit
  protected building!: Building
  protected stopped = false
  /** How far away things are drawn, for each metre of their size. */
  protected far: number
  protected rich: boolean
  protected boards: { canvas: HTMLCanvasElement; map: THREE.CanvasTexture; words: string }[] = []
  protected ready = false
  protected sharp: number
  protected steps = { value: 0 }
  private frame = 0
  private last = 0
  private watcher: ResizeObserver
  private env: THREE.Texture
  private sun = new THREE.DirectionalLight('#fff1d8', 3)
  private sky = new THREE.HemisphereLight('#e4f0f8', '#a18d74', 1.15)
  private lamps: { light: THREE.PointLight; power: number }[] = []
  private feet: THREE.InstancedMesh | null = null
  private walkers: { mesh: THREE.InstancedMesh; who: number[] }[] = []
  private ways: { points: [number, number][]; along: number[] }[] = []

  constructor(private box: HTMLElement, canvas: HTMLCanvasElement, private settings: Settings) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, settings.pixels))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.sharp = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    this.rich = settings.pixels > 1.2
    this.far = this.rich ? 70 : 34
    this.kit = new RoomKit(this.sharp)
    this.look = new LookAround(this.camera, canvas)
    const { scene } = this.kit
    scene.background = this.kit.keep(paintSky())
    scene.fog = new THREE.Fog('#c9dbe2', 140, 640)
    const maker = new THREE.PMREMGenerator(this.renderer)
    this.env = maker.fromScene(new RoomEnvironment(), 0.04).texture
    maker.dispose()
    scene.environment = this.env
    this.watcher = new ResizeObserver(() => this.resize())
  }

  /** Put the building into the scene. Its furniture comes later. */
  protected open(building: Building, sun: Sunlight) {
    this.building = building
    const { scene } = this.kit
    this.look.stand(building.plan.spots[0])
    // One sun, and one picture of its shadows that never changes.
    this.sun.position.set(...sun.from)
    this.sun.target.position.set(...sun.to)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(Math.min(4096, this.settings.shadow * 2))
    Object.assign(this.sun.shadow.camera, { left: -sun.wide / 2, right: sun.wide / 2, top: sun.tall / 2, bottom: -sun.tall / 2, near: 10, far: 300 })
    this.sun.shadow.bias = -0.0008
    this.sun.shadow.normalBias = 0.05
    this.sun.shadow.radius = 2
    scene.add(this.sun, this.sun.target, this.sky)
    for (const l of building.plan.lamps) {
      const light = this.kit.keep(new THREE.PointLight('#ffe9c6', l.power, 0, 1.7))
      light.position.set(...l.at)
      this.lamps.push({ light, power: l.power })
      scene.add(light)
    }
    this.ways = building.plan.walks.map(({ path }) => {
      const points = [...path, path[0]]
      const along = [0]
      for (let n = 1; n < points.length; n++) along.push(along[n - 1] + Math.hypot(points[n][0] - points[n - 1][0], points[n][1] - points[n - 1][1]))
      return { points, along }
    })
  }

  /** The last step before loading: signs and soft shadows, when all of them are known. */
  protected close() {
    for (const part of this.building.finish(this.sharp)) this.kit.scene.add(this.flat(part))
    this.watcher.observe(this.box)
    this.resize()
  }

  get spots() {
    return this.building.plan.spots
  }

  /** Trains, planes and everything else that moves by the clock. */
  protected abstract move(dt: number): void
  /** New words on the boards, once a minute. */
  protected abstract write(): void
  /** What can be seen from a place, besides the distance. */
  protected abstract seen(here: THREE.Vector3): (at: THREE.Vector3, model: string) => boolean

  /** Go to one of the places. Small things far away and things on other floors are not drawn. */
  stand(s: Stand) {
    this.look.stand(s)
    if (!this.ready) return
    const here = new THREE.Vector3(...s.at)
    const seen = this.seen(here)
    this.kit.only((at, size, model) => at.distanceTo(here) <= 7 + size * this.far && seen(at, model))
  }

  protected flat({ planes, material }: { planes: THREE.BufferGeometry[]; material: THREE.Material }) {
    const mesh = new THREE.Mesh(this.kit.keep(mergeGeometries(planes)!), material)
    planes.forEach((p) => p.dispose())
    mesh.renderOrder = material.transparent ? 1 : 0
    return mesh
  }

  /** A board whose words change. With a row, each plane shows one part of the picture. */
  protected board(w: number, h: number, planes: { plane: THREE.PlaneGeometry; row: number | null }[], rows = 6) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const map = this.kit.keep(new THREE.CanvasTexture(canvas))
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    this.boards.push({ canvas, map, words: '' })
    if (!planes.length) return
    for (const { plane, row } of planes) {
      if (row === null) continue
      const uv = plane.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / rows)
    }
    this.kit.scene.add(this.flat({ planes: planes.map((p) => p.plane), material: this.kit.keep(new THREE.MeshBasicMaterial({ map, color: '#e6e6e6', fog: false })) }))
  }

  /** Load the furniture, the people, and the models that move. */
  protected async fetch(progress: (part: number) => void, models: string[]) {
    const files = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const open = (name: string) => files.loadAsync(`${import.meta.env.BASE_URL}${name}.glb`)
    let done = 0
    const walks = this.building.plan.walks
    const people = [...new Set(walks.map((w) => w.who))]
    const [folk, more] = await Promise.all([
      Promise.all(people.map((who) => open(`rooms/traveller${who}`))),
      Promise.all(models.map(open)),
      this.kit.build((p) => progress((done = Math.max(done, p * 0.95)))),
    ])
    if (this.stopped) return null
    this.feet = this.shade(0.9, 0.9, Math.max(1, walks.length))
    people.forEach((who, n) => this.makeWalkers(folk[n].scene, walks.flatMap((w, i) => (w.who === who ? [i] : []))))
    return more.map((m) => m.scene as THREE.Object3D)
  }

  protected async begin(progress: (part: number) => void) {
    this.advance(0)
    await this.renderer.compileAsync(this.kit.scene, this.camera)
    // The shadows are drawn once, with everything in place.
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.kit.scene, this.camera)
    this.ready = true
    this.stand(this.spots[0])
    progress(1)
  }

  private dark: THREE.MeshBasicMaterial | null = null
  /** Soft dark spots that move with something. */
  protected shade(w: number, d: number, count: number) {
    this.dark ??= this.kit.keep(new THREE.MeshBasicMaterial({ map: this.kit.keep(softSpot()), color: '#000000', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }))
    const m = new THREE.InstancedMesh(this.kit.keep(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2)), this.dark, count)
    m.frustumCulled = false
    m.renderOrder = 1
    m.count = 0
    this.kit.scene.add(m)
    return m
  }

  /** The parts of a model, ready to be drawn many times. */
  protected parts(scene: THREE.Object3D, wanted: (name: string) => boolean = () => true) {
    scene.updateMatrixWorld(true)
    const parts: { geometry: THREE.BufferGeometry; from: THREE.MeshStandardMaterial }[] = []
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !wanted(`${o.name}${o.parent?.name}`)) return
      const from = this.kit.keep(o.material as THREE.MeshStandardMaterial)
      if (from.map) {
        from.map.anisotropy = 4
        this.kit.keep(from.map)
      }
      parts.push({ geometry: this.kit.keep(plain(o.geometry, o.matrixWorld)), from })
    })
    return parts
  }

  protected copies(scene: THREE.Object3D, lod: string, most: number): Copies {
    const meshes = this.parts(scene, (name) => name.includes(lod)).map(({ geometry, from }) => {
      const material = this.kit.keep(trainMaterial(from.map, false))
      const m = new THREE.InstancedMesh(geometry, material, most)
      m.frustumCulled = false
      m.receiveShadow = true
      m.count = 0
      this.kit.scene.add(m)
      return m
    })
    return { meshes, used: 0 }
  }

  /** People whose legs and arms swing while they walk. */
  private makeWalkers(scene: THREE.Object3D, who: number[]) {
    for (const { geometry, from } of this.parts(scene)) {
      const material = this.kit.keep(from.clone())
      const pace = new THREE.InstancedBufferAttribute(new Float32Array(who.flatMap((i) => [this.building.plan.walks[i].speed, this.building.plan.walks[i].start * 40])), 2)
      geometry.setAttribute('pace', pace)
      material.onBeforeCompile = (s) => {
        s.uniforms.steps = this.steps
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 pace;\nuniform float steps;').replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          { float swing = sin((steps + pace.y) * pace.x * 4.6);
            float side = transformed.x > 0.0 ? 1.0 : -1.0;
            float leg = 1.0 - smoothstep(0.7, 0.95, transformed.y);
            float arm = smoothstep(0.165, 0.2, abs(transformed.x)) * smoothstep(0.62, 0.75, transformed.y) * (1.0 - smoothstep(1.3, 1.42, transformed.y));
            float hip = leg > 0.0 ? 0.92 : 1.4;
            float a = swing * side * (leg * 0.48 - arm * 0.4);
            // The knee bends while the leg comes forward.
            float down = transformed.y - hip;
            transformed.z -= down * sin(a) ;
            transformed.y = hip + down * cos(a);
            float knee = 1.0 - smoothstep(0.3, 0.55, transformed.y);
            transformed.z -= knee * leg * 0.12 * max(0.0, cos((steps + pace.y) * pace.x * 4.6) * side);
            transformed.y += abs(cos((steps + pace.y) * pace.x * 4.6)) * 0.025; }`,
        )
      }
      material.customProgramCacheKey = () => 'walker'
      const mesh = new THREE.InstancedMesh(geometry, material, who.length)
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      this.kit.scene.add(mesh)
      this.walkers.push({ mesh, who })
    }
  }

  start() {
    this.last = performance.now()
    const next = (now: number) => {
      if (this.stopped) return
      this.frame = requestAnimationFrame(next)
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000))
      this.last = now
      this.look.step(now)
      this.advance(dt)
      this.renderer.render(this.kit.scene, this.camera)
    }
    this.frame = requestAnimationFrame(next)
  }

  private minute = -1
  private advance(dt: number) {
    this.clock = (this.clock + dt * TRAINS.clock) % DAY
    this.steps.value += dt
    this.move(dt)
    this.movePeople()
    const minute = Math.floor(this.clock)
    if (minute === this.minute) return
    this.minute = minute
    this.light()
    this.write()
    this.onClock?.(minute)
  }

  /** The sun follows the clock of the station. */
  private light() {
    const h = this.clock / 60
    const day = smoothstep(5, 7.2, h) * (1 - smoothstep(17.8, 20, h))
    const low = day * (1 - smoothstep(6.2, 7.8, h) + smoothstep(16.4, 18.4, h))
    const { scene } = this.kit
    this.sun.intensity = 3.3 * day
    this.sun.color.set('#fff1d8').lerp(new THREE.Color('#ffae69'), clamp(low))
    this.sky.intensity = 0.34 + 0.86 * day
    this.sky.color.set('#8fa4c4').lerp(new THREE.Color('#e8f1f6'), day)
    scene.environmentIntensity = 0.26 + 0.16 * day
    scene.backgroundIntensity = 0.03 + 0.97 * day
    scene.fog!.color.set('#0c141c').lerp(new THREE.Color(low > 0.3 ? '#dcc7b4' : '#cddde2'), day)
    for (const l of this.lamps) l.light.intensity = l.power * (1.25 - 0.45 * day)
    this.renderer.toneMappingExposure = 1.02 + 0.2 * (1 - day)
  }

  private movePeople() {
    if (!this.feet) return
    const { walks } = this.building.plan
    const m = new THREE.Matrix4()
    const at = (i: number) => {
      const w = walks[i]
      const { points, along } = this.ways[i]
      const s = (w.start * along.at(-1)! + this.steps.value * w.speed) % along.at(-1)!
      let n = 1
      while (along[n] < s) n++
      const f = (s - along[n - 1]) / Math.max(1e-6, along[n] - along[n - 1])
      const [[ax, az], [bx, bz]] = [points[n - 1], points[n]]
      // They turn a little before the corner.
      const [cx, cz] = points[n + 1 < points.length ? n + 1 : 1]
      const [one, two] = [Math.atan2(bx - ax, bz - az), Math.atan2(cx - bx, cz - bz)]
      const bend = clamp((s - along[n] + 0.8) / 0.8, 0, 1)
      const turn = one + Math.atan2(Math.sin(two - one), Math.cos(two - one)) * bend
      return m.makeRotationY(turn).setPosition(ax + (bx - ax) * f, w.y, az + (bz - az) * f)
    }
    for (const { mesh, who } of this.walkers) {
      who.forEach((i, n) => mesh.setMatrixAt(n, at(i)))
      mesh.instanceMatrix.needsUpdate = true
    }
    walks.forEach((w, i) => {
      const p = at(i)
      p.setPosition(p.elements[12], w.y + 0.015, p.elements[14])
      this.feet!.setMatrixAt(i, p)
    })
    this.feet.count = walks.length
    this.feet.instanceMatrix.needsUpdate = true
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.box
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.look.resize(w, h)
  }

  stats = () => ({ ...this.renderer.info.render, ...this.renderer.info.memory })

  dispose() {
    if (this.stopped) return
    this.stopped = true
    cancelAnimationFrame(this.frame)
    this.look.dispose()
    this.watcher.disconnect()
    this.kit.scene.traverse((o) => o instanceof THREE.InstancedMesh && o.dispose())
    this.sun.dispose()
    this.kit.dispose()
    this.env.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

/** Blue above and pale near the ground, wrapped around everything. */
function paintSky() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')!
  const blue = g.createLinearGradient(0, 0, 0, 512)
  blue.addColorStop(0, '#4d8fc4')
  blue.addColorStop(0.3, '#8bbbd9')
  blue.addColorStop(0.47, '#cfe2e8')
  blue.addColorStop(0.52, '#d5e0dc')
  blue.addColorStop(1, '#b6b9a4')
  g.fillStyle = blue
  g.fillRect(0, 0, 1024, 512)
  // Thin clouds
  for (let i = 0; i < 70; i++) {
    const [a, b] = [Math.sin(i * 12.9) * 43758.5, Math.sin(i * 78.2) * 12543.3].map((v) => v - Math.floor(v))
    const [x, y, r] = [a * 1024, 60 + b * 160, 26 + a * b * 90]
    const puff = g.createRadialGradient(0, 0, 0, 0, 0, r)
    puff.addColorStop(0, 'rgba(255,255,255,0.4)')
    puff.addColorStop(1, 'rgba(255,255,255,0)')
    // Also over the edge, where both ends of the picture meet.
    for (const side of [-1024, 0, 1024]) {
      g.save()
      g.translate(x + side, y)
      g.scale(2.4, 0.42)
      g.fillStyle = puff
      g.fillRect(-r, -r, r * 2, r * 2)
      g.restore()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.mapping = THREE.EquirectangularReflectionMapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function softSpot() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const soft = g.createRadialGradient(32, 32, 6, 32, 32, 32)
  soft.addColorStop(0, 'rgba(0,0,0,0.62)')
  soft.addColorStop(0.65, 'rgba(0,0,0,0.34)')
  soft.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = soft
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}
