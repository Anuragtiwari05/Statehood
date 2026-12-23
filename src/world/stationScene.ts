import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TRAINS } from '../game/balance'
import { clamp, smoothstep } from '../game/noise'
import { clockText, type Departure } from '../game/timetable'
import { plain } from './library'
import { LookAround } from './lookAround'
import { trainMaterial } from './materials'
import type { Settings } from './quality'
import { RoomKit } from './roomKit'
import { RAIL, Station, TRACKS, type Stand, type StationLook } from './station'
import { secondsIn, travel } from './trains'

const PI = Math.PI
const ENGINE = 19.7
const COACH = 21.5
const DAY = 1440
/** Rows on the big timing board. */
const ROWS = 5

export interface StationFactsForScene extends StationLook {
  plan: Departure[]
  /** How the building stands in the city. */
  turn: number
}

interface Copies {
  meshes: THREE.InstancedMesh[]
  used: number
}

/** The inside of a station, with trains that run by its timetable. */
export class StationScene {
  readonly look: LookAround
  onClock?: (minute: number) => void
  /** Minutes of the day. */
  clock = 540
  private renderer: THREE.WebGLRenderer
  private camera = new THREE.PerspectiveCamera(60, 1, 0.12, 900)
  private kit: RoomKit
  private station: Station
  private plan: Departure[]
  private frame = 0
  private last = 0
  private stopped = false
  private watcher: ResizeObserver
  private env: THREE.Texture
  private sun = new THREE.DirectionalLight('#fff1d8', 3)
  private sky = new THREE.HemisphereLight('#e4f0f8', '#a18d74', 1.15)
  private lamps: { light: THREE.PointLight; power: number }[] = []
  private boards: { canvas: HTMLCanvasElement; map: THREE.CanvasTexture; words: string }[] = []
  /** Full detail, and a simple shape for those far away. */
  private engines: Copies[] = []
  private coaches: Copies[] = []
  private under: THREE.InstancedMesh | null = null
  private feet: THREE.InstancedMesh | null = null
  private walkers: { mesh: THREE.InstancedMesh; who: number[] }[] = []
  private steps = { value: 0 }
  private ways: { points: [number, number][]; along: number[] }[]

  /** How far away things are drawn, for each metre of their size. */
  private far: number

