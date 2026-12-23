import * as THREE from 'three'
import { CITY_VIEW, LOCAL } from '../game/balance'
import { isAnyBridge, type BridgeMark, type Design } from '../game/bridges'
import { BUILDS, groundOf, isBridge, type Kind } from '../game/builds'
import { cityGround, wideRelief, type Relief } from '../game/cityLand'
import { RAIL_BRIDGE, RAIL_HALF, railPath, siteShape, TRACK_OFF, type Shape } from '../game/cityLines'
import { emptyHouses, localitiesOf, localityOf, withSites, type LivingCity, type Locality } from '../game/localities'
import { carCount, insideShape, planCity, strip, TREE_MODELS, type Building, type Plan, type Quarter, type Tree } from '../game/cityPlan'
import type { City, Placed } from '../game/game'
import { clamp, hash } from '../game/noise'
import { checkPlace, findPlaces, settle, suggest, type PlaceCheck } from '../game/place'
import { bodiesOf, sideTracks, type Body } from './bodies'
import { bridgeBody } from './bridgeBody'
import { flatTurn } from './built'
import { siteBody } from './siteBody'
import { CameraMan, type Look } from './camera'
import { farBuilding, farTrees } from './far'
import { BRIDGE_HEIGHT, landMeshes, markGeometry, padGeometry, railGeometry, roadGeometry, roadHeights, roadSides, siteGeometry, siteLevel, waterMesh } from './ground'
import { Copies } from './instances'
import { Library, type Model } from './library'
import { builtMaterials, buildingMaterial, farBuildingMaterial, farTreeMaterial, frameMaterial, groundMaterial, leafMaterial, markMaterial, padMaterial, railMaterial, roadMaterial, shared, siteMaterial, trainMaterial, waterMaterial } from './materials'
import { QUALITY, type Quality, type Settings } from './quality'
import { freeTest, wildTrees, woods } from './scatter'
import { flightsAt, isFrame, modelsOf, piecesOf, siteTrees, type Piece } from './sites'
import { clockTimes, shortestWay, Sky } from './sky'
import { Traffic } from './traffic'
import { Trains, type Link } from './trains'

export type DayTime = 'auto' | 'morning' | 'dusk' | 'night'
export interface Label {
  text: string
  x: number
  y: number
  shown: boolean
}

const CARS = 9
/** Names on the screen at the same time. */
export const TAGS = 14
/** The same model looks a little different from house to house. */
const TINTS = [[1, 1, 1], [1.1, 1, 0.86], [0.94, 0.99, 1.06], [1.08, 0.94, 0.84], [1.04, 1.04, 0.98]]
const HOUSE_TINTS = [[1, 1, 1], [1.12, 1, 0.8], [1.1, 0.86, 0.74], [0.86, 1, 0.84], [1.15, 1.12, 1.02], [0.8, 0.92, 1.08]]
/** The walls know by this colour that nobody lives here. */
const EMPTY = [0.58, 0.58, 0.58]
const siteKey = (s: LivingCity['sites'][number]) => `${s.building.id} ${s.stage}`
const white = new THREE.Color('#ffffff')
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
  /** Frames have none, because light shines through them. */
  far: Copies | null
  radius: number
  height: number
}

/** What the player is about to build. */
/** What the card of a locality shows. */
export type Area = Pick<Locality, 'id' | 'name' | 'score' | 'good' | 'bad'> & { houses: number; sites: number; empty: number }

export interface Preview {
  kind: Kind
  placed: Placed | null
  check: PlaceCheck
  /** For a bridge: metres over the water. */
  length?: number
}

