import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export interface Part {
  geometry: THREE.BufferGeometry
  leaves: boolean
  /** Its picture has holes, as in railings and battlements. */
  holes: boolean
  /** Coloured from the small sheet of plain colours. */
  plain: boolean
  map: THREE.Texture | null
}

export interface Model {
  name: string
  /** Detailed first, then simpler. */
  lods: Part[][]
  size: THREE.Vector3
  /** Some photos of buildings are dark. Their colours are multiplied with this. */
  gain: number
}

const HOLES = new Set(['station', 'gov_office', 'gov_bank'])

/** Loads models and pictures once, and can throw all of them away again. */
export class Library {
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  private models = new Map<string, Promise<Model>>()
  private ready = new Map<string, Model>()
  private trash: { dispose: () => void }[] = []

  constructor(
    private sharp: number,
    private largest: number,
  ) {}

  keep<T extends { dispose: () => void }>(thing: T) {
    this.trash.push(thing)
    return thing
  }

  async picture(name: string, color = true) {
    const file = await fetch(`${import.meta.env.BASE_URL}textures/${name}.webp`)
    if (!file.ok) throw new Error(`${name} did not load`)
    // Unpacked beside the game, so that nothing stands still.
    const image = await createImageBitmap(await file.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    const t = this.keep(new THREE.Texture(image))
    t.flipY = false
    t.needsUpdate = true
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = this.sharp
    if (color) t.colorSpace = THREE.SRGBColorSpace
    return t
  }

  async light(name: string) {
    const raw = await (await fetch(`${import.meta.env.BASE_URL}textures/light_${name}.bin`)).arrayBuffer()
    const rgb = new Float32Array(raw)
    const data = new Float32Array((rgb.length / 3) * 4)
    for (let i = 0; i < rgb.length / 3; i++) data.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 1], i * 4)
    const t = this.keep(new THREE.DataTexture(data, 128, 64, THREE.RGBAFormat, THREE.FloatType))
    t.flipY = false
    t.needsUpdate = true
    return t
  }

  has = (name: string) => this.ready.has(name)
  get = (name: string) => this.ready.get(name)

  /** name may point to one object of a file, as in "cars:3". */
  model(name: string): Promise<Model> {
    let found = this.models.get(name)
    if (!found) {
      found = this.read(name).then((m) => {
        this.ready.set(name, m)
        return m
      })
      this.models.set(name, found)
    }
    return found
  }

  private files = new Map<string, ReturnType<GLTFLoader['loadAsync']>>()

  private async read(name: string): Promise<Model> {
    const [file, part = '0'] = name.split(':')
    if (!this.files.has(file)) this.files.set(file, this.loader.loadAsync(`${import.meta.env.BASE_URL}models/${file}.glb`))
    const { scene } = await this.files.get(file)!
    scene.updateMatrixWorld(true)
    const lods: Part[][] = []
    scene.traverse((o) => {
      const node = o.name.match(/^(\d+)_lod(\d+)/) ? o : o.parent
      const match = node?.name.match(/^(\d+)_lod(\d+)/)
      if (!(o instanceof THREE.Mesh) || !match || match[1] !== part) return
      const material = o.material as THREE.MeshStandardMaterial
      const map = material.map
      if (map) {
        map.anisotropy = this.sharp
        this.shrink(map)
      }
      const geometry = this.keep(plain(o.geometry as THREE.BufferGeometry, o.matrixWorld))
      ;(lods[Number(match[2])] ??= []).push({ geometry, leaves: material.name === 'leaves', holes: HOLES.has(file), plain: material.name === 'colors', map })
      this.trash.push(o.geometry, material)
      if (map) this.trash.push(map)
    })
    const box = new THREE.Box3()
    for (const p of lods[0]) box.union(p.geometry.boundingBox!)
    const map = lods[0].find((p) => p.map && !p.leaves)?.map
    return { name, lods, size: box.getSize(new THREE.Vector3()), gain: map ? gainOf(map.image as CanvasImageSource) : 1 }
  }

  /** Smaller pictures for weak devices. */
  private shrink(map: THREE.Texture) {
    const image = map.image as ImageBitmap
    if (!image || image.width <= this.largest) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = this.largest
    canvas.getContext('2d')!.drawImage(image, 0, 0, this.largest, this.largest)
    image.close?.()
    map.image = canvas
    map.needsUpdate = true
  }

  dispose() {
    this.trash.forEach((t) => t.dispose())
    this.trash = []
    this.models.clear()
    this.ready.clear()
    this.files.clear()
  }
}

function gainOf(image: CanvasImageSource) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 24
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.drawImage(image, 0, 0, 24, 24)
  const { data } = g.getImageData(0, 0, 24, 24)
  let sum = 0
  for (let i = 0; i < data.length; i += 4) sum += ((data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1) / 255) ** 2.2
  return Math.min(3.2, Math.max(1.25, 0.34 / (sum / 576)))
}

/** Unpack the compressed numbers and put every point where it belongs. */
export function plain(from: THREE.BufferGeometry, matrix: THREE.Matrix4) {
  const g = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(from.attributes)) {
    const size = name === 'color' ? 3 : a.itemSize
    const out = new Float32Array(a.count * size)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k)
    g.setAttribute(name, new THREE.BufferAttribute(out, size))
  }
  if (from.index) g.setIndex(from.index.clone())
  g.applyMatrix4(matrix)
  g.computeBoundingBox()
  return g
}
