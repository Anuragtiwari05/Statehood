// Turns downloaded models into small game models: real size in metres, standing on y = 0 around the middle,
// one mesh for each level of detail, small WebP textures and compressed geometry.
//   node tools/build-models.mjs <folder with the downloaded .glb files> [name ...]
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, meshopt, metalRough, prune, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [, , from, ...only] = process.argv
const out = 'public/models'

// pictures: keep only this many of the largest textures, everything else gets one plain colour. without: parts to leave out.
// scale: to metres. lods: share of the triangles kept at each level. flat: walls need no stored normals.
const building = { flat: true, lods: [1, 0.3], texture: 1024 }
const house = { flat: true, lods: [1, 0.35], texture: 512 }
// Built by the player. stretch: metres along x, y and z for one unit of the source. Lengths run along x, fronts look at +z.
const landmark = { flat: true, lods: [1, 0.3], texture: 1024 }
const steel = { bake: true, texture: 512 }
const tree = { lods: [0.5, 0.15], texture: 512, leaves: true }
const LIST = {
  ...Object.fromEntries(
    ['office_a', 'office_b', 'office_c', 'office_d', 'office_e', 'office_f', 'office_wedge', 'glass_low', 'glass_tower_b', 'glass_tower_c', 'apt_high_a', 'apt_high_b', 'apt_high_c', 'apt_low_a', 'apt_low_b', 'apt_low_c'].map((n) => [n, { ...building, scale: 0.01 }]),
  ),
  house_a: { ...house, scale: 0.03, bake: true },
  house_b: { ...house, scale: 1 },
  house_c: { ...house, scale: 0.001, bake: true, roof: [0.16, 0.075, 0.05], roofFrom: 2500 },
  gov_parliament: { ...landmark, scale: 0.72 },
  gov_bank: { ...landmark, scale: 0.0062 },
  gov_court: { ...landmark, scale: 2 },
  gov_office: { ...landmark, scale: 0.0095 },
  gov_finance: { ...landmark, scale: 1, lods: [0.35, 0.08] },
  gov_revenue: { ...landmark, scale: 0.0085 },
  gov_defence: { ...landmark, scale: 0.0041 },
  station: { ...landmark, scale: 1, align: 0 },
  terminal: { scale: 3, align: 0, bake: true, lods: [1, 0.4] },
  atc_tower: { ...landmark, scale: 0.7, texture: 512 },
  hangar: { ...landmark, scale: 0.62, texture: 512, lods: [0.6, 0.15] },
  plane: { scale: 1.8, bake: true, lods: [1, 0.3] },
  crane_sts: { ...steel, scale: 3.4, lods: [0.06, 0.02] },
  crane_portal: { ...steel, scale: 4.2, lods: [0.5, 0.12] },
  containers: { ...landmark, scale: 0.17, texture: 512, lods: [1, 0.6] },
  ship: { ...steel, scale: 0.92, lods: [0.3, 0.06] },
  warehouse: { ...landmark, scale: 2.4, texture: 512, lods: [1, 0.5] },
  hospital: { ...landmark, scale: 2.5, pictures: 0, without: /^(Cube\.00[123]|Cylinder\.00\d|Plane(\.00\d)?)$/, lods: [0.5, 0.2] },
  school: { ...landmark, scale: 27, pictures: 3, lods: [0.6, 0.36] },
  police: { ...landmark, scale: 0.026, pictures: 4, lods: [1, 0.7] },
  powerhouse: { ...landmark, scale: 1.25, lods: [0.5, 0.12] },
  waterworks: { ...landmark, scale: 3.7, pictures: 3, texture: 512, without: /Fence|Ladder|Rail|rail/, lods: [0.6, 0.15] },
  water_tower: { ...landmark, scale: 15, texture: 512, lods: [0.8, 0.2] },
  factory: { ...landmark, scale: 1.3, pictures: 5 },
  garbage_truck: { ...landmark, scale: 0.0105, texture: 512, lods: [1, 0.25] },
  tower_crane: { ...steel, scale: 1, lods: [0.3, 0.06] },
  gov_gothic: { ...landmark, scale: 1.5 },
  clock_tower: { ...landmark, scale: 5.9, texture: 512, lods: [1, 0.5] },
  barracks: { ...landmark, scale: 0.0124, texture: 512, lods: [1, 0.6] },
  army_truck: { ...landmark, scale: 0.0103, texture: 512, lods: [0.3, 0.08] },
  tank: { ...landmark, scale: 2.6, without: /Base|Grass/, texture: 512, lods: [0.07, 0.015] },
  loco: { scale: 1.2, vehicle: true, flat: true, pictures: 1, texture: 1024, lods: [0.03, 0.006] },
  coach: { scale: 1.6, vehicle: true, flat: true, pictures: 1, texture: 1024, lods: [0.05, 0.016] },
  bridge_beam: { ...landmark, scale: 0.01, align: 0, texture: 512, lods: [1, 0.6] },
  bridge_arch: { ...landmark, scale: 0.01, lods: [1, 0.5] },
  bridge_truss: { ...steel, scale: 1, align: 0, lods: [0.2, 0.05] },
  bridge_cable: { ...steel, scale: 1, lods: [0.05, 0.015] },
  bridge_susp: { ...steel, scale: 100, lods: [0.12, 0.03] },
  oak: { ...tree, scale: 1.5 },
  maple: { ...tree, scale: 1.1 },
  pine: { ...tree, scale: 3 },
  birch: { ...tree, scale: 2.2 },
  spruce: { ...tree, scale: 2.2 },
  fir: { ...tree, scale: 3.2 },
  street_light: { scale: 0.022, lods: [1, 0.25], bake: true },
  cars: { scale: 1, lods: [0.12, 0.02], bake: true, split: true, calm: 0.4, skip: [3, 4], turn: [0, 1, 2] },
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
mkdirSync(out, { recursive: true })

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

async function pixels(texture) {
  if (!texture) return null
  const { data, info } = await sharp(texture.getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, w: info.width, h: info.height }
}

/** All triangles of the model as plain lists, one group for each texture that has to be kept. */
async function collect(doc, spec) {
  const groups = new Map()
  const images = new Map()
  const kept = spec.pictures === undefined ? null : await largest(doc, spec.pictures)
  const colors = []
  const inks = new Map()
  /** The place of a plain colour in the small colour sheet. */
  const ink = async (material) => {
    if (!inks.has(material)) {
      const factor = material?.getBaseColorFactor() ?? [0.8, 0.8, 0.8, 1]
      const picture = material?.getBaseColorTexture()
      const mean = picture ? (await sharp(picture.getImage()).stats()).channels.map((c) => toLinear(c.mean / 255)) : [1, 1, 1]
      inks.set(material, colors.push([0, 1, 2].map((k) => factor[k] * (mean[k] ?? mean[0]))) - 1)
    }
    return inks.get(material)
  }
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh || spec.without?.test(node.getName()) || spec.without?.test(node.getParentNode()?.getName() ?? '')) continue
    const m = node.getWorldMatrix()
    const flip = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue
      const material = prim.getMaterial()
      const texture = material?.getBaseColorTexture() ?? null
      if (texture && !images.has(texture)) images.set(texture, await pixels(texture))
      const image = images.get(texture)
      const flat = kept && !kept.has(material)
      const spot = flat ? await ink(material) : 0
      const key = spec.bake ? 'baked' : flat ? 'colors' : (material ?? 'none')
      if (!groups.has(key)) groups.set(key, { colors: flat ? colors : null, material, pos: [], uv: [], color: [], normal: [], index: [] })
      const g = groups.get(key)
      const [P, U, N, I] = [prim.getAttribute('POSITION'), prim.getAttribute('TEXCOORD_0'), prim.getAttribute('NORMAL'), prim.getIndices()]
      const base = g.pos.length / 3
      const factor = material?.getBaseColorFactor() ?? [0.8, 0.8, 0.8, 1]
      const glass = factor[3] < 0.9 || /glass/i.test(material?.getName() ?? '')
      for (let i = 0; i < P.getCount(); i++) {
        const [x, y, z] = P.getElement(i, [])
        g.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14])
        const uv = U ? U.getElement(i, []) : [0, 0]
        g.uv.push(...(flat ? [(spot + 0.5) / 32, 0.5] : uv))
        const n = N ? N.getElement(i, []) : [0, 1, 0]
        const q = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]
        const l = Math.hypot(...q) || 1
        g.normal.push(...q.map((v) => v / l))
        if (spec.bake) {
          let c = factor.slice(0, 3)
          if (image) {
            const wrap = (v) => ((v % 1) + 1) % 1
            // The middle of a small area, so one odd dot does not colour a whole wall.
            const sum = [0, 0, 0]
            let count = 0
            for (let a = -2; a <= 2; a++) {
              for (let b = -2; b <= 2; b++) {
                const k = (Math.floor(wrap(uv[1] + b * 0.012) * image.h) * image.w + Math.floor(wrap(uv[0] + a * 0.012) * image.w)) * 4
                for (let t = 0; t < 3; t++) sum[t] += toLinear(image.data[k + t] / 255)
                count++
              }
            }
            c = c.map((v, t) => (v * sum[t]) / count)
          }
          if (glass) c = [0.025, 0.035, 0.045]
          else if (spec.roof && q[1] / l > 0.35 && q[1] / l < 0.985 && g.pos.at(-2) > spec.roofFrom) c = spec.roof
          if (spec.calm) {
            const grey = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1
            c = c.map((v) => v + (grey - v) * spec.calm)
          }
          g.color.push(...c)
        }
      }
      const order = I ? Array.from(I.getArray()) : Array.from({ length: P.getCount() }, (_, i) => i)
      for (let i = 0; i < order.length; i += 3) g.index.push(...(flip ? [order[i], order[i + 2], order[i + 1]] : [order[i], order[i + 1], order[i + 2]]).map((v) => v + base))
    }
  }
  return [...groups.values()]
}

