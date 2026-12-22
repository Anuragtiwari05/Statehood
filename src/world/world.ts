import * as THREE from 'three'
import { CITY_VIEW } from '../game/balance'
import { cityRelief, wideRelief, type Relief } from '../game/cityLand'
import { carCount, growCity, planCity, TREE_MODELS, type Building, type Growth, type Plan, type Quarter, type Tree } from '../game/cityPlan'
import type { City } from '../game/game'
import { clamp, hash } from '../game/noise'
import { CameraMan, type Look } from './camera'
import { farBuilding, farTrees } from './far'
import { bridgeGeometry, landMeshes, markGeometry, padGeometry, roadGeometry, roadHeights, roadSides, waterMesh } from './ground'
import { Copies } from './instances'
import { Library, type Model } from './library'
import { buildingMaterial, farBuildingMaterial, farTreeMaterial, groundMaterial, leafMaterial, markMaterial, padMaterial, roadMaterial, shared, waterMaterial } from './materials'
import { QUALITY, type Quality, type Settings } from './quality'
import { freeTest, wildTrees, woods } from './scatter'
import { clockTimes, shortestWay, Sky } from './sky'
import { Traffic } from './traffic'

export type DayTime = 'auto' | 'morning' | 'dusk' | 'night'
export interface Label {
  text: string
  x: number
  y: number
  shown: boolean
}

const CARS = 9
const ORDER = ['port', 'airport', 'station', 'rail']
const LABELS = { rail: 'Railway line', station: 'Station', airport: 'Airport', port: 'Port' }
/** The same model looks a little different from house to house. */
const TINTS = [[1, 1, 1], [1.1, 1, 0.86], [0.94, 0.99, 1.06], [1.08, 0.94, 0.84], [1.04, 1.04, 0.98]]
const HOUSE_TINTS = [[1, 1, 1], [1.12, 1, 0.8], [1.1, 0.86, 0.74], [0.86, 1, 0.84], [1.15, 1.12, 1.02], [0.8, 0.92, 1.08]]
const pause = () => new Promise((r) => setTimeout(r))

/** One thing that stands somewhere: a building, tree, lamp or car. */
interface Standing {
  matrix: Float32Array
  x: number
  y: number
  z: number
  radius: number
  /** Milliseconds when it was built, or 0 if it was there before. */
  born: number
}

interface BuildingKit {
  lods: Copies[][]
  far: Copies
  radius: number
  height: number
}

/** The 3D city. Everything it makes is thrown away by dispose(). */
export class CityWorld {
  readonly renderer: THREE.WebGLRenderer
  readonly man: CameraMan
  private scene = new THREE.Scene()
  private library: Library
  private settings: Settings
  private land: Relief
  private plan: Plan
  private sky!: Sky
  private traffic: Traffic
  private trash: { dispose: () => void }[] = []
  private kits = new Map<string, BuildingKit>()
  private buildings = new Map<string, Building & Standing>()
  private trees: (Tree & Standing)[] = []
  private wild: Tree[] = []
  private treeKit: { near: Copies[][][]; far: Copies; sizes: THREE.Vector3[] } | null = null
  private lamps: Standing[] = []
  private lampKit: Copies[] = []
  private glow!: Copies
  private lampDots!: THREE.Points
  private carKit: Copies[][][] = []
  private carShade!: Copies
  private materials!: { painted: THREE.Material; leaves: Map<THREE.Texture | null, THREE.Material>; textured: Map<THREE.Texture | null, THREE.Material> }
  private roads!: THREE.Mesh
  private pads!: THREE.Mesh
  private padMemory = new Map<Quarter, { position: Float32Array; pad: Float32Array }>()
  private growth: Growth | null = null
  private grown = { population: 0, busy: false, waiting: 0 }
  private composer: { render: (s: number) => void; setSize: (w: number, h: number) => void; dispose: () => void } | null = null
  private frame = 0
  private last = 0
  private sorted = 0
  private shadowAt = { x: 1e9, z: 0, half: 0, sun: new THREE.Vector3() }
  private stopped = false
  private rising = 0
  time = clockTimes.morning
  dayTime: DayTime = 'auto'
  /** Called after each picture, for the labels on the screen. */
  onFrame: (labels: Label[]) => void = () => {}
  /** Pictures per second, and what the graphics card had to do. */
  stats = { fps: 0, calls: 0, triangles: 0 }
  private watcher: ResizeObserver

