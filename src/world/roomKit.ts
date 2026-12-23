import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Point = [number, number]
export type Spot3 = [number, number, number]

/** How a surface looks: its picture, colour, and how many metres one picture covers. */
export interface Cover {
  map?: string
  color?: string
  metres?: number
  rough?: number
  metal?: number
  /** Shines by itself. */
  glow?: number
  bump?: number
  /** Glass: how much of it can be seen. */
  alpha?: number
  /** Throws a shadow. */
  casts?: boolean
}

/** Points on a part of a circle around the middle. Angle 0 is +x, a quarter turn is +z. */
export const arc = (r: number, from: number, to: number, pieces = 48, x = 0, z = 0): Point[] =>
  Array.from({ length: pieces + 1 }, (_, n) => from + ((to - from) * n) / pieces).map((a) => [x + Math.cos(a) * r, z + Math.sin(a) * r])
/** The walls of a room, in the order that makes "out" point away from the middle. */
export const square = (w: number, d: number): Point[] => [[w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]]

/** Pull an outline along a way on the floor: mouldings, panels, steps, desks and ceilings. out is to the right of the way. */
export function sweep(outline: Point[], way: Point[], { closed = false, smooth = true, caps = false } = {}) {
  const n = way.length
  const parts = closed ? n : n - 1
  const side = Array.from({ length: parts }, (_, i) => {
    const [a, b] = [way[i], way[(i + 1) % n]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l]
  })
  const corner = (i: number) => {
    const before = side[closed ? (i - 1 + parts) % parts : Math.max(0, i - 1)]
    const after = side[closed ? i % parts : Math.min(parts - 1, i)]
    const k = 1 + before[0] * after[0] + before[1] * after[1]
    return [(before[0] + after[0]) / k, (before[1] + after[1]) / k]
  }
  const [pos, nor, uv, index]: number[][] = [[], [], [], []]
  let far = 0
  for (let i = 0; i < parts; i++) {
    const [ends, sides] = [[i, (i + 1) % n], [corner(i), corner(i + 1)]]
    let up = 0
    for (let j = 1; j < outline.length; j++) {
      const [[d0, y0], [d1, y1]] = [outline[j - 1], outline[j]]
      const l = Math.hypot(d1 - d0, y1 - y0) || 1
      const at = pos.length / 3
      for (const e of [0, 1]) {
        const s = smooth ? sides[e] : side[i]
        for (const [d, y, v] of [[d0, y0, up], [d1, y1, up + l]]) {
          pos.push(way[ends[e]][0] + sides[e][0] * d, y, way[ends[e]][1] + sides[e][1] * d)
          nor.push((s[0] * (y1 - y0)) / l, -(d1 - d0) / l, (s[1] * (y1 - y0)) / l)
          uv.push(far + e * side[i][2], v)
        }
      }
      index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3)
      up += l
    }
    far += side[i][2]
  }
  if (caps) {
    for (const [i, s] of [[0, side[0]], [n - 1, side[parts - 1]]] as const) {
      const c = corner(i)
      const flat = outline.map(([d, y]) => new THREE.Vector2(d, y))
      const at = pos.length / 3
      for (const [d, y] of outline) {
        pos.push(way[i][0] + c[0] * d, y, way[i][1] + c[1] * d)
        nor.push(i ? -s[1] : s[1], 0, i ? s[0] : -s[0])
        uv.push(d, y)
      }
      for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) index.push(...t.map((k) => at + k))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

/** A flat piece of floor or ceiling with its picture in metres. */
export function sheet(w: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z)
  const [p, uv] = [g.attributes.position, g.attributes.uv]
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i))
  return g
}
export function round(r: number, x = 0, y = 0, z = 0) {
  const g = new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2).translate(x, y, z)
  const [p, uv] = [g.attributes.position, g.attributes.uv]
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i))
  return g
}
/** A board with rounded edges. */
export function board(w: number, h: number, d: number, x = 0, y = 0, z = 0, turn = 0) {
  const r = Math.min(w, h, d) * 0.18
  const s = new THREE.Shape([[-w / 2 + r, -h / 2 + r], [w / 2 - r, -h / 2 + r], [w / 2 - r, h / 2 - r], [-w / 2 + r, h / 2 - r]].map(([a, b]) => new THREE.Vector2(a, b)))
  return new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 2 }).translate(0, 0, -d / 2 + r).rotateY(turn).translate(x, y, z)
}
/** A block with its picture in metres on all sides. */
export function block(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z)
  const [p, n, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv]
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i), p.getZ(i))
    else uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), p.getY(i))
  }
  return g
}
/** A straight bar of steel between two points. */
export function bar(a: Spot3, b: Spot3, wide: number, deep = wide) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
  const way = to.clone().sub(from)
  const long = way.length()
  const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), way, Math.abs(way.y) > long * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0))
  return new THREE.BoxGeometry(wide, deep, long).applyMatrix4(m).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
}
/** A frame around an opening. */
export function frame(w: number, h: number, wide: number, deep: number) {
  const s = new THREE.Shape([[-w / 2 - wide, -h / 2 - wide], [w / 2 + wide, -h / 2 - wide], [w / 2 + wide, h / 2 + wide], [-w / 2 - wide, h / 2 + wide]].map(([a, b]) => new THREE.Vector2(a, b)))
  s.holes.push(new THREE.Path([[-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2]].map(([a, b]) => new THREE.Vector2(a, b))))
  return new THREE.ExtrudeGeometry(s, { depth: deep, bevelSize: wide * 0.2, bevelThickness: wide * 0.2, bevelSegments: 2 })
}