/** The materials with a picture that cover the most ground. */
async function largest(doc, count) {
  const area = new Map()
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getWorldMatrix()
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      const material = prim.getMaterial()
      if (!material?.getBaseColorTexture()) continue
      const [P, I] = [prim.getAttribute('POSITION'), prim.getIndices()]
      const at = (i) => {
        const [x, y, z] = P.getElement(I ? I.getScalar(i) : i, [])
        return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]
      }
      let sum = 0
      for (let i = 0; i < (I ?? P).getCount(); i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
        const [u, v] = [b.map((n, k) => n - a[k]), c.map((n, k) => n - a[k])]
        sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
      }
      area.set(material, (area.get(material) ?? 0) + sum)
    }
  }
  return new Set([...area].sort((a, b) => b[1] - a[1]).slice(0, count).map(([k]) => k))
}

/** A small picture with one square for each plain colour. */
async function colorSheet(colors) {
  const data = Buffer.alloc(32 * 32 * 32 * 3)
  const toByte = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
  for (let y = 0; y < 32; y++) for (let x = 0; x < 1024; x++) (colors[x >> 5] ?? [0.5, 0.5, 0.5]).forEach((v, k) => (data[(y * 1024 + x) * 3 + k] = toByte(v)))
  return sharp(data, { raw: { width: 1024, height: 32, channels: 3 } }).png().toBuffer()
}