  constructor(private box: HTMLElement, canvas: HTMLCanvasElement, private facts: StationFactsForScene, settings: Settings) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, settings.pixels))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    const sharp = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    this.kit = new RoomKit(sharp)
    this.station = new Station(this.kit, facts, settings.pixels > 1.2)
    this.plan = facts.plan
    this.far = settings.pixels > 1.2 ? 70 : 34
    this.look = new LookAround(this.camera, canvas)
    this.look.stand(this.station.plan.spots[0])

    const { scene } = this.kit
    scene.background = this.kit.keep(paintSky())
    scene.fog = new THREE.Fog('#c9dbe2', 140, 640)
    const maker = new THREE.PMREMGenerator(this.renderer)
    this.env = maker.fromScene(new RoomEnvironment(), 0.04).texture
    maker.dispose()
    scene.environment = this.env
    // One sun, and one picture of its shadows that never changes.
    const long = this.station.plan.long
    this.sun.position.set(-70, 96, 88)
    this.sun.target.position.set(0, 0, 12)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(Math.min(4096, settings.shadow * 2))
    Object.assign(this.sun.shadow.camera, { left: -long / 2 - 12, right: long / 2 + 12, top: 48, bottom: -48, near: 10, far: 260 })
    this.sun.shadow.bias = -0.0008
    this.sun.shadow.normalBias = 0.05
    this.sun.shadow.radius = 2
    scene.add(this.sun, this.sun.target, this.sky)
    for (const l of this.station.plan.lamps) {
      const light = this.kit.keep(new THREE.PointLight('#ffe9c6', l.power, 0, 1.7))
      light.position.set(...l.at)
      this.lamps.push({ light, power: l.power })
      scene.add(light)
    }
    const { boards, next, walks } = this.station.plan
    this.board(1024, Math.round((1024 * 2.1) / 7), boards.map((plane) => ({ plane, row: null })))
    this.board(512, 6 * 128, next.map(({ plane, platform }) => ({ plane, row: platform - 1 })))
    for (const part of this.station.finish(sharp)) scene.add(this.flat(part))
    this.ways = walks.map(({ path }) => {
      const points = [...path, path[0]]
      const along = [0]
      for (let n = 1; n < points.length; n++) along.push(along[n - 1] + Math.hypot(points[n][0] - points[n - 1][0], points[n][1] - points[n - 1][1]))
      return { points, along }
    })
    this.startClock()
    this.watcher = new ResizeObserver(() => this.resize())
    this.watcher.observe(box)
    this.resize()
  }

  get spots() {
    return this.station.plan.spots
  }

  /** The first train of the morning comes a moment after the player. */
  private startClock() {
    const first = this.plan.find((d) => d.leave >= 480) ?? this.plan[0]
    if (first) this.clock = first.leave - (TRAINS.wait + TRAINS.firstStop) * TRAINS.clock
  }

  private ready = false
  /** Go to one of the places. Small things far away and things on other floors are not drawn. */
  stand(s: Stand) {
    this.look.stand(s)
    if (!this.ready) return
    const here = new THREE.Vector3(...s.at)
    const inside = (z: number) => z < -8.6
    const floor = (y: number) => (this.facts.level < 3 || y < 5.8 ? 0 : y < 11 || this.facts.level < 4 ? 1 : 2)
    this.kit.only((at, size, model) => {
      if (at.distanceTo(here) > 7 + size * this.far) return false
      if (model.startsWith('Chandelier') || !inside(at.z)) return true
      return floor(at.y) === floor(here.y - 1.2) || (inside(here.z) && Math.abs(at.x) < 12)
    })
  }

  setPlan(plan: Departure[]) {
    this.plan = plan
  }

  private flat({ planes, material }: { planes: THREE.BufferGeometry[]; material: THREE.Material }) {
    const mesh = new THREE.Mesh(this.kit.keep(mergeGeometries(planes)!), material)
    planes.forEach((p) => p.dispose())
    mesh.renderOrder = material.transparent ? 1 : 0
    return mesh
  }

  /** A board whose words change. With a row, each plane shows one part of the picture. */
  private board(w: number, h: number, planes: { plane: THREE.PlaneGeometry; row: number | null }[]) {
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
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 6)
    }
    this.kit.scene.add(this.flat({ planes: planes.map((p) => p.plane), material: this.kit.keep(new THREE.MeshBasicMaterial({ map, color: '#e6e6e6', fog: false })) }))
  }

  async load(progress: (part: number) => void) {
    const files = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const open = (name: string) => files.loadAsync(`${import.meta.env.BASE_URL}${name}.glb`)
    let done = 0
    const walks = this.station.plan.walks
    const people = [...new Set(walks.map((w) => w.who))]
    const [loco, coach, ...folk] = await Promise.all([
      open('models/loco'),
      open('models/coach'),
      ...people.map((who) => open(`rooms/traveller${who}`)),
      this.kit.build((p) => progress((done = Math.max(done, p * 0.95)))),
    ]).then((all) => all.slice(0, -1) as Awaited<ReturnType<typeof open>>[])
    if (this.stopped) return
    const kinds = ['_lod0', '_lod1']
    this.engines = kinds.map((lod) => this.copies(loco.scene, lod, 24))
    this.coaches = kinds.map((lod) => this.copies(coach.scene, lod, 64))
    const spot = softSpot()
    this.kit.keep(spot)
    const dark = this.kit.keep(new THREE.MeshBasicMaterial({ map: spot, color: '#000000', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }))
    const shade = (w: number, d: number, count: number) => {
      const m = new THREE.InstancedMesh(this.kit.keep(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2)), dark, count)
      m.frustumCulled = false
      m.renderOrder = 1
      m.count = 0
      this.kit.scene.add(m)
      return m
    }
    this.under = shade(5, 23, 64)
    this.feet = shade(0.9, 0.9, Math.max(1, walks.length))
    people.forEach((who, n) => this.makeWalkers(folk[n].scene, walks.flatMap((w, i) => (w.who === who ? [i] : []))))
    this.advance(0)
    await this.renderer.compileAsync(this.kit.scene, this.camera)
    // The shadows are drawn once, with everything in place.
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.kit.scene, this.camera)
    this.ready = true
    this.stand(this.spots[0])
    progress(1)
  }

  /** The parts of a model, ready to be drawn many times. */
  private parts(scene: THREE.Object3D, wanted: (name: string) => boolean = () => true) {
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

  private copies(scene: THREE.Object3D, lod: string, most: number): Copies {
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
      const pace = new THREE.InstancedBufferAttribute(new Float32Array(who.flatMap((i) => [this.station.plan.walks[i].speed, this.station.plan.walks[i].start * 40])), 2)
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
    this.moveTrains()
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

  private side(d: { x: number; z: number }) {
    const { turn } = this.facts
    return d.x * Math.cos(turn) - d.z * Math.sin(turn) >= 0 ? 1 : -1
  }

  /** How far a train is on its trip, in seconds since it came into sight. */
  private since(d: Departure, long: number) {
    const before = TRAINS.sight + long / 2
    let t = (this.clock - d.leave) / TRAINS.clock
    if (t < -DAY / 2) t += DAY
    if (t > DAY / 2) t -= DAY
    return { t: t + TRAINS.wait + secondsIn(before), before }
  }

  private length(back: boolean) {
    const engines = ENGINE * (back ? 2 : 1)
    const room = Math.floor((this.station.plan.long - 6 - engines) / COACH)
    const coaches = clamp(Math.round(TRAINS.coaches[0] + Math.log2(1 + this.facts.passengers / 2500)), 2, Math.min(room, TRAINS.coaches[1]))
    return { coaches, long: engines + coaches * COACH }
  }

  private moveTrains() {
    const { engines, coaches, under } = this
    for (const c of [...engines, ...coaches]) c.used = 0
    const here = this.camera.position
    let shades = 0
    const m = new THREE.Matrix4()
    for (const d of this.plan) {
      const [from, to] = [this.side(d.come), this.side(d.go)]
      const back = from === to
      const { coaches: n, long } = this.length(back)
      const { t, before } = this.since(d, long)
      const way = travel(t, before, before)
      if (!way) continue
      // The train drives in from its side, with an engine in front.
      const face = -from
      const mid = face * (way.come - before) + to * way.gone
      const z = TRACKS[d.platform - 1]
      const put = (kinds: Copies[], off: number, turned: number) => {
        const x = mid + face * off
        const c = kinds[Math.hypot(Math.max(0, Math.abs(x - here.x) - 10), z - here.z) < this.far * 0.75 ? 0 : 1]
        if (!c || c.used >= (c.meshes[0]?.instanceMatrix.count ?? 0)) return
        m.makeRotationY((turned * PI) / 2).setPosition(x, RAIL, z)
        for (const mesh of c.meshes) mesh.setMatrixAt(c.used, m)
        c.used++
        if (under && shades < 64) under.setMatrixAt(shades++, m.makeRotationY(PI / 2).setPosition(x, RAIL - 0.03, z))
      }
      put(engines, long / 2 - ENGINE / 2, face)
      for (let i = 0; i < n; i++) put(coaches, long / 2 - ENGINE - COACH * (i + 0.5), i % 2 ? face : -face)
      if (back) put(engines, -long / 2 + ENGINE / 2, -face)
    }
    for (const c of [...engines, ...coaches]) {
      for (const mesh of c.meshes) {
        mesh.count = c.used
        mesh.visible = c.used > 0
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    if (under) {
      under.count = shades
      under.instanceMatrix.needsUpdate = true
    }
  }

  private movePeople() {
    if (!this.feet) return
    const { walks } = this.station.plan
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

  // Timing boards

  private state(d: Departure) {
    const { long } = this.length(this.side(d.come) === this.side(d.go))
    const { t, before } = this.since(d, long)
    if (t < 0) return 'On time'
    if (t < secondsIn(before)) return 'Arriving'
    return t < secondsIn(before) + TRAINS.wait ? 'Boarding' : 'Leaving'
  }

  private write() {
    const now = this.clock
    const coming = [...this.plan.filter((d) => d.leave > now - 4), ...this.plan]
    const rows = coming.slice(0, ROWS).map((d) => ({ ...d, state: coming.indexOf(d) < this.plan.length ? this.state(d) : 'On time' }))
    const [big, small] = this.boards
    const words = JSON.stringify([Math.floor(now), rows.map((r) => [r.leave, r.train, r.state])])
    if (words === big.words) return
    big.words = words
    {
      const { canvas, map } = big
      const g = canvas.getContext('2d')!
      const [w, h] = [canvas.width, canvas.height]
      g.fillStyle = '#0b1114'
      g.fillRect(0, 0, w, h)
      const row = h / (ROWS + 1.45)
      g.fillStyle = '#12384a'
      g.fillRect(0, 0, w, row * 1.3)
      g.textBaseline = 'middle'
      g.fillStyle = '#ffffff'
      g.font = `700 ${row * 0.86}px 'Alegreya Sans', sans-serif`
      g.fillText('Departures', w * 0.02, row * 0.7)
      g.textAlign = 'right'
      g.fillStyle = '#ffd257'
      g.fillText(clockText(now), w * 0.98, row * 0.7)
      g.textAlign = 'left'
      if (!rows.length) {
        g.fillStyle = '#ffd257'
        g.fillText('No trains yet', w * 0.02, row * 2.2)
      }
      rows.forEach((d, i) => {
        const y = row * (1.95 + i)
        if (i % 2) {
          g.fillStyle = '#131d22'
          g.fillRect(0, y - row / 2, w, row)
        }
        g.font = `600 ${row * 0.74}px 'Alegreya Sans', sans-serif`
        g.fillStyle = '#ffd257'
        g.fillText(clockText(d.leave), w * 0.02, y)
        g.fillStyle = '#fff6df'
        g.fillText(d.to, w * 0.13, y, w * 0.4)
        const after = w * 0.13 + Math.min(w * 0.4, g.measureText(d.to).width) + w * 0.012
        g.font = `500 ${row * 0.56}px 'Alegreya Sans', sans-serif`
        g.fillStyle = '#a9bcc4'
        if (d.via) g.fillText(`via ${d.via}`, after, y + row * 0.05, w * 0.71 - after)
        g.fillText('Platform', w * 0.725, y + row * 0.05)
        g.font = `700 ${row * 0.78}px 'Alegreya Sans', sans-serif`
        g.fillStyle = '#ffffff'
        g.fillText(String(d.platform), w * 0.808, y)
        g.font = `600 ${row * 0.66}px 'Alegreya Sans', sans-serif`
        g.fillStyle = d.state === 'On time' ? '#79dc93' : '#ffb054'
        g.textAlign = 'right'
        g.fillText(d.state, w * 0.98, y)
        g.textAlign = 'left'
      })
      map.needsUpdate = true
    }
    const lines = this.facts.platforms.map((city, n) => ({ city, d: coming.find((d) => d.platform === n + 1) }))
    const told = JSON.stringify(lines.map((l) => [l.d?.leave, l.d?.train, l.d && this.state(l.d)]))
    if (told === small.words) return
    small.words = told
    const { canvas, map } = small
    const g = canvas.getContext('2d')!
    g.textBaseline = 'middle'
    for (let n = 0; n < 6; n++) {
      const line = lines[n]
      const y = n * 128
      g.fillStyle = '#0b1114'
      g.fillRect(0, y, 512, 128)
      if (!line?.d) {
        g.fillStyle = '#8fa1a8'
        g.font = "600 44px 'Alegreya Sans', sans-serif"
        g.fillText(line ? 'No trains today' : 'Ready for a new line', 18, y + 64, 476)
        continue
      }
      const { d } = line
      g.fillStyle = '#ffd257'
      g.font = "700 60px 'Alegreya Sans', sans-serif"
      g.fillText(clockText(d.leave), 18, y + 42)
      g.fillStyle = '#fff6df'
      g.fillText(d.to, 178, y + 42, 316)
      g.font = "500 38px 'Alegreya Sans', sans-serif"
      g.fillStyle = '#a9bcc4'
      g.fillText(d.via ? `via ${d.via}` : 'direct', 18, y + 98, 316)
      const state = this.state(d)
      g.textAlign = 'right'
      g.fillStyle = state === 'On time' ? '#79dc93' : '#ffb054'
      g.fillText(state, 494, y + 98)
      g.textAlign = 'left'
    }
    map.needsUpdate = true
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