/** Houses stay when people leave. */
const mostPeople = (city: City) => city.peak ?? city.population
const sameThings = (a: City, b: City) => a.radius === b.radius && a.placed.length === b.placed.length && a.placed.every((p, n) => p.kind === b.placed[n].kind && p.x === b.placed[n].x && p.z === b.placed[n].z && p.size === b.placed[n].size && p.look === b.placed[n].look && p.bridge?.name === b.placed[n].bridge?.name && p.upgrade?.size === b.placed[n].upgrade?.size)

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
  private pieces: (Piece & Standing)[] = []
  /** Platforms, roofs and bridges that are made in code. */
  private bodies: { body: Body; group: THREE.Group; born: number }[] = []
  private planes: THREE.Group[] = []
  private lands: THREE.Mesh[] = []
  private sites!: THREE.Mesh
  private rail!: THREE.Mesh
  /** The city that the streets were planned for. */
  private planned: City
  private preview: (Preview & { more: number; models: THREE.Group; marks: THREE.Mesh; others: THREE.Mesh | null; hidden: Set<string> }) | null = null
  private trees: (Tree & Standing)[] = []
  private wild: Tree[] = []
  private treeKit: { near: Copies[][][]; far: Copies; sizes: THREE.Vector3[] } | null = null
  private lamps: Standing[] = []
  private lampKit: Copies[] = []
  private glow!: Copies
  private lampDots!: THREE.Points
  private bridgeDots!: THREE.PointsMaterial
  private carKit: Copies[][][] = []
  private carShade!: Copies
  private trains: Trains | null = null
  /** Engine and coach, each detailed and simple. */
  private trainKit: Copies[][][] = []
  private beams: Copies | null = null
  private materials!: { frames: Map<THREE.Texture | null, THREE.Material>; ground: THREE.Material; painted: THREE.Material; leaves: Map<THREE.Texture | null, THREE.Material>; textured: Map<THREE.Texture | null, THREE.Material>; built: ReturnType<typeof builtMaterials> }
  private roads!: THREE.Mesh
  private pads!: THREE.Mesh
  private padMemory = new Map<Quarter, { position: Float32Array; pad: Float32Array }>()
  private growth: LivingCity | null = null
  /** Percent a month, and the score of the whole city. */
  life = { rate: 0, score: 50 }
  /** Buildings that are not finished, and the cranes beside them. */
  private frames = new Map<string, { group: THREE.Group; x: number; z: number; born: number }>()
  private cranes: (Piece & Standing)[] = []
  private empty = new Set<string>()
  private marked: { id: string; mesh: THREE.Mesh } | null = null
  /** A tap on a part of the city. */
  onArea: (area: Area | null) => void = () => {}
  /** Keeps the places of new services, and gives back the city with them. */
  onSettle: ((found: Placed[]) => City) | null = null
  private tried = ''
  /** Style of a parliament that is not built yet. */
  look = ''
  private grown = { population: 0, empty: 0, growing: false, busy: false, waiting: 0 }
  private composer: { render: (s: number) => void; setSize: (w: number, h: number) => void; dispose: () => void } | null = null
  private frame = 0
  private last = 0
  private sorted = 0
  private shadowAt = { x: 1e9, z: 0, half: 0, sun: new THREE.Vector3() }
  private stopped = false
  paused = false
  /** The common clock when the player came in. */
  private opened = 0
  private rising = 0
  time = clockTimes.morning
  dayTime: DayTime = 'auto'
  /** Called after each picture, for the labels on the screen. */
  onFrame: (labels: Label[]) => void = () => {}
  /** The preview moved, or is gone. */
  onPreview: (preview: Preview | null) => void = () => {}
  /** The player tapped something that they built, or something else. */
  onChoose: (placed: Placed | null) => void = () => {}
  /** Pictures per second, and what the graphics card had to do. */
  stats = { fps: 0, calls: 0, triangles: 0 }
  private watcher: ResizeObserver
  private size = { width: 1, height: 1 }

  constructor(
    private box: HTMLElement,
    canvas: HTMLCanvasElement,
    private city: City,
    private quality: Quality,
    start: Look,
    /** Passengers in one day on all lines of this city, or 0 when no other city is joined to it. */
    private passengers = 0,
    /** The cities that trains come from. */
    private links: Link[] = [],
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
    this.land = cityGround(city)
    this.plan = planCity(city, this.land)
    this.planned = city
    this.traffic = new Traffic(this.land, this.plan, CARS)
    this.man = new CameraMan(box, this.land, 3 * CITY_VIEW.metresPerUnit + 700, start)
    this.man.onTap = (x, y) => this.tap(x, y)
    this.man.onGrab = (x, y) => this.holds(x, y)
    this.man.onPull = (x, y) => (this.pull = { x, y })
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
    this.size = { width, height }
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
    const { library, land, settings, scene } = this
    let { plan } = this
    let [done, all] = [0, 1]
    const step = <T,>(p: Promise<T>) => {
      all++
      return p.then((v) => {
        progress(++done / all)
        return v
      })
    }
    let first = this.grow(plan)
    if (this.settle(first)) {
      land.level(this.city)
      plan = this.plan = planCity(this.city, land)
      this.planned = this.city
      this.traffic = new Traffic(land, plan, CARS)
      first = this.grow(plan)
    }
    await pause()
    const [grass, soil, rock, sand, asphalt, pavers, concrete, grassN, rockN, sky, trees, lamp, cars, trains] = await Promise.all([
      ...['grass', 'soil', 'rock', 'sand', 'asphalt', 'pavers', 'concrete'].map((n) => step(library.picture(n))),
      step(library.picture('grass_normal', false)),
      step(library.picture('rock_normal', false)),
      step(Sky.load(library)),
      step(Promise.all(TREE_MODELS.map((n) => library.model(n)))),
      step(library.model('street_light')),
      step(Promise.all(Array.from({ length: CARS }, (_, n) => library.model(`cars:${n}`)))),
      step(Promise.all(this.passengers ? ['loco', 'coach'].map((n) => library.model(n)) : [])),
      ...[...new Set([...this.wanted(first), ...this.city.placed.flatMap(modelsOf)])].map((n) => step(library.model(n))),
    ] as [Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<THREE.Texture>, Promise<Awaited<ReturnType<typeof Sky.load>>>, Promise<Model[]>, Promise<Model>, Promise<Model[]>, Promise<Model[]>])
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
    this.lands = landMeshes(land, woods(land, plan), ground, 8)
    for (const m of this.lands) scene.add(m)
    const lands = landMeshes(wide, woods(wide, null), ground, 5, hole, 5)
    const waters = [waterMesh(land, water), waterMesh(wide, water, hole)].filter((m) => m !== null)
    for (const m of [...lands, ...waters]) {
      this.keep(m.geometry)
      scene.add(m)
    }

    // Roads and built ground
    this.roads = new THREE.Mesh(new THREE.BufferGeometry(), this.keep(roadMaterial(asphalt)))
    this.pads = new THREE.Mesh(new THREE.BufferGeometry(), this.keep(padMaterial({ grass, pavers, concrete })))
    this.sites = new THREE.Mesh(new THREE.BufferGeometry(), this.keep(siteMaterial({ grass, pavers, concrete, asphalt })))
    this.rail = new THREE.Mesh(new THREE.BufferGeometry(), this.keep(railMaterial({ rock, asphalt }, TRACK_OFF)))
    this.roads.renderOrder = -1
    for (const m of [this.roads, this.pads, this.sites, this.rail]) {
      m.receiveShadow = true
      m.frustumCulled = false
      scene.add(m)
    }
    await pause()

    // Things that stand on it
    this.materials = { ground, frames: new Map(), painted: this.keep(buildingMaterial(null)), leaves: new Map(), textured: new Map(), built: builtMaterials(concrete) }
    Object.values(this.materials.built).forEach((m) => this.keep(m))
    this.makeTrees(trees)
    this.makeCars(cars)
    this.makeLamps(lamp)
    this.makeTrains(trains)
    this.wild = wildTrees(land, plan, settings.trees)
    this.apply(first, false)
    this.leaveEmpty()
    this.placeThings(false)
    this.grown.population = mostPeople(this.city)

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

  private wallCover(map: THREE.Texture | null, gain: number, holes: boolean) {
    if (!map) return this.materials.painted
    let m = this.materials.textured.get(map)
    if (!m) this.materials.textured.set(map, (m = this.keep(buildingMaterial(map, gain, holes))))
    return m
  }

  private frameCover(map: THREE.Texture | null, gain: number) {
    let m = this.materials.frames.get(map)
    if (!m) this.materials.frames.set(map, (m = this.keep(frameMaterial(map, map ? Math.min(gain, 1.6) : 1))))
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

  private makeTrains(models: Model[]) {
    this.trainKit = models.map((m) => m.lods.map((parts) => parts.map((p) => this.keep(new Copies(this.scene, p.geometry, this.keep(trainMaterial(p.map, p.plain)), { receive: true }, 16)))))
    if (!models.length) return
    this.beams = this.keep(new Copies(this.scene, this.glow.mesh.geometry, this.glow.mesh.material as THREE.Material, {}, 8))
    this.beams.mesh.renderOrder = 4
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
    this.bridgeDots = this.keep(dots.clone())
    this.bridgeDots.setValues({ color: '#ffffff', vertexColors: true, size: 6 })
    this.lampDots = new THREE.Points(new THREE.BufferGeometry(), dots)
    this.lampDots.frustumCulled = false
    this.lampDots.renderOrder = 5
    this.scene.add(this.lampDots)
  }

  private kit(name: string) {
    let kit = this.kits.get(name)
    if (!kit) this.kits.set(name, (kit = this.makeBuildingKit(this.library.get(name)!)))
    return kit
  }

  private makeBuildingKit(model: Model): BuildingKit {
    if (isFrame(model.name)) {
      return {
        lods: model.lods.map((parts) => parts.map((p) => this.keep(new Copies(this.scene, p.geometry, this.frameCover(p.map, model.gain), { shadow: true, receive: true, tint: true }, 4)))),
        far: null,
        radius: model.size.length() / 2,
        height: model.size.y,
      }
    }
    const far = farBuilding(this.renderer, model)
    this.keep(far.target)
    this.keep(far.geometry)
    return {
      lods: model.lods.map((parts) => parts.map((p) => this.keep(new Copies(this.scene, p.geometry, this.wallCover(p.map, model.gain, p.holes), { shadow: true, receive: true, tint: true }, 16)))),
      far: this.keep(new Copies(this.scene, far.geometry, this.keep(farBuildingMaterial(far.target.texture, model.gain)), { shadow: true, receive: true, tint: true }, 16)),
      radius: model.size.length() / 2,
      height: model.size.y,
    }
  }

  /** The city of today, with its building sites. */
  private grow(plan: Plan) {
    const { city, life } = this
    this.grown.growing = life.rate > 0.05
    return withSites(plan, mostPeople(city), city.seed, this.grown.growing && city.population > mostPeople(city) * 0.995, LOCAL.sites[this.quality])
  }
  private wanted(growth: LivingCity) {
    const all = [...growth.buildings, ...growth.sites.map((s) => s.building)].map((b) => b.model)
    return [...new Set(growth.sites.length ? [...all, 'tower_crane'] : all)]
  }

  /** Houses that nobody lives in: the first ones are in the worst localities. */
  private leaveEmpty() {
    if (!this.growth) return
    const share = 1 - this.city.population / mostPeople(this.city)
    this.grown.empty = share
    this.empty = emptyHouses(this.growth.buildings, share > 0.01 ? this.localities() : [], share)
    this.sorted = 0
  }

  private localityList: { for: Plan; score: number; list: Locality[] } | null = null
  private localities() {
    const { plan, city, land } = this
    const score = Math.round(this.life.score)
    if (this.localityList?.for !== plan || this.localityList.score !== score) this.localityList = { for: plan, score, list: localitiesOf(city, plan, land, score) }
    return this.localityList.list
  }

  /** Unfinished buildings. A new floor is a new body. */
  private placeFrames(growth: LivingCity, rise: boolean) {
    const now = performance.now()
    const old = this.frames
    this.frames = new Map()
    this.cranes = []
    for (const s of growth.sites) {
      const { building: b, stage } = s
      const key = siteKey(s)
      const size = this.library.get(b.model)!.size
      const [w, d, h] = [size.x * b.scale, size.z * b.scale, size.y * b.scale]
      const y = this.land.height(b.x, b.z) + 0.3
      const done = (stage - 1) / (LOCAL.steps.length - 1)
      const before = old.get(key)
      if (before) old.delete(key)
      const group = before?.group ?? this.madeOf({ id: key, build: siteBody(w, d, h, done, b.x + b.z), bend: flatTurn(b.x, y, b.z, b.turn), x: b.x, y, z: b.z, high: h })
      if (!before) this.scene.add(group)
      const sooner = [...old.keys()].some((k) => k.startsWith(`${b.id} `))
      this.frames.set(key, { group, x: b.x, z: b.z, born: before ? before.born : rise && !sooner ? now : 0 })
      if (h < 24) continue
      const [c, q] = [Math.cos(b.turn), Math.sin(b.turn)]
      const [p, r] = [w / 2 + 2, -d / 2 - 1]
      const crane = this.library.get('tower_crane')!.size.y
      this.cranes.push(this.standing({ model: 'tower_crane', x: b.x + p * c + r * q, y, z: b.z - p * q + r * c, turn: hash(b.x, b.z, 5) * 6.28, stretch: [1, Math.max(0.6, (h + 14) / crane), 1] }, 0))
    }
    for (const f of old.values()) this.dropBody(f.group)
  }

  /** Mark a part of the city and tell its facts. */
  showArea(id: string | null) {
    if (this.marked) {
      this.scene.remove(this.marked.mesh)
      this.marked.mesh.geometry.dispose()
      ;(this.marked.mesh.material as THREE.Material).dispose()
      this.marked = null
    }
    const { growth, plan } = this
    const l = id && growth ? this.localities().find((o) => o.id === id) : null
    if (!l || !growth) return this.onArea(null)
    const mine = new Set(l.blocks.map((b) => b.id))
    const inside = (b: Building) => mine.has(b.id.split(/[/:]/)[0])
    const shapes = l.blocks.flatMap((b) => b.quarters.flatMap((q) => (q && growth.ground.has(q) ? [plan.shapes.get(q)!] : [])))
    const mesh = new THREE.Mesh(markGeometry(this.land, shapes, 0.7), markMaterial('#ffd45e'))
    mesh.renderOrder = 3
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.marked = { id: l.id, mesh }
    this.onArea({ id: l.id, name: l.name, score: l.score, good: l.good, bad: l.bad, houses: growth.buildings.filter(inside).length, sites: growth.sites.filter((s) => inside(s.building)).length, empty: growth.buildings.filter((b) => this.empty.has(b.id) && inside(b)).length })
  }

  /** Show this state of the city. New buildings rise out of the ground. */
  private apply(growth: LivingCity, rise: boolean, moved = false) {
    const { land, plan } = this
    const now = performance.now()
    const m = new THREE.Matrix4()
    const old = this.growth
    this.growth = growth

    const buildings = new Map<string, Building & Standing>()
    for (const b of growth.buildings) {
      const before = this.buildings.get(b.id)
      if (before && !moved) {
        buildings.set(b.id, before)
        continue
      }
      const kit = this.kit(b.model)
      const size = this.library.get(b.model)!.size
      const [c, s] = [Math.cos(b.turn), Math.sin(b.turn)]
      const [w, d] = [(size.x / 2) * b.scale, (size.z / 2) * b.scale]
      const feet = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => land.height(b.x + p * c + q * s, b.z - p * s + q * c))
      const y = Math.min(...feet) + 0.27
      m.makeRotationY(b.turn).scale(new THREE.Vector3(b.scale, b.scale, b.scale)).setPosition(b.x, y, b.z)
      buildings.set(b.id, { ...b, matrix: new Float32Array(m.elements), y, radius: kit.radius * b.scale, born: before ? before.born : rise ? now + hash(b.x, b.z, 1) * 900 : 0 })
    }
    if (rise) this.rising = now + 3200
    this.buildings = buildings
    this.placeFrames(growth, rise)

    if (!old || old.roads.size !== growth.roads.size) {
      const crossings = this.levelCrossings(growth)
      const station = this.city.placed.find((p) => p.kind === 'station')
      this.trains = this.passengers && plan.rail && station ? new Trains(plan.rail, station, plan.radius, this.passengers, crossings, this.links) : null
      this.roads.geometry.dispose()
      this.roads.geometry = roadGeometry(land, plan, growth.roads)
      this.rail.geometry.dispose()
      this.rail.geometry = plan.rail ? railGeometry(plan.rail, [...crossings.values()], station ? sideTracks(station, plan.rail) : []) : new THREE.BufferGeometry()
      this.rail.visible = !!plan.rail
    }
    this.traffic.setRoads(growth)
    this.traffic.setCount(carCount(this.city.population))
    this.pads.geometry.dispose()
    this.pads.geometry = padGeometry(land, plan, growth.ground, this.padMemory)
    this.placeLamps(growth)

    const free = freeTest(plan, growth)
    const gardens = plan.sites.flatMap((site): Tree[] => {
      const { x, z, turn } = site.placed
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      return siteTrees(site.kind).map(([p, q], n) => ({ x: x + p * c + q * s, z: z - p * s + q * c, kind: 0, size: 0.62 + hash(n, x) * 0.12 }))
    })
    const all = [...growth.trees, ...gardens, ...this.wild.filter((t) => free(t.x, t.z))]
    this.trees = all.map((t) => {
      const y = land.height(t.x, t.z) + 0.05
      m.makeRotationY(hash(Math.round(t.x * 3), Math.round(t.z * 3), 6) * 6.283).scale(new THREE.Vector3(t.size, t.size, t.size)).setPosition(t.x, y, t.z)
      return { ...t, y, matrix: new Float32Array(m.elements), radius: 9 * t.size, born: 0 }
    })
    this.sorted = 0
    this.shadowAt.x = 1e9
  }

  /** Where roads cross the railway line: middle and half width. */
  private levelCrossings(growth: LivingCity): Map<string, [number, number, number]> {
    const { rail, roads, at } = this.plan
    const { blockLong: BU, blockShort: BV } = CITY_VIEW
    const spots = new Map<string, [number, number, number]>()
    for (const road of roads) {
      if (!rail || !growth.roads.has(road.id) || road.id[0] === rail.line[0] || road.id.startsWith('way')) continue
      for (const node of [road.a, road.b]) {
        const [i, j] = node.split(',').map(Number)
        if ((rail.along ? j : i) === rail.n) spots.set(node, [...at(i * BU, j * BV), road.half])
      }
    }
    return spots
  }

  private standing(piece: Piece, born: number): Piece & Standing {
    const kit = this.kit(piece.model)
    const m = new THREE.Matrix4().makeRotationY(piece.turn).scale(new THREE.Vector3(...piece.stretch)).setPosition(piece.x, piece.y, piece.z)
    return { ...piece, matrix: new Float32Array(m.elements), radius: kit.radius * Math.max(...piece.stretch), born }
  }

  /** Put up everything the player built. New things rise like houses. */
  private placeThings(rise: boolean) {
    const { land, plan, city } = this
    const old = new Set(this.pieces.map((p) => `${p.model} ${p.x}`))
    const now = performance.now()
    this.pieces = city.placed.flatMap((p) => piecesOf(p, land).map((piece) => this.standing(piece, rise && !old.has(`${piece.model} ${piece.x}`) ? now : 0)))
    this.placeBodies(rise)
    this.sites.geometry.dispose()
    this.sites.geometry = siteGeometry(land, plan.sites)
    this.sites.visible = plan.sites.length > 0
    for (const p of this.planes) this.scene.remove(p)
    const airport = plan.sites.find((s) => s.kind === 'airport')
    const plane = airport && this.library.get('plane')
    this.planes = plane
      ? flightsAt(airport.placed, land, 0).map(() => {
          const group = new THREE.Group()
          group.matrixAutoUpdate = false
          for (const p of plane.lods[0]) group.add(new THREE.Mesh(p.geometry, this.frameCover(p.map, plane.gain)))
          this.scene.add(group)
          return group
        })
      : []
  }

  /** Put up everything that is made in code. What did not change stays. */
  private placeBodies(rise: boolean) {
    const old = new Map(this.bodies.map((b) => [b.body.id, b]))
    const now = performance.now()
    this.bodies = this.city.placed
      .filter((p) => !p.waiting)
      .flatMap((p) => bodiesOf(p, this.land, this.plan))
      .map((body) => {
        const group = this.madeOf(body)
        this.scene.add(group)
        return { body, group, born: rise && !old.has(body.id) ? now : 0 }
      })
    for (const b of old.values()) this.dropBody(b.group)
  }

  private madeOf(body: Body) {
    const { built } = this.materials
    const group = new THREE.Group()
    group.position.y = body.y
    for (const [surface, geometry] of body.build.finish((x, y, z) => {
      const to = body.bend(x, y, z)
      return { ...to, y: to.y - body.y }
    })) {
      const mesh = new THREE.Mesh(geometry, built[surface])
      mesh.castShadow = surface === 'stone' || surface === 'steel'
      mesh.receiveShadow = surface !== 'lamp'
      mesh.renderOrder = surface === 'glass' ? 3 : 0
      group.add(mesh)
    }
    const { glows } = body.build
    if (glows.length) {
      const spots = glows.map(({ at }) => body.bend(...at))
      const place = new Float32Array(spots.flatMap((p) => [p.x, p.y - body.y, p.z]))
      const color = new Float32Array(glows.flatMap((g) => new THREE.Color(g.color).toArray()))
      const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(place, 3)).setAttribute('color', new THREE.BufferAttribute(color, 3)), this.bridgeDots)
      dots.renderOrder = 5
      group.add(dots)
    }
    return group
  }

  private dropBody(group: THREE.Group) {
    this.scene.remove(group)
    for (const m of group.children) (m as THREE.Mesh).geometry.dispose()
  }

  private raise(now: number) {
    for (const b of [...this.bodies, ...this.frames.values()]) {
      if (!b.born) continue
      const t = clamp((now - b.born) / 2000)
      b.group.scale.y = Math.max(0.01, 1 - (1 - t) ** 3)
      if (t === 1) b.born = 0
    }
  }

  private fly() {
    const airport = this.plan.sites.find((s) => s.kind === 'airport')
    if (!this.planes.length || !airport) return
    flightsAt(airport.placed, this.land, shared.time.value).forEach((at, n) => {
      const plane = this.planes[n]
      if (!plane) return
      plane.visible = !!at
      if (!at) return
      plane.matrix.makeRotationY(at.turn).multiply(new THREE.Matrix4().makeRotationX(-at.tilt)).setPosition(at.x, at.y, at.z)
      plane.matrixWorldNeedsUpdate = true
    })
  }

  private placeLamps(growth: LivingCity) {
    const m = new THREE.Matrix4()
    this.lamps = []
    const built = new Set([...growth.ground.keys()].map((q) => q.block.id))
    for (const road of this.plan.roads) {
      if (!growth.roads.has(road.id) || (road.bridge ? true : !road.id.startsWith('way') && !road.beside.some((b) => built.has(b)))) continue
      const heights = roadHeights(this.land, road)
      const sides = roadSides(road)
      const spots = road.main ? [[2, 1], [4, -1], [6, 1], [8, -1]] : [[3, 1], [7, -1]]
      for (const [i, s] of spots) {
        const off = s * (road.half + 1)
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

  /** Finds places for services that were paid for on the map. True when the city has changed. */
  private settle(growth: LivingCity) {
    const waiting = this.city.placed.filter((p) => p.waiting).map((p) => p.kind as Kind)
    const what = `${waiting.join()} ${this.city.radius}`
    if (!waiting.length || !this.onSettle || what === this.tried) return false
    this.tried = what
    const found = findPlaces({ city: this.city, land: this.land, plan: this.plan, growth }, waiting)
    if (!found.length) return false
    this.city = this.onSettle(found)
    return true
  }

  /** The city got more people, more land, or something new from the player. */
  async update(city: City) {
    this.city = city
    const now = performance.now()
    const planned = this.planned
    const again = city !== planned && !sameThings(city, planned)
    const share = 1 - city.population / mostPeople(city)
    const enough = (Math.abs(mostPeople(city) / Math.max(1, this.grown.population) - 1) > 0.004 || Math.abs(share - this.grown.empty) > 0.01 || this.life.rate > 0.05 !== this.grown.growing) && now > this.grown.waiting
    if (this.grown.busy || !this.growth || (!again && !enough)) return
    // The change comes back here with a place for each of them.
    if (this.settle(this.growth)) return
    this.grown.busy = true
    this.grown.waiting = now + 2500
    try {
      if (again) await Promise.all(city.placed.flatMap(modelsOf).map((n) => this.library.model(n)))
      if (this.stopped) return
      const land = city.radius !== planned.radius
      const things = again && city.placed !== planned.placed
      if (things) this.land.level(city)
      const plan = again ? planCity(city, this.land) : this.plan
      const next = this.grow(plan)
      const changed = again || next.ground.size !== this.growth.ground.size || next.buildings.length !== this.growth.buildings.length || next.sites.some((s) => !this.frames.has(siteKey(s))) || next.buildings.some((b) => !this.buildings.has(b.id))
      if (changed) await Promise.all(this.wanted(next).map((n) => this.library.model(n)))
      if (this.stopped) return
      this.grown.population = mostPeople(city)
      if (again) {
        this.plan = plan
        this.planned = city
        this.traffic = new Traffic(this.land, plan, CARS)
        this.padMemory.clear()
        this.growth = null
        this.wild = wildTrees(this.land, plan, this.settings.trees)
      }
      if (things) {
        this.replaceLand()
        this.placeThings(true)
      }
      if (changed) this.apply(next, true, things || land)
      this.leaveEmpty()
    } catch {
      // No connection just now. The next growth tries again.
      this.grown.population = 0
    } finally {
      this.grown.busy = false
    }
  }

  private replaceLand() {
    for (const m of this.lands) {
      this.scene.remove(m)
      m.geometry.dispose()
    }
    this.lands = landMeshes(this.land, woods(this.land, this.plan), this.materials.ground, 8)
    for (const m of this.lands) this.scene.add(m)
  }

  // Building something

  /** Everything the placing rules need. */
  private get ground() {
    return { city: this.city, land: this.land, plan: this.plan, growth: this.growth! }
  }

  /** Show a preview at a good place. */
  async startPlacing(kind: Kind) {
    this.stopPlacing()
    this.mark = null
    await Promise.all(modelsOf({ kind, look: this.look }).map((n) => this.library.model(n)))
    if (this.stopped || !this.growth) return
    const { x, z } = this.man.now
    const found = suggest(this.ground, kind, x, z)
    if (!found) {
      this.onPreview({ kind, placed: null, check: { ok: false, text: NOWHERE[kind] ?? 'There is no place for this here.', cost: 0, moved: 0 } })
      return
    }
    this.showPreview(kind, found.placed, found.check, found.more)
    const size = BUILDS[kind].size
    const distance = size ? 90 + Math.hypot(...size) * 1.75 : kind === 'rail' ? this.plan.radius * 2.6 : 330
    const upright = this.box.clientWidth < this.box.clientHeight
    const { turn } = this.man.now
    const middle = kind === 'rail' ? { x: 0, z: 0 } : found.placed
    // The card at the bottom hides a part of the picture, so look a little nearer.
    const near = distance * (upright ? 0.2 : 0.08)
    await this.man.fly({ x: middle.x + Math.sin(turn) * near, z: middle.z + Math.cos(turn) * near, turn, tilt: 0.78, distance: distance * (upright ? 1.25 : 1) }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 900)
  }

  /** The chosen design of the bridge that is being placed. */
  private mark: Pick<BridgeMark, 'type' | 'seed'> | null = null
  setBridge(mark: Pick<BridgeMark, 'type' | 'seed'>) {
    this.mark = mark
    const p = this.preview
    if (!p?.placed || !isAnyBridge(p.kind)) return
    const kind = p.kind === 'rail_bridge' ? p.kind : (`bridge_${mark.type}` as Kind)
    const placed = { ...p.placed, kind }
    this.showPreview(kind, placed, checkPlace(this.ground, placed), p.more)
  }

  /** A small picture of a design. */
  portrait(design: Design, long: number, half: number, rail: boolean) {
    const [w, h] = [384, 224]
    const group = this.madeOf({ id: '', build: bridgeBody(design, { long: long + 14, half, deck: BRIDGE_HEIGHT, rail }), bend: flatTurn(0, 0, 0, 0), x: 0, y: 0, z: 0, high: 0 })
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#a9cde0')
    scene.fog = new THREE.Fog('#a9cde0', long * 1.4, long * 4)
    const sun = new THREE.DirectionalLight('#fff0d8', 3.2)
    sun.position.set(-60, 90, 110)
    const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#2f7f96' }))
    const road = new THREE.Mesh(new THREE.PlaneGeometry(long + 14, half * 2).rotateX(-Math.PI / 2).translate(0, BRIDGE_HEIGHT + 0.05, 0), new THREE.MeshLambertMaterial({ color: rail ? '#8d8578' : '#4c5054' }))
    scene.add(group, sun, new THREE.HemisphereLight('#e8f2f8', '#6d8886', 2.1), water, road)
    for (const mesh of group.children) {
      mesh.castShadow = mesh.receiveShadow = false
      if (mesh instanceof THREE.Points) mesh.visible = false
    }
    const camera = new THREE.PerspectiveCamera(30, w / h, 1, 3000)
    // Low bridges are seen from near, with their piers. High ones fit into the picture.
    const low = design.type === 'beam' || (design.type === 'arch' && design.shape === 4)
    const [near, high] = low ? [0.5, 8 + long * 0.03] : design.type === 'truss' ? [0.72, 12 + long * 0.08] : design.type === 'cable' && design.curve ? [1.02, 14 + long * 0.1] : [0.78, 13 + long * 0.1]
    camera.position.set(-long * near, high, long * near * 0.98)
    camera.lookAt(low ? -long * 0.12 : 0, low ? 4 : design.type === 'truss' ? 9 : 5 + long * (design.type === 'cable' && design.curve ? 0.2 : 0.09), 0)
    const target = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType })
    const seen = this.renderer.shadowMap.autoUpdate
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.setRenderTarget(target)
    this.renderer.clear()
    this.renderer.render(scene, camera)
    const raw = new Uint16Array(w * h * 4)
    this.renderer.readRenderTargetPixels(target, 0, 0, w, h, raw)
    this.renderer.setRenderTarget(null)
    this.renderer.shadowMap.autoUpdate = seen
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const g = canvas.getContext('2d')!
    const image = g.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [from, to] = [((h - 1 - y) * w + x) * 4, (y * w + x) * 4]
        // From light to the colours of a screen
        for (let k = 0; k < 3; k++) image.data[to + k] = 255 * Math.min(1, THREE.DataUtils.fromHalfFloat(raw[from + k])) ** (1 / 2.2)
        image.data[to + 3] = 255
      }
    }
    g.putImageData(image, 0, 0)
    this.dropBody(group)
    for (const m of [water, road]) {
      m.geometry.dispose()
      m.material.dispose()
    }
    sun.dispose()
    target.dispose()
    return canvas.toDataURL('image/webp', 0.85)
  }

  turnPlacing(step: number) {
    const p = this.preview
    if (!p?.placed) return
    this.movePreview(p.placed.x, p.placed.z, p.more + step, 90)
  }

  stopPlacing() {
    this.pull = null
    if (!this.preview) return
    this.clearPreview()
    this.preview = null
    for (const f of this.frames.values()) f.group.visible = true
    this.sorted = 0
    this.shadowAt.x = 1e9
    this.onPreview(null)
  }

  private clearPreview(all = true) {
    const p = this.preview
    if (!p) return
    for (const m of [p.marks, p.others]) {
      if (!m) continue
      this.scene.remove(m)
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    }
    if (!all) return
    this.scene.remove(p.models)
    if (p.models.userData.body) return this.dropBody(p.models)
    const covers = new Set(p.models.children.map((m) => (m as THREE.Mesh).material as THREE.Material))
    covers.forEach((m) => m.dispose())
  }

  private movePreview(x: number, z: number, more: number, reach = 45) {
    const p = this.preview
    if (!p) return
    const next = settle(this.ground, p.kind, x, z, more, reach)
    if (next) this.showPreview(p.kind, next.placed, next.check, more)
  }

  private showPreview(kind: Kind, own: Placed, check: PlaceCheck, more: number) {
    const old = this.preview
    const placed = isAnyBridge(kind) && this.mark ? { ...own, bridge: { ...this.mark, name: '' } } : own
    this.clearPreview(false)
    const { land, plan } = this
    const color = check.ok ? '#3fe06a' : '#ff4632'
    const shapes: Shape[] = []
    const crossing = plan.crossings.find((c) => c.id === placed.line)
    const gap = kind === 'rail_bridge' ? plan.rail?.gaps.find((c) => c.id === placed.line) : undefined
    if (gap) shapes.push(strip(gap.a, gap.b, RAIL_HALF - 5))
    else if (kind === 'rail') {
      const path = railPath(this.city, plan, land, placed.line!)
      if (path) shapes.push(ribbon(path.points, RAIL_HALF - 3))
    } else if (crossing) shapes.push(strip(crossing.a, crossing.b, crossing.roads[0].half))
    else shapes.push(siteOutline(placed))
    const paint = (list: Shape[], ink: string, up: number) => {
      const m = new THREE.Mesh(markGeometry(land, list, up), markMaterial(ink))
      m.renderOrder = 3
      m.frustumCulled = false
      this.scene.add(m)
      return m
    }
    const marks = paint(shapes, color, crossing ? BRIDGE_HEIGHT : gap ? RAIL_BRIDGE + 0.4 : 0.6)
    // Other places where this bridge could stand.
    const free = isBridge(kind) ? plan.crossings.filter((c) => !c.built && c !== crossing).map((c) => strip(c.a, c.b, c.roads[0].half)) : gap ? plan.rail!.gaps.filter((c) => !c.built && c !== gap).map((c) => strip(c.a, c.b, RAIL_HALF - 5)) : []
    const others = free.length ? paint(free, '#ffe9a8', BRIDGE_HEIGHT) : null

    // A bridge shows its real colours. The green or red road tells whether it can stand here.
    const [body] = isAnyBridge(kind) ? bodiesOf(placed, land, plan) : []
    const pieces = piecesOf({ ...placed, look: this.look }, land)
    const same = !!old && (body ? old.models.userData.body === body.id : old.kind === kind && old.models.userData.pieces === pieces.length)
    const models = same ? old.models : body ? this.madeOf(body) : this.ghosts(pieces)
    if (body) models.userData.body = body.id
    else models.children.forEach((mesh) => {
      const piece = pieces[mesh.userData.piece]
      mesh.position.set(piece.x, piece.y, piece.z)
      mesh.rotation.y = piece.turn
      mesh.scale.set(...piece.stretch)
      const cover = (mesh as THREE.Mesh).material as THREE.MeshStandardMaterial
      cover.emissive.set(color)
      cover.color.set(color).lerp(white, 0.35).multiplyScalar(cover.userData.gain)
    })
    if (old && !same) {
      this.scene.remove(old.models)
      if (old.models.userData.body) this.dropBody(old.models)
    }
    this.scene.add(models)
    const hidden = new Set(check.away)
    for (const f of this.frames.values()) f.group.visible = !!crossing || !!gap || !shapes.some((s) => insideShape(s, f.x, f.z))
    if (!old || hidden.size || old.hidden.size) {
      this.sorted = 0
      this.shadowAt.x = 1e9
    }
    this.preview = { kind, placed, check, more, models, marks, others, hidden }
    this.onPreview({ kind, placed, check, length: crossing?.length ?? gap?.length })
  }

  /** The models of the preview. They only move and change colour while the player looks for a place. */
  private ghosts(pieces: Piece[]) {
    const models = new THREE.Group()
    models.userData.pieces = pieces.length
    const covers = new Map<THREE.Texture | null, THREE.Material>()
    pieces.forEach((piece, n) => {
      const model = this.library.get(piece.model)!
      for (const part of model.lods[0]) {
        // Steel in its own strong colour would hide the green or red.
        const map = isFrame(piece.model) ? null : part.map
        let cover = covers.get(map)
        if (!cover) {
          cover = new THREE.MeshStandardMaterial({ map, flatShading: true, roughness: 0.8, side: THREE.DoubleSide, alphaTest: part.holes ? 0.4 : 0, emissiveIntensity: 0.16 })
          cover.userData.gain = map ? model.gain : 0.8
          covers.set(map, cover)
        }
        const mesh = new THREE.Mesh(part.geometry, cover)
        mesh.receiveShadow = true
        mesh.userData.piece = n
        models.add(mesh)
      }
    })
    return models
  }

  /** Where the finger is during a pull. One step for each picture is enough. */
  private pull: { x: number; y: number } | null = null
  private grip: [number, number] = [0, 0]

  private ray(x: number, y: number) {
    const { left, top, width, height } = this.renderer.domElement.getBoundingClientRect()
    const from = this.man.camera.position
    const to = new THREE.Vector3(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2, 0.5).unproject(this.man.camera)
    return { from, way: to.sub(from).normalize() }
  }

  /** The place on the ground or water under a point of the screen. */
  private under(x: number, y: number): [number, number] | null {
    const { from, way } = this.ray(x, y)
    for (let t = 5; t < 6000; ) {
      const [px, py, pz] = [from.x + way.x * t, from.y + way.y * t, from.z + way.z * t]
      const above = py - Math.max(0, this.land.height(px, pz))
      if (above < 0.3) return [px, pz]
      t += Math.max(0.8, above * 0.6)
    }
    return null
  }

  /** The finger is on the preview when it touches its ground or its walls. */
  private holds(x: number, y: number) {
    const p = this.preview
    if (!p?.placed) return false
    const spot = this.under(x, y)
    if (!spot) return false
    const { from, way } = this.ray(x, y)
    const near = p.kind === 'rail' ? this.touchesRail(railPath(this.city, this.plan, this.land, p.placed.line!)?.points, spot) : this.touches(p.placed, from, way)
    this.grip = [p.placed.x - spot[0], p.placed.z - spot[1]]
    return near
  }

  private touchesRail = (points: [number, number][] | undefined, [x, z]: [number, number]) => !!points?.some(([a, b]) => Math.hypot(a - x, b - z) < RAIL_HALF + 4)

  private touches(p: Placed, from: THREE.Vector3, way: THREE.Vector3) {
    const kind = p.kind as Kind
    const crossing = this.plan.crossings.find((c) => c.id === p.line)
    const gap = kind === 'rail_bridge' ? this.plan.rail?.gaps.find((c) => c.id === p.line) : undefined
    if (kind === 'rail_bridge' && !gap) return false
    const shape = gap ? strip(gap.a, gap.b, RAIL_HALF - 6) : crossing ? strip(crossing.a, crossing.b, crossing.roads[0].half + 3) : siteOutline(p)
    const height = Math.max(6, ...this.bodies.filter((b) => b.body.id.startsWith(`${kind} ${p.x} ${p.z} `)).map((b) => b.body.high), ...piecesOf(p, this.land).map((q) => (q.model === 'ship' || q.model === 'plane' ? 6 : this.library.get(q.model)!.size.y * q.stretch[1] * 0.8)))
    const base = crossing || gap ? BRIDGE_HEIGHT - 6 : siteLevel(p, this.land)
    for (let t = 5; t < 4000; t += 2.5) {
      const [x, y, z] = [from.x + way.x * t, from.y + way.y * t, from.z + way.z * t]
      if (y < base - 1) return false
      if (y < base + height && insideShape(shape, x, z)) return true
    }
    return false
  }

  private tap(x: number, y: number) {
    const spot = this.under(x, y)
    if (this.preview) {
      if (spot) this.movePreview(...spot, this.preview.more)
      return
    }
    const { from, way } = this.ray(x, y)
    const found = this.city.placed.find((p) => p.kind !== 'rail' && !p.waiting && this.touches(p, from, way)) ?? (spot && this.touchesRail(this.plan.rail?.points, spot) ? this.city.placed.find((p) => p.kind === 'rail') : undefined)
    this.onChoose(found ?? null)
    const quarter = !found && spot && this.growth ? [...this.growth.ground.keys()].find((q) => insideShape(this.plan.shapes.get(q)!, ...spot)) : null
    const id = quarter ? localityOf(quarter.block) : null
    this.showArea(id === this.marked?.id ? null : id)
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
      kit.far?.start()
      kit.lods.forEach((l) => l.forEach((c) => c.start()))
    }
    const temp = new Float32Array(16)
    const hidden = this.preview?.hidden
    for (const b of this.buildings.values()) {
      if (hidden?.has(b.id)) continue
      const kit = this.kits.get(b.model)!
      // A camera inside a house sees through it.
      if (Math.hypot(b.x - eye.x, b.z - eye.z) < b.radius * (kit.height > 60 ? 0.55 : 0.8) + 4 && eye.y < b.y + kit.height + 3) continue
      if (b.born > now || !seen(b, near + kit.height)) continue
      const big = clamp(b.radius / 30, 0.45, 2.2)
      const d = away(b)
      const tints = b.model.startsWith('house') ? HOUSE_TINTS : TINTS
      const color = this.empty.has(b.id) ? EMPTY : tints[Math.floor(b.tint * 97) % tints.length]
      let matrix = b.matrix
      if (b.born && now - b.born < 2200) {
        const t = clamp((now - b.born) / 2000)
        temp.set(b.matrix)
        temp[5] *= Math.max(0.01, 1 - (1 - t) ** 3)
        matrix = temp
      }
      if (d < settings.near * big) kit.lods[0].forEach((c) => c.add(matrix, 0, 0, color))
      else if (d < settings.middle * big) kit.lods[1].forEach((c) => c.add(matrix, 0, 0, color))
      else kit.far!.add(matrix, 0, 0, color)
    }
    for (const b of [...this.pieces, ...this.cranes]) {
      if (hidden?.size && this.preview?.placed && Math.hypot(b.x - this.preview.placed.x, b.z - this.preview.placed.z) < 60 && b.model === 'tower_crane') continue
      const kit = this.kits.get(b.model)!
      if (kit.far && Math.hypot(b.x - eye.x, b.z - eye.z) < b.radius * 0.7 && eye.y < b.y + kit.height + 3) continue
      if (!seen(b, near + kit.height)) continue
      const big = clamp(b.radius / 30, 0.6, 2.2)
      const d = away(b)
      let matrix = b.matrix
      if (b.born && now - b.born < 2200) {
        temp.set(b.matrix)
        const up = Math.max(0.01, 1 - (1 - clamp((now - b.born) / 2000)) ** 3)
        temp[5] *= up
        matrix = temp
      }
      if (d < settings.near * big) kit.lods[0].forEach((c) => c.add(matrix, 0, 0, TINTS[0]))
      else if (d < settings.middle * big * (kit.far ? 1 : 1e3)) kit.lods.at(-1)!.forEach((c) => c.add(matrix, 0, 0, TINTS[0]))
      else kit.far!.add(matrix, 0, 0, TINTS[0])
    }
    for (const kit of this.kits.values()) {
      kit.far?.finish()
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

  private runTrains() {
    const { trains, beams } = this
    if (!trains || !beams) return
    trains.update(shared.time.value - this.opened)
    this.traffic.closed = trains.closed
    const eye = this.man.camera.position
    const all = this.trainKit.flat(2)
    all.forEach((c) => c.start())
    beams.start()
    const m = trains.matrices
    const dark = shared.night.value > 0.02
    const shade = new Float32Array(16)
    for (let n = 0; n < trains.count; n++) {
      const k = n * 16
      const d = Math.hypot(m[k + 12] - eye.x, m[k + 13] - eye.y, m[k + 14] - eye.z)
      this.trainKit[trains.kinds[n]][d < this.settings.near * 0.75 ? 0 : 1].forEach((c) => c.add(m, k))
      for (let i = 0; i < 16; i++) shade[i] = m[k + i] * (i < 4 ? 1.7 : i > 7 && i < 12 ? 4.2 : 1)
      this.carShade.add(shade, 0)
      if (!dark || !trains.leads[n]) continue
      // The light of the engine on the track ahead.
      for (let i = 0; i < 16; i++) shade[i] = i < 4 ? m[k + i] * 15 : i > 7 && i < 12 ? m[k + i] * 60 : m[k + i] + (i > 11 && i < 15 ? m[k + i - 4] * 34 : 0)
      shade[13] += 0.35
      beams.add(shade, 0)
    }
    all.forEach((c) => c.finish())
    beams.finish()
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
    this.runTrains()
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
    this.bridgeDots.opacity = night
    this.bridgeDots.visible = night > 0.02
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
    this.fly()
    this.raise(now)
    if (this.pull && this.preview) {
      const spot = this.under(this.pull.x, this.pull.y)
      if (spot) this.movePreview(spot[0] + this.grip[0], spot[1] + this.grip[1], this.preview.more, 24)
      this.pull = null
    }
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

  /** Names of what the player built. */
  private labels(): Label[] {
    if (this.preview) return []
    const v = new THREE.Vector3()
    const { width, height } = this.size
    const eye = this.man.camera.position
    const signs = (this.trains?.signs ?? []).map((s) => ({ ...s, far: 1500 }))
    const labels = [...signs, ...this.names()].slice(0, TAGS).map(({ text, x, y, z, far }) => {
      v.set(x, y, z).project(this.man.camera)
      const d = Math.hypot(eye.x - x, eye.z - z)
      return { text, sign: signs.some((s) => s.text === text), x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, d, shown: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 0.95 && d < far }
    })
    // The nearest names first. Two never cover each other, and small screens show only a few.
    const used: Label[] = []
    for (const l of [...labels].sort((a, b) => Number(b.sign) - Number(a.sign) || a.d - b.d)) {
      if (!l.shown) continue
      l.shown = used.length < (width < 720 ? 5 : TAGS) && !used.some((p) => Math.abs(p.x - l.x) < 100 && Math.abs(p.y - l.y) < 28)
      if (l.shown) used.push(l)
    }
    return labels
  }

  private nameList: { for: Plan; list: { text: string; x: number; y: number; z: number; far: number }[] } | null = null
  private names() {
    if (this.nameList?.for === this.plan) return this.nameList.list
    const list = this.plan.sites.map((s) => {
      const tall = Math.max(8, ...piecesOf(s.placed, this.land).map((p) => (p.model === 'ship' ? 0 : this.library.get(p.model)!.size.y)))
      return { text: BUILDS[s.kind].name, x: s.placed.x, y: siteLevel(s.placed, this.land) + Math.min(tall, 45) + 5, z: s.placed.z, far: s.kind === 'airport' || s.kind === 'port' ? 2600 : 1300 }
    })
    const named = (line: string) => this.city.placed.find((p) => p.line === line && p.bridge)?.bridge?.name
    for (const c of this.plan.crossings) if (c.built) list.push({ text: named(c.id) ?? BUILDS[c.built].name, x: c.middle[0], y: BRIDGE_HEIGHT + 20, z: c.middle[1], far: 700 })
    for (const c of this.plan.rail?.gaps ?? []) if (c.built) list.push({ text: named(c.id) ?? BUILDS.rail_bridge.name, x: c.middle[0], y: RAIL_BRIDGE + 14, z: c.middle[1], far: 700 })
    this.nameList = { for: this.plan, list }
    return list
  }

  start() {
    this.last = performance.now()
    this.opened = shared.time.value
    const loop = (now: number) => {
      if (this.stopped) return
      this.frame = requestAnimationFrame(loop)
      // A room of the government covers the city.
      if (this.paused) this.last = now
      else this.draw(now)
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
    this.clearPreview()
    for (const m of [...this.lands, this.sites, this.rail]) m?.geometry.dispose()
    for (const b of [...this.bodies, ...this.frames.values()]) this.dropBody(b.group)
    this.marked?.mesh.geometry.dispose()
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

const NOWHERE: Partial<Record<Kind, string>> = {
  port: 'A port needs the sea. This city has no coast.',
  station: 'Build a railway line first.',
  rail_bridge: 'Your railway line does not meet the river, or it has its bridge already.',
}

/** The ground of a building as a strip from its back to its front. */
const siteOutline = (p: Placed): Shape => {
  const g = groundOf(p)
  return siteShape(g.x, g.z, g.turn, g.w, g.d)
}

/** A strip along a bent line. */
function ribbon(points: [number, number][], half: number): Shape {
  const side = (n: number): [number, number] => {
    const [a, b] = [points[Math.max(0, n - 1)], points[Math.min(points.length - 1, n + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(-(b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half]
  }
  const left = points.map(([x, z], n): [number, number] => [x + side(n)[0], z + side(n)[1]])
  const right = points.map(([x, z], n): [number, number] => [x - side(n)[0], z - side(n)[1]])
  return [...left, ...right.reverse()]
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