/** Separate objects standing apart from each other, such as the cars of a pack. */
function splitUp(group) {
  const parent = new Int32Array(group.pos.length / 3).map((_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const seen = new Map()
  for (let i = 0; i < parent.length; i++) {
    const cell = [group.pos[i * 3], group.pos[i * 3 + 2]].map((v) => Math.round(v / 0.35))
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const other = seen.get(`${cell[0] + a},${cell[1] + b}`)
      if (other !== undefined) parent[find(i)] = find(other)
    }
    seen.set(cell.join(), i)
  }
  const parts = new Map()
  for (let i = 0; i < group.index.length; i += 3) {
    const k = find(group.index[i])
    if (!parts.has(k)) parts.set(k, [])
    parts.get(k).push(group.index[i], group.index[i + 1], group.index[i + 2])
  }
  return [...parts.values()].filter((p) => p.length > 1500).map((index) => straighten({ ...group, index }))
}

/** Turn a building so that its long side runs along x. more turns it around after that. */
function align(groups, more) {
  const points = groups.flatMap((g) => [...new Set(g.index)].map((i) => [g.pos[i * 3], g.pos[i * 3 + 2]]))
  let best = { area: Infinity, a: 0 }
  for (let a = 0; a < Math.PI; a += Math.PI / 720) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [px, pz] of points) {
      const [x, z] = [px * c + pz * s, pz * c - px * s]
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z)
    }
    if (x1 - x0 >= z1 - z0 && (x1 - x0) * (z1 - z0) < best.area) best = { area: (x1 - x0) * (z1 - z0), a }
  }
  const [c, s] = [Math.cos(best.a + more), Math.sin(best.a + more)]
  const turn = (list) => {
    const out = list.slice()
    for (let i = 0; i < list.length; i += 3) {
      out[i] = list[i] * c + list[i + 2] * s
      out[i + 2] = list[i + 2] * c - list[i] * s
    }
    return out
  }
  return groups.map((g) => ({ ...g, pos: turn(g.pos), normal: turn(g.normal) }))
}