/** Paint the flag of the player's country. */
export function paintFlag(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#1f7f86'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#fff8e8'
  g.fillRect(0, h * 0.52, w, h)
  g.fillStyle = '#f0b32e'
  g.beginPath()
  g.arc(w / 2, h * 0.52, Math.min(h * 0.24, w * 0.3), Math.PI, 0)
  g.fill()
}

export interface Put {
  scale?: number | [number, number, number]
  /** Another colour for its cloth: red cloth only, or everything. */
  dye?: string
  dyeAll?: string
  /** For models without a picture. */
  cover?: Cover
  noShadow?: boolean
}

/** Collects surfaces and furniture, and turns them into few and fast objects. */
export class RoomKit {
  readonly scene = new THREE.Scene()
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  private surfaces = new Map<string, { cover: Cover; list: THREE.BufferGeometry[] }>()
  private things = new Map<string, { model: string; put: Put; list: THREE.Matrix4[] }>()
  private trash: { dispose: () => void }[] = []
  private pictures = new Map<string, Promise<THREE.Texture>>()

  private many: { mesh: THREE.InstancedMesh; all: THREE.Matrix4[]; at: THREE.Vector3[]; size: number; model: string }[] = []

  constructor(private sharp: number) {}

  keep<T extends { dispose: () => void }>(thing: T) {
    this.trash.push(thing)
    return thing
  }

  surface(cover: Cover, ...geometry: THREE.BufferGeometry[]) {
    const key = JSON.stringify(cover)
    let s = this.surfaces.get(key)
    if (!s) this.surfaces.set(key, (s = { cover, list: [] }))
    for (const g of geometry) s.list.push(g.index ? g.toNonIndexed() : g)
  }