  constructor(
    private box: HTMLElement,
    canvas: HTMLCanvasElement,
    private city: City,
    quality: Quality,
    start: Look,
  ) {
    this.settings = QUALITY[quality]
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.settings.effects, powerPreference: 'high-performance', stencil: false })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.95
    this.renderer.info.autoReset = false
    this.library = new Library(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), this.settings.texture)
    this.land = cityRelief(city.x, city.z)
    this.plan = planCity(city, this.land)
    this.traffic = new Traffic(this.land, this.plan, CARS)
    this.man = new CameraMan(box, this.land, 3 * CITY_VIEW.metresPerUnit + 300, start)
    this.watcher = new ResizeObserver(() => this.resize())
    this.watcher.observe(box)
    this.resize()
  }

  private keep<T extends { dispose: () => void }>(thing: T) {
    this.trash.push(thing)
    return thing
  }

  private resize() {
    const { width, height } = this.box.getBoundingClientRect()
    if (!width || !height) return
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.settings.pixels))
    this.renderer.setSize(width, height, false)
    this.composer?.setSize(width, height)
    this.man.camera.aspect = width / height
    // Tall phone screens see a little more to the top and bottom.
    this.man.camera.fov = width < height ? 50 : 40
    this.man.camera.updateProjectionMatrix()
    this.sorted = 0
  }

  /** Load everything the city needs at this size. */
  async load(progress: (part: number) => void) {
    const { library, land, plan, settings, scene } = this
    let [done, all] = [0, 1]
    const step = <T,>(p: Promise<T>) => {
      all++
      return p.then((v) => {
        progress(++done / all)
        return v
      })
    }
    const first = growCity(plan, this.city.population, this.city.seed)
    await pause()
    const [grass, soil, rock, sand, asphalt, pavers, concrete, grassN, rockN, sky, trees, lamp, cars] = await Promise.all([
      ...['grass', 'soil', 'rock', 'sand', 'asphalt', 'pavers', 'concrete'].map((n) => step(library.picture(n))),
      step(library.picture('grass_normal', false)),
      step(library.picture('rock_normal', false)),
      step(Sky.load(library)),
      step(Promise.all(TREE_MODELS.map((n) => library.model(n)))),
      step(library.model('street_light')),
      step(Promise.all(Array.from({ length: CARS }, (_, n) => library.model(`cars:${n}`)))),
      ...[...new Set(first.buildings.map((b) => b.model))].map((n) => step(library.model(n))),
    ] as [Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<Awaited<ReturnType<typeof Sky.load>>>, Promise<Model[]>, Promise<Model>, Promise<Model[]>])
    if (this.stopped) return

    // Sky and light
    this.sky = this.keep(new Sky(this.renderer, scene, sky))
    this.sky.lamp.castShadow = true
    this.sky.lamp.shadow.mapSize.set(settings.shadow, settings.shadow)
    this.sky.set(this.time, 9000)

    // Land and water
    const ground = this.keep(groundMaterial({ grass, soil, rock, sand, grass_normal: grassN, rock_normal: rockN }))
    const water = this.keep(waterMaterial())
    const wide = wideRelief(this.city.x, this.city.z)
    await pause()
    const hole = land.half
    const lands = [...landMeshes(land, woods(land, plan), ground, 8), ...landMeshes(wide, woods(wide, null), ground, 5, hole, 5)]
    const waters = [waterMesh(land, water), waterMesh(wide, water, hole)].filter((m) => m !== null)
    for (const m of [...lands, ...waters]) {
      this.keep(m.geometry)
      scene.add(m)
    }

    // Roads and built ground
    const stone = this.keep(new THREE.MeshStandardMaterial({ color: '#a9a59b', roughness: 0.9, flatShading: true }))
    const bridge = bridgeGeometry(land, plan)
    if (bridge) {
      const m = new THREE.Mesh(this.keep(bridge), stone)
      m.castShadow = m.receiveShadow = true
      scene.add(m)
    }
    this.roads = new THREE.Mesh(new THREE.BufferGeometry(), this.keep(roadMaterial(asphalt)))
    this.pads = new THREE.Mesh(new THREE.BufferGeometry(), this.keep(padMaterial({ grass, pavers, concrete })))
    this.roads.renderOrder = -1
    for (const m of [this.roads, this.pads]) {
      m.receiveShadow = true
      m.frustumCulled = false
      scene.add(m)
    }
    const marks = new THREE.Mesh(this.keep(markGeometry(land, plan.zones)), this.keep(markMaterial()))
    marks.renderOrder = 3
    scene.add(marks)
    await pause()

    // Things that stand on it
    this.materials = { painted: this.keep(buildingMaterial(null)), leaves: new Map(), textured: new Map() }
    this.makeTrees(trees)
    this.makeCars(cars)
    this.makeLamps(lamp)
    this.wild = wildTrees(land, plan, settings.trees)
    this.apply(first, false)
    this.grown.population = this.city.population

    if (settings.effects) await this.makeEffects()
    if (this.stopped) return
    this.man.update(0, performance.now())
    this.light(0)
    this.sort()
    await this.renderer.compileAsync(scene, this.man.camera)
    this.renderer.setRenderTarget(null)
    if (this.stopped) return
    this.last = performance.now()
    this.draw(this.last)
    progress(1)
  }

  private async makeEffects() {
    const [{ EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect }, { N8AOPostPass }] = await Promise.all([import('postprocessing'), import('n8ao')])
    if (this.stopped) return
    const { width, height } = this.box.getBoundingClientRect()
    const composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType })
    composer.addPass(new RenderPass(this.scene, this.man.camera))
    const ao = new N8AOPostPass(this.scene, this.man.camera, width, height)
    ao.configuration.aoRadius = 9
    ao.configuration.distanceFalloff = 1
    ao.configuration.intensity = 1.5
    ao.configuration.halfRes = true
    ao.setQualityMode('Medium')
    composer.addPass(ao)
    composer.addPass(new EffectPass(this.man.camera, new BloomEffect({ intensity: 0.7, luminanceThreshold: 1, luminanceSmoothing: 0.25, mipmapBlur: true }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new SMAAEffect()))
    this.renderer.toneMapping = THREE.NoToneMapping
    // The same brightness as on Low and Medium.
    this.renderer.toneMappingExposure = 1.2
    this.renderer.setRenderTarget(composer.inputBuffer)
    composer.setSize(width, height)
    this.composer = composer
  }

  private leafCover(map: THREE.Texture | null) {
    let m = this.materials.leaves.get(map)
    if (!m) this.materials.leaves.set(map, (m = this.keep(leafMaterial(map))))
    return m
  }

  private wallCover(map: THREE.Texture | null, gain: number) {
    if (!map) return this.materials.painted
    let m = this.materials.textured.get(map)
    if (!m) this.materials.textured.set(map, (m = this.keep(buildingMaterial(map, gain))))
    return m
  }

  private makeTrees(models: Model[]) {
    const far = farTrees(this.renderer, models)
    this.keep(far.target)
    this.keep(far.geometry)
    const bark = new Map<THREE.Texture | null, THREE.Material>()
    this.treeKit = {
      sizes: models.map((m) => m.size),
      far: this.keep(new Copies(this.scene, far.geometry, this.keep(farTreeMaterial(far.target.texture, models.length)), { rows: true, receive: true }, 512)),
      near: models.map((m) =>
        m.lods.map((parts) =>
          parts.map((p) => {
            let cover = p.leaves ? this.leafCover(p.map) : bark.get(p.map)
            if (!cover) bark.set(p.map, (cover = this.keep(new THREE.MeshStandardMaterial({ map: p.map, roughness: 0.95 }))))
            return this.keep(new Copies(this.scene, p.geometry, cover, { shadow: true, receive: true }, 32))
          }),
        ),
      ),
    }
  }

  private makeCars(models: Model[]) {
    const paint = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.15 }))
    this.carKit = models.map((m) => m.lods.map((parts) => parts.map((p) => this.keep(new Copies(this.scene, p.geometry, paint, { receive: true }, 24)))))
    const spot = this.keep(softSpot(false))
    const plane = this.keep(new THREE.PlaneGeometry(2.6, 5.6).rotateX(-Math.PI / 2))
    this.carShade = this.keep(new Copies(this.scene, plane, this.keep(new THREE.MeshBasicMaterial({ map: spot, color: '#000000', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })), {}, 64))
    this.carShade.mesh.renderOrder = 1
  }

  private makeLamps(model: Model) {
    const metal = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))
    this.lampKit = model.lods.map((parts) => this.keep(new Copies(this.scene, parts[0].geometry, metal, { shadow: true }, 64)))
    const spot = this.keep(softSpot(true))
    const pool = this.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
    const glow = this.keep(new THREE.MeshBasicMaterial({ map: spot, color: '#ffb566', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }))
    this.glow = this.keep(new Copies(this.scene, pool, glow, {}, 256))
    this.glow.mesh.renderOrder = 4
    const dots = this.keep(new THREE.PointsMaterial({ map: spot, color: '#ffd39a', size: 5, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    this.lampDots = new THREE.Points(new THREE.BufferGeometry(), dots)
    this.lampDots.frustumCulled = false
    this.lampDots.renderOrder = 5
    this.scene.add(this.lampDots)
  }

  private makeBuildingKit(model: Model): BuildingKit {
    const far = farBuilding(this.renderer, model)
    this.keep(far.target)
    this.keep(far.geometry)
    return {
      lods: model.lods.map((parts) => parts.map((p) => this.keep(new Copies(this.scene, p.geometry, this.wallCover(p.map, model.gain), { shadow: true, receive: true, tint: true }, 16)))),
      far: this.keep(new Copies(this.scene, far.geometry, this.keep(farBuildingMaterial(far.target.texture, model.gain)), { shadow: true, receive: true, tint: true }, 16)),
      radius: model.size.length() / 2,
      height: model.size.y,
    }
  }

  /** Show this state of the city. New buildings rise out of the ground. */
  private apply(growth: Growth, rise: boolean) {
    const { land, plan } = this
    const now = performance.now()
    const m = new THREE.Matrix4()
    const old = this.growth
    this.growth = growth

    const buildings = new Map<string, Building & Standing>()
    for (const b of growth.buildings) {
      const before = this.buildings.get(b.id)
      if (before) {
        buildings.set(b.id, before)
        continue
      }
      if (!this.kits.has(b.model)) this.kits.set(b.model, this.makeBuildingKit(this.library.get(b.model)!))
      const kit = this.kits.get(b.model)!
      const size = this.library.get(b.model)!.size
      const [c, s] = [Math.cos(b.turn), Math.sin(b.turn)]
      const [w, d] = [(size.x / 2) * b.scale, (size.z / 2) * b.scale]
      const feet = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => land.height(b.x + p * c + q * s, b.z - p * s + q * c))
      const y = Math.min(...feet) + 0.27
      m.makeRotationY(b.turn).scale(new THREE.Vector3(b.scale, b.scale, b.scale)).setPosition(b.x, y, b.z)
      buildings.set(b.id, { ...b, matrix: new Float32Array(m.elements), y, radius: kit.radius * b.scale, born: rise ? now + hash(b.x, b.z, 1) * 900 : 0 })
    }
    if (rise) this.rising = now + 3200
    this.buildings = buildings

    if (!old || old.roads.size !== growth.roads.size) {
      this.roads.geometry.dispose()
      this.roads.geometry = roadGeometry(land, plan, growth.roads)
      }
    this.traffic.setRoads(growth)
    this.traffic.setCount(carCount(this.city.population))
    this.pads.geometry.dispose()
    this.pads.geometry = padGeometry(land, plan, growth.ground, this.padMemory)
    this.placeLamps(growth)

    const free = freeTest(plan, growth)
    const all = [...growth.trees, ...this.wild.filter((t) => free(t.x, t.z))]
    this.trees = all.map((t) => {
      const y = land.height(t.x, t.z) + 0.05
      m.makeRotationY(hash(Math.round(t.x * 3), Math.round(t.z * 3), 6) * 6.283).scale(new THREE.Vector3(t.size, t.size, t.size)).setPosition(t.x, y, t.z)
      return { ...t, y, matrix: new Float32Array(m.elements), radius: 9 * t.size, born: 0 }
    })
    this.sorted = 0
    this.shadowAt.x = 1e9
  }

  private placeLamps(growth: Growth) {
    const m = new THREE.Matrix4()
    this.lamps = []
    const built = new Set([...growth.ground.keys()].map((q) => q.block.id))
    for (const road of this.plan.roads) {
      if (!growth.roads.has(road.id) || (!road.bridge && !road.beside.some((b) => built.has(b)))) continue
      const heights = roadHeights(this.land, road)
      const sides = roadSides(road)
      const spots = road.main ? [[2, 1], [4, -1], [6, 1], [8, -1]] : [[3, 1], [7, -1]]
      for (const [i, s] of spots) {
        const off = s * (road.half + (road.bridge ? 0.2 : 1))
        const [x, z] = [road.points[i][0] + sides[i][0] * off, road.points[i][1] + sides[i][1] * off]
        const y = heights[i] + 0.1
        // The arm of the lamp points to the road.
        m.makeRotationY(Math.atan2(sides[i][1] * s, -sides[i][0] * s)).setPosition(x, y, z)
        this.lamps.push({ matrix: new Float32Array(m.elements), x, y, z, radius: 6, born: 0 })
      }
    }
    const place = new Float32Array(this.lamps.length * 3)
    this.lamps.forEach((l, n) => place.set([l.x, l.y + 8.3, l.z], n * 3))
    this.lampDots.geometry.dispose()
    this.lampDots.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(place, 3))
  }

  /** The city got more people, or more land. */
  async update(city: City) {
    const land = city.radius !== this.city.radius
    this.city = city
    const now = performance.now()
    const enough = Math.abs(city.population / Math.max(1, this.grown.population) - 1) > 0.004 && now > this.grown.waiting
    if (this.grown.busy || !this.growth || (!land && !enough)) return
    this.grown.busy = true
    this.grown.waiting = now + 2500
    if (land) {
      this.plan = planCity(city, this.land)
      this.traffic = new Traffic(this.land, this.plan, CARS)
      this.padMemory.clear()
    }
    const next = growCity(this.plan, city.population, city.seed)
    const changed = land || next.ground.size !== this.growth.ground.size || next.buildings.length !== this.growth.buildings.length || next.buildings.some((b) => !this.buildings.has(b.id))
    this.grown.population = city.population
    if (changed) {
      try {
        await Promise.all([...new Set(next.buildings.map((b) => b.model))].map((n) => this.library.model(n)))
        if (!this.stopped) {
          if (land) this.growth = null
          this.apply(next, true)
        }
      } catch {
        // No connection just now. The next growth tries again.
        this.grown.population = 0
      }
    }
    this.grown.busy = false
  }

  /** Put every thing into the right list: detailed, simple, far, or not at all. */
  private sort() {
    const { man, settings } = this
    const now = performance.now()
    const camera = man.camera
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const ball = new THREE.Sphere()
    const eye = camera.position
    // What stands beside the picture still throws its shadow into it.
    const near = man.now.distance < 700 ? 60 : 20
    const seen = (t: Standing, more = near) => {
      ball.center.set(t.x, t.y, t.z)
      ball.radius = t.radius + more
      return frustum.intersectsSphere(ball)
    }
    const away = (t: Standing) => Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z)

    for (const kit of this.kits.values()) {
      kit.far.start()
      kit.lods.forEach((l) => l.forEach((c) => c.start()))
    }
    const temp = new Float32Array(16)
    for (const b of this.buildings.values()) {
      const kit = this.kits.get(b.model)!
      // A camera inside a house sees through it.
      if (Math.hypot(b.x - eye.x, b.z - eye.z) < b.radius * (kit.height > 60 ? 0.55 : 0.8) + 4 && eye.y < b.y + kit.height + 3) continue
      if (b.born > now || !seen(b, near + kit.height)) continue
      const big = clamp(b.radius / 30, 0.45, 2.2)
      const d = away(b)
      const tints = b.model.startsWith('house') ? HOUSE_TINTS : TINTS
      const color = tints[Math.floor(b.tint * 97) % tints.length]
      let matrix = b.matrix
      if (b.born && now - b.born < 2200) {
        const t = clamp((now - b.born) / 2000)
        temp.set(b.matrix)
        temp[5] *= Math.max(0.01, 1 - (1 - t) ** 3)
        matrix = temp
      }
      if (d < settings.near * big) kit.lods[0].forEach((c) => c.add(matrix, 0, 0, color))
      else if (d < settings.middle * big) kit.lods[1].forEach((c) => c.add(matrix, 0, 0, color))
      else kit.far.add(matrix, 0, 0, color)
    }
    for (const kit of this.kits.values()) {
      kit.far.finish()
      kit.lods.forEach((l) => l.forEach((c) => c.finish()))
    }

    const trees = this.treeKit!
    trees.far.start()
    trees.near.forEach((k) => k.forEach((l) => l.forEach((c) => c.start())))
    for (const t of this.trees) {
      if (!seen(t, near * 0.4)) continue
      const d = away(t)
      if (d < settings.treeNear) trees.near[t.kind][0].forEach((c) => c.add(t.matrix, 0))
      else if (d < settings.treeMiddle) trees.near[t.kind][1].forEach((c) => c.add(t.matrix, 0))
      else {
        const size = trees.sizes[t.kind]
        for (let k = 0; k < 16; k++) temp[k] = t.matrix[k] * (k < 4 ? size.x : k < 8 ? size.y : k < 12 ? size.z : 1)
        trees.far.add(temp, 0, t.kind)
      }
    }
    trees.far.finish()
    trees.near.forEach((k) => k.forEach((l) => l.forEach((c) => c.finish())))

    this.lampKit.forEach((c) => c.start())
    this.glow.start()
    const dark = shared.night.value > 0.02
    for (const l of this.lamps) {
      if (!seen(l, 12)) continue
      const d = away(l)
      if (d < settings.near * 0.8) this.lampKit[0].add(l.matrix, 0)
      else if (d < settings.middle * 1.4) this.lampKit[1].add(l.matrix, 0)
      if (dark && d < 1800) {
        temp.set([24, 0, 0, 0, 0, 1, 0, 0, 0, 0, 24, 0, l.x + l.matrix[0] * 2.6, l.y + 0.35, l.z + l.matrix[2] * 2.6, 1])
        this.glow.add(temp, 0)
      }
    }
    this.lampKit.forEach((c) => c.finish())
    this.glow.finish()
    this.sorted = now
  }

  private drive(seconds: number) {
    this.traffic.update(seconds)
    const { matrices, kinds, count } = this.traffic
    const eye = this.man.camera.position
    const all = this.carKit.flat(2)
    all.forEach((c) => c.start())
    this.carShade.start()
    const { near, middle } = this.settings
    for (let n = 0; n < count; n++) {
      const k = n * 16
      const d = Math.hypot(matrices[k + 12] - eye.x, matrices[k + 13] - eye.y, matrices[k + 14] - eye.z)
      if (d > middle * 5) continue
      this.carKit[kinds[n]][d < near * 0.7 ? 0 : 1].forEach((c) => c.add(matrices, k))
      if (d < middle * 2) this.carShade.add(matrices, k)
    }
    all.forEach((c) => c.finish())
    this.carShade.finish()
  }

  private light(seconds: number) {
    if (this.dayTime === 'auto') this.time = (this.time + seconds / CITY_VIEW.dayLength) % 1
    else this.time = (this.time + shortestWay(this.time, clockTimes[this.dayTime]) * Math.min(1, seconds * 2) + 1) % 1
    const { now } = this.man
    this.sky.set(this.time, clamp(5200 + now.distance * 1.5, 5200, 11000))
    const night = shared.night.value
    const glow = this.glow.mesh.material as THREE.MeshBasicMaterial
    glow.opacity = night * 0.75
    ;(this.lampDots.material as THREE.PointsMaterial).opacity = night
    this.lampDots.visible = night > 0.02
    shared.time.value += seconds

    const half = Math.round(clamp(now.distance * (now.tilt < 0.5 ? 1.15 : 0.85), 90, 1300) / 40) * 40
    const at = this.shadowAt
    const ahead = Math.max(0, 0.9 - now.tilt) * half * 0.55
    const [x, z] = [now.x - Math.sin(now.turn) * ahead, now.z - Math.cos(now.turn) * ahead]
    if (Math.hypot(x - at.x, z - at.z) > half * 0.08 || at.half !== half || at.sun.angleTo(this.sky.direction) > 0.006 || this.rising > performance.now()) {
      Object.assign(at, { x, z, half })
      at.sun.copy(this.sky.direction)
      this.sky.aim(x, Math.max(0, this.land.height(x, z)), z, half)
      this.renderer.shadowMap.needsUpdate = true
      this.sorted = 0
    }
  }

  private draw(now: number) {
    if (this.stopped) return
    const seconds = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    this.man.update(seconds, now)
    this.light(seconds)
    if (this.sorted === 0 || this.rising > now || (this.man.moving && now - this.sorted > 90)) this.sort()
    else if (this.man.moving) this.sortLater = true
    if (this.sortLater && now - this.sorted > 90) {
      this.sort()
      this.sortLater = false
    }
    this.drive(seconds)
    // Also when the clock stands still, the last new people get their houses.
    if (!this.grown.busy && now > this.grown.waiting) this.update(this.city)
    this.renderer.info.reset()
    if (this.composer) this.composer.render(seconds)
    else this.renderer.render(this.scene, this.man.camera)
    this.stats.fps += ((seconds ? 1 / seconds : 0) - this.stats.fps) * 0.05
    this.stats.calls = this.renderer.info.render.calls
    this.stats.triangles = this.renderer.info.render.triangles
    this.onFrame(this.labels())
  }
  private sortLater = false

  private labels(): Label[] {
    const v = new THREE.Vector3()
    const { width, height } = this.renderer.domElement.getBoundingClientRect()
    const placed: Label[] = []
    return [...this.plan.zones].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).map((zone) => {
      const [x, z] = zone.middle
      v.set(x, Math.max(0, this.land.height(x, z)) + 14, z).project(this.man.camera)
      const d = Math.hypot(this.man.camera.position.x - x, this.man.camera.position.z - z)
      const label = { text: LABELS[zone.kind], x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, shown: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 0.95 && d < 2600 }
      // Two labels never cover each other.
      if (placed.some((p) => Math.abs(p.x - label.x) < 95 && Math.abs(p.y - label.y) < 28)) label.shown = false
      if (label.shown) placed.push(label)
      return label
    })
  }

  start() {
    this.last = performance.now()
    const loop = (now: number) => {
      if (this.stopped) return
      this.frame = requestAnimationFrame(loop)
      this.draw(now)
    }
    this.frame = requestAnimationFrame(loop)
  }

  /** One picture now, for test scripts. */
  still(look: Partial<Look>, time: number) {
    Object.assign(this.man.want, look)
    Object.assign(this.man.now, look)
    this.dayTime = 'auto'
    this.time = time
    this.sorted = 0
  }

  /** What is still in the memory of the graphics card. */
  memory = () => ({ ...this.renderer.info.memory })

  dispose() {
    if (this.stopped) return
    this.stopped = true
    cancelAnimationFrame(this.frame)
    this.watcher.disconnect()
    this.man.dispose()
    this.composer?.dispose()
    this.trash.reverse().forEach((t) => t.dispose())
    this.roads?.geometry.dispose()
    this.pads?.geometry.dispose()
    this.lampDots?.geometry.dispose()
    this.library.dispose()
    this.scene.clear()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    for (const m of [this.kits, this.buildings, this.padMemory]) m.clear()
    this.trees = this.wild = []
  }
}

/** A round soft spot, white in the middle. */
function softSpot(sharp: boolean) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  if (sharp) {
    fill.addColorStop(0, 'rgba(255,255,255,1)')
    fill.addColorStop(0.18, 'rgba(255,255,255,.62)')
    fill.addColorStop(0.5, 'rgba(255,255,255,.2)')
  } else fill.addColorStop(0.45, 'rgba(255,255,255,.95)')
  fill.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = fill
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}