/** Turn a car so that its length runs along z. */
function straighten(group, more = 0) {
  const used = [...new Set(group.index)]
  let best = { area: Infinity, a: more }
  for (let a = 0; !more && a < Math.PI; a += Math.PI / 360) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const i of used) {
      const x = group.pos[i * 3] * c + group.pos[i * 3 + 2] * s
      const z = group.pos[i * 3 + 2] * c - group.pos[i * 3] * s
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z)
    }
    if (z1 - z0 > x1 - x0 && (x1 - x0) * (z1 - z0) < best.area) best = { area: (x1 - x0) * (z1 - z0), a }
  }
  const [c, s] = [Math.cos(best.a), Math.sin(best.a)]
  const turn = (list) => {
    const out = list.slice()
    for (const i of used) {
      out[i * 3] = list[i * 3] * c + list[i * 3 + 2] * s
      out[i * 3 + 2] = list[i * 3 + 2] * c - list[i * 3] * s
    }
    return out
  }
  return { ...group, pos: turn(group.pos), normal: turn(group.normal) }
}

/** Join equal points, then remove triangles while keeping the outline. */
function lod(group, share, spec) {
  const stride = 3 + (spec.bake ? 3 : 2) + (spec.flat ? 0 : 3)
  const map = new Map()
  const data = []
  const index = []
  for (const i of group.index) {
    const v = [group.pos[i * 3], group.pos[i * 3 + 1], group.pos[i * 3 + 2]]
    if (spec.bake) v.push(...group.color.slice(i * 3, i * 3 + 3))
    else v.push(group.uv[i * 2], group.uv[i * 2 + 1])
    if (!spec.flat) v.push(...group.normal.slice(i * 3, i * 3 + 3))
    const key = v.map((n, k) => Math.round(n * (k < 3 ? 400 : k < (spec.bake ? 6 : 5) ? 1000 : 6))).join()
    let at = map.get(key)
    if (at === undefined) {
      at = data.length / stride
      map.set(key, at)
      data.push(...v)
    }
    index.push(at)
  }
  let result = new Uint32Array(index)
  const all = new Float32Array(data)
  if (share < 1) {
    const target = Math.min(index.length, Math.max(36, Math.floor((index.length / 3) * share) * 3))
    const pos = new Float32Array((all.length / stride) * 3)
    const extra = new Float32Array((all.length / stride) * (stride - 3))
    for (let i = 0; i < all.length / stride; i++) {
      pos.set(all.subarray(i * stride, i * stride + 3), i * 3)
      extra.set(all.subarray(i * stride + 3, (i + 1) * stride), i * (stride - 3))
    }
    const weights = Array.from({ length: stride - 3 }, (_, k) => (k < (spec.bake ? 3 : 2) ? (spec.bake ? 0.6 : 0.8) : 0.15))
    if (spec.leaves) {
      // Leaves are loose cards. Keep some of them and make those bigger.
      return leafCards(all, stride, result, share)
    }
    const flags = spec.trunk || spec.vehicle ? ['Permissive', 'Prune'] : spec.flat || spec.bake ? ['Permissive'] : []
    ;[result] = MeshoptSimplifier.simplifyWithAttributes(result, pos, 3, extra, stride - 3, weights, null, target, spec.vehicle ? (share < 0.02 ? 0.05 : 0.012) : spec.trunk ? 0.06 : share < 0.15 ? 0.12 : 0.03, flags)
    if (result.length > target * 1.6 && (spec.bake || (spec.vehicle && group.colors))) [result] = MeshoptSimplifier.simplifySloppy(result, pos, 3, null, target, 0.2)
  }
  return { data: all, stride, index: result }
}

function leafCards(all, stride, index, share) {
  const parent = new Int32Array(all.length / stride).map((_, i) => i)
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let i = 0; i < index.length; i += 3) {
    parent[find(index[i])] = find(index[i + 1])
    parent[find(index[i + 1])] = find(index[i + 2])
  }
  const cards = new Map()
  for (let i = 0; i < index.length; i += 3) {
    const k = find(index[i])
    if (!cards.has(k)) cards.set(k, [])
    cards.get(k).push(index[i], index[i + 1], index[i + 2])
  }
  const list = [...cards.values()]
  const data = new Float32Array(all)
  const keep = []
  const grow = 1.25 * (1 / share) ** 0.5
  list.forEach((card, n) => {
    if (((n * 0.61803398875) % 1) > share) return
    const points = [...new Set(card)]
    const mid = [0, 1, 2].map((k) => points.reduce((s, p) => s + all[p * stride + k], 0) / points.length)
    for (const p of points) for (let k = 0; k < 3; k++) data[p * stride + k] = mid[k] + (all[p * stride + k] - mid[k]) * grow
    keep.push(...card)
  })
  return { data, stride, index: new Uint32Array(keep) }
}