  put(model: string, x: number, y: number, z: number, turn = 0, put: Put = {}) {
    const key = model + JSON.stringify(put)
    let t = this.things.get(key)
    if (!t) this.things.set(key, (t = { model, put, list: [] }))
    const s = put.scale ?? 1
    t.list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)))
  }

  /** Something painted: a board, a flag, a map. draw can be called again when its words change. */
  painted(w: number, h: number, pixels: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, glow = 0, waves = 0) {
    const canvas = document.createElement('canvas')
    canvas.width = pixels
    canvas.height = Math.round((pixels * h) / w)
    const g = canvas.getContext('2d')!
    draw(g, canvas.width, canvas.height)
    const map = this.keep(new THREE.CanvasTexture(canvas))
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = this.sharp
    const shape = this.keep(new THREE.PlaneGeometry(w, h, waves ? 40 : 1, waves ? 12 : 1))
    if (waves) {
      const p = shape.attributes.position
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w) * waves * 6.28 + p.getY(i) * 0.5) * 0.06 * Math.min(1, (h / 2 - p.getY(i)) / h + 0.25))
      shape.computeVertexNormals()
    }
    const material = this.keep(new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide, ...(glow && { emissiveMap: map, emissive: new THREE.Color('#ffffff'), emissiveIntensity: glow, color: '#444444' }) }))
    const mesh = new THREE.Mesh(shape, material)
    this.scene.add(mesh)
    return {
      mesh,
      redraw: (again = draw) => {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, canvas.width, canvas.height)
        again(g, canvas.width, canvas.height)
        map.needsUpdate = true
      },
    }
  }

  private picture(name: string, color: boolean) {
    let p = this.pictures.get(name)
    if (!p) {
      p = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}rooms/${name}.webp`).then((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = this.sharp
        if (color) t.colorSpace = THREE.SRGBColorSpace
        return this.keep(t)
      })
      this.pictures.set(name, p)
    }
    return p
  }

  /** Panes of glass in thin frames, drawn once. One picture is 2.5 metres. */
  private panes() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const g = canvas.getContext('2d')!
    g.fillStyle = 'rgba(214, 234, 240, 0.2)'
    g.fillRect(0, 0, 256, 256)
    g.fillStyle = 'rgba(255, 255, 255, 0.12)'
    g.beginPath()
    g.moveTo(40, 256)
    g.lineTo(150, 0)
    g.lineTo(205, 0)
    g.lineTo(95, 256)
    g.fill()
    g.fillStyle = 'rgb(56, 74, 72)'
    for (const at of [0, 128]) g.fillRect(at, 0, 5, 256)
    g.fillRect(0, 0, 256, 6)
    const t = this.keep(new THREE.CanvasTexture(canvas))
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / 2.5, 1 / 2.5)
    t.anisotropy = this.sharp
    return t
  }

  async material(c: Cover) {
    const m = this.keep(new THREE.MeshStandardMaterial({ color: c.color ?? '#ffffff', roughness: c.rough ?? 0.7, metalness: c.metal ?? 0, side: THREE.DoubleSide }))
    if (c.glow) {
      m.emissive.set(c.color ?? '#ffffff')
      m.emissiveIntensity = c.glow
    }
    if (c.alpha !== undefined) Object.assign(m, { transparent: true, opacity: c.alpha, depthWrite: false })
    if (c.map === 'panes') m.map = this.panes()
    else if (c.map) {
      const metres = c.metres ?? 1
      const own = async (name: string, color: boolean) => {
        const t = this.keep((await this.picture(name, color)).clone())
        t.repeat.set(1 / metres, 1 / metres)
        t.needsUpdate = true
        return t
      }
      ;[m.map, m.normalMap] = await Promise.all([own(c.map, true), own(`${c.map}_normal`, false)])
      m.normalScale.setScalar(c.bump ?? 0.6)
    }
    return m
  }

  /** Load everything that was used, and put it into the scene. */
  async build(progress: (part: number) => void) {
    let done = 0
    const all = this.surfaces.size + this.things.size
    const step = () => progress(++done / all)
    const files = new Map<string, ReturnType<GLTFLoader['loadAsync']>>()
    const surfaces = [...this.surfaces.values()].map(async ({ cover, list }) => {
      const material = await this.material(cover)
      for (const g of list) for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
      const mesh = new THREE.Mesh(this.keep(mergeGeometries(list)!), material)
      list.forEach((g) => g.dispose())
      mesh.receiveShadow = true
      mesh.castShadow = !!cover.casts
      if (cover.alpha !== undefined) mesh.renderOrder = 2
      this.scene.add(mesh)
      step()
    })
    const things = [...this.things.values()].map(async ({ model, put, list }) => {
      if (!files.has(model)) files.set(model, this.loader.loadAsync(`${import.meta.env.BASE_URL}${model.includes('/') ? model : `rooms/${model}`}.glb`))
      const { scene } = await files.get(model)!
      scene.updateMatrixWorld(true)
      const cover = put.cover ? await this.material(put.cover) : null
      const meshes: THREE.Mesh[] = []
      scene.traverse((o) => o instanceof THREE.Mesh && meshes.push(o))
      // Buildings of the city come in two kinds of detail. From a window the simple one is enough.
      const simple = meshes.filter((o) => /_lod1/.test(o.name + o.parent?.name))
      if (model.includes('/') && simple.length) meshes.splice(0, meshes.length, ...simple)
      for (const o of meshes) {
        const own = this.keep(o.material as THREE.MeshStandardMaterial)
        for (const t of [own.map, own.normalMap, own.roughnessMap]) {
          if (!t) continue
          t.anisotropy = this.sharp
          this.keep(t)
        }
        let material = cover ?? own
        if (cover?.map && !o.geometry.attributes.uv) metreMap(o)
        if (put.dye || put.dyeAll) material = this.keep(dyed(own, put.dye ?? put.dyeAll!, !!put.dyeAll))
        const many = new THREE.InstancedMesh(this.keep(o.geometry), material, list.length)
        list.forEach((m, n) => many.setMatrixAt(n, new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld)))
        many.castShadow = !put.noShadow
        many.receiveShadow = true
        many.frustumCulled = false
        this.scene.add(many)
        const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).length() / 2
        this.many.push({ mesh: many, model, size, at: list.map((m) => new THREE.Vector3().setFromMatrixPosition(m)), all: list.map((_, n) => new THREE.Matrix4().fromArray(many.instanceMatrix.array, n * 16)) })
      }
      step()
    })
    await Promise.all([...surfaces, ...things])
  }

  /** Draw only the things that can be seen from here. */
  only(seen: (at: THREE.Vector3, size: number, model: string) => boolean) {
    for (const { mesh, all, at, size, model } of this.many) {
      let n = 0
      at.forEach((p, i) => seen(p, size, model) && mesh.setMatrixAt(n++, all[i]))
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  dispose() {
    this.trash.forEach((t) => t.dispose())
    this.trash = []
  }
}

/** Give a plain model a picture in metres, seen from the side. */
function metreMap(o: THREE.Mesh) {
  const p = o.geometry.attributes.position
  const uv = new Float32Array(p.count * 2)
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)
    uv.set([v.x + v.z * 0.7, v.y], i * 2)
  }
  o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

/** The same furniture with cloth or leather of another colour. Wood keeps its own. */
function dyed(from: THREE.MeshStandardMaterial, color: string, all: boolean) {
  const m = from.clone()
  const dye = { value: new THREE.Color(color) }
  m.onBeforeCompile = (s) => {
    s.uniforms.dye = dye
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 dye;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      { vec3 c = diffuseColor.rgb;
        float light = dot(c, vec3(0.3, 0.6, 0.1));
        float cloth = ${all ? 'smoothstep(0.75, 0.4, (c.r - c.b) / max(c.r, 0.001))' : 'smoothstep(0.62, 0.8, (c.r - max(c.g, c.b)) / max(c.r, 0.001))'};
        diffuseColor.rgb = mix(c, dye * (0.35 + light * ${all ? '6.0' : '9.0'}), cloth); }`,
    )
  }
  m.customProgramCacheKey = () => `dye${all}`
  return m
}