async function convert(name) {
  const spec = LIST[name]
  const source = await io.read(`${from}/${name}.glb`)
  await source.transform(dequantize(), metalRough())
  let groups = await collect(source, spec)
  if (spec.split) groups = splitUp(groups[0]).map((g, i) => (spec.turn.includes(i) ? straighten(g, Math.PI) : g)).filter((_, i) => !spec.skip.includes(i))
  if (spec.align !== undefined) groups = align(groups, spec.align)
  const doc = new Document()
  const buffer = doc.createBuffer()
  const scene = doc.createScene()
  const place = (set) => {
    const lo = [Infinity, Infinity, Infinity]
    const hi = [-Infinity, -Infinity, -Infinity]
    for (const g of set) for (const i of g.index) for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], g.pos[i * 3 + k])
      hi[k] = Math.max(hi[k], g.pos[i * 3 + k])
    }
    return { mid: [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2], size: hi.map((v, k) => (v - lo[k]) * spec.scale) }
  }
  const materials = new Map()
  for (const g of groups) if (g.colors) materials.set(g, doc.createMaterial('colors').setRoughnessFactor(0.8).setMetallicFactor(0).setBaseColorTexture(doc.createTexture('colors').setImage(await colorSheet(g.colors)).setMimeType('image/png')))
  const material = (g) => {
    const key = spec.bake ? 'baked' : g.colors ? g : g.material
    if (!materials.has(key)) {
      const m = doc.createMaterial(spec.bake ? 'baked' : g.material.getName()).setRoughnessFactor(0.8).setMetallicFactor(0)
      const t = spec.bake ? null : g.material.getBaseColorTexture()
      if (t) m.setBaseColorTexture(doc.createTexture(name).setImage(t.getImage()).setMimeType(t.getMimeType()))
      if (spec.leaves && g.material.getAlphaMode() !== 'OPAQUE') m.setName('leaves').setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true)
      materials.set(key, m)
    }
    return materials.get(key)
  }
  const report = []
  const sets = spec.split ? groups.map((g) => [g]) : [groups]
  sets.forEach((set, s) => {
    const { mid, size } = place(set)
    report.push(size.map((v) => v.toFixed(1)).join(' x '))
    spec.lods.forEach((share, level) => {
      const mesh = doc.createMesh(`${sets.length > 1 ? s : 0}_lod${level}`)
      let tris = 0
      for (const g of set) {
        const trunk = spec.leaves && !(g.material?.getAlphaMode() !== 'OPAQUE')
        const { data, stride, index } = lod(g, trunk ? Math.min(1, share * 1.2) : share, trunk ? { ...spec, leaves: false, trunk: true } : spec)
        if (!index.length) continue
        tris += index.length / 3
        const used = new Map()
        const order = index.map((i) => (used.has(i) ? used.get(i) : (used.set(i, used.size), used.size - 1)))
        const n = used.size
        const attribute = (size, at, change = (v) => v) => {
          const a = new Float32Array(n * size)
          for (const [i, j] of used) for (let k = 0; k < size; k++) a[j * size + k] = change(data[i * stride + at + k], k)
          return a
        }
        const add = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
        const prim = doc.createPrimitive().setMaterial(material(g)).setIndices(add('SCALAR', n > 65535 ? order : new Uint16Array(order)))
        prim.setAttribute('POSITION', add('VEC3', attribute(3, 0, (v, k) => (v - mid[k]) * spec.scale)))
        if (spec.bake) prim.setAttribute('COLOR_0', add('VEC3', attribute(3, 3)))
        else prim.setAttribute('TEXCOORD_0', add('VEC2', attribute(2, 3)))
        if (!spec.flat) prim.setAttribute('NORMAL', add('VEC3', attribute(3, stride - 3)))
        mesh.addPrimitive(prim)
      }
      report.push(tris)
      scene.addChild(doc.createNode(mesh.getName()).setMesh(mesh))
    })
  })
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [spec.texture ?? 512, spec.texture ?? 512], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeTexcoord: 14 }),
  )
  await io.write(`${out}/${name}.glb`, doc)
  console.log(name.padEnd(14), report.join('  '), ` ${Math.round(statSync(`${out}/${name}.glb`).size / 1024)} kB`)
}

for (const name of only.length ? only : Object.keys(LIST)) {
  if (existsSync(`${from}/${name}.glb`)) await convert(name).catch((e) => console.log(name, 'FAILED', e.stack.split('\n').slice(0, 3).join(' | ')))
  else console.log(name, 'is missing from', from)
}
