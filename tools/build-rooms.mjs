// Turns downloaded furniture into small models for the rooms of the government, and pictures of wood, stone and cloth
// into small textures. Models stand on y = 0 around their middle, in metres, and look at +z.
//   node tools/build-rooms.mjs <folder with .glb files> <folder with Poly Haven models> <folder with pictures> [name ...]
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { getBounds, Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, dequantize, flatten, join, meshopt, metalRough, palette, prune, simplify, textureCompress, unpartition, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [, , from, haven, pictures, ...only] = process.argv
const out = 'public/rooms'
mkdirSync(out, { recursive: true })

// file: another name of its file. without: material that nobody sees. scale: to metres. tris: most triangles. turn: quarter turns to the left. texture: size of its pictures. hang: its top is at y = 0.
const LIST = {
  seat: { tris: 1500, texture: 512 },
  pew: { tris: 2400, turn: 0, texture: 512 },
  throne: { tris: 3500, texture: 512 },
  judgechair: { scale: 1.28, tris: 3000, texture: 256 },
  column_a: { scale: 0.01366, tris: 3600, bare: true },
  desk_a: { tris: 5000, texture: 512 },
  desk_b: { turn: 1, tris: 3700, texture: 1024 },
  rostrum: { tris: 600, texture: 512 },
  lectern: { tris: 400, bare: true },
  phone: { scale: 0.0008, tris: 3200, texture: 256 },
  globe_b: { scale: 1.5, tris: 6000, texture: 512 },
  banklamp: { tris: 2686, texture: 256 },
  curtains: { scale: 0.0019, tris: 4500, texture: 512 },
  radio: { scale: 0.006, tris: 4000, texture: 512 },
  redphone: { scale: 0.009, tris: 1800, texture: 256 },
  typewriter: { scale: 0.0085, tris: 5000, texture: 256 },
  vault: { tris: 9000, texture: 1024 },
  gavel: { scale: 0.22, tris: 2500, texture: 256 },
  cabinet: { scale: 1.35, tris: 1400, texture: 512 },
  carpet_a: { tris: 700, texture: 1024, plain: true },
  table6: { tris: 640, texture: 1024 },
  ArmChair_01: {}, Sofa_01: {}, sofa_02: { tris: 1700 }, Chandelier_01: { hang: true, scale: 1.7, tris: 9000 }, Chandelier_03: { hang: true, scale: 2, tris: 11000 },
  fancy_picture_frame_01: { scale: 2.6, texture: 512 }, fancy_picture_frame_02: { scale: 2, tris: 6000, texture: 512 },
  marble_bust_01: { scale: 1.3, tris: 5000 }, horse_statue_01: { scale: 2.4, tris: 5000 }, vintage_grandfather_clock_01: {}, wooden_bookshelf_worn: { scale: 1.2, tris: 3000, texture: 256 },
  book_encyclopedia_set_01: { tris: 3000, texture: 512 }, ClassicConsole_01: {}, metal_office_desk: { tris: 3000 }, modern_ceiling_lamp_01: { hang: true, tris: 1500, texture: 256 },
  television_02: { scale: 1.6 }, vintage_radio_transceiver: { scale: 1.5, tris: 9000 }, brass_vase_01: { tris: 2500, texture: 256 }, mantel_clock_01: { scale: 1.4, tris: 4000, texture: 256 },
  vintage_cabinet_01: { tris: 8000, texture: 512 }, vintage_wooden_drawer_01: { texture: 512 }, CoffeeTable_01: { tris: 5000 }, classic_laptop: { tris: 3000, texture: 256 },
  // The railway station.
  stbench: { scale: 0.001, tris: 1200, texture: 256 }, hallbench: { scale: 1.6e-6, turn: 1, tris: 900, texture: 512 },
  drinks: { texture: 512 }, snacks: { scale: 0.0095, tris: 3500, texture: 512, colors: true }, gates: { scale: 0.01, tris: 2500, texture: 512 }, atm: { scale: 0.85, tris: 2000, texture: 512 },
  diner: { tris: 6000, texture: 1024 }, till: { scale: 0.1, tris: 1500, texture: 256 }, shelf: { tris: 1800, texture: 512 },
  infokiosk: { scale: 0.085, texture: 512, colors: true }, magazines: { scale: 1.5, texture: 256 }, ticketmachine: { scale: 0.036, tris: 1200, texture: 512 }, 
  books: { file: 'book_encyclopedia_set_01', without: 'paper', tris: 700, texture: 512 }, bakery: {}, luggage: { scale: 0.29, tris: 1000, texture: 256, colors: true }, bin: { scale: 0.001, texture: 256, colors: true }, escalator: { tris: 4000, texture: 256, colors: true }, lift: { scale: 0.01, texture: 256, colors: true },
  plant: { tris: 2000, texture: 512 },
  CoffeeCart_01: { tris: 6000 }, wall_clock: { scale: 1.8, tris: 1200, texture: 256 }, security_camera_01: { tris: 900, texture: 256 }, planter_box_01: { scale: 1.5, tris: 900, texture: 512 },
  hanging_industrial_lamp: { hang: true, scale: 1.3, tris: 900, texture: 256 }, outdoor_table_chair_set_01: { tris: 1500, texture: 512 }, standing_chalkboard_01: { tris: 800, texture: 256 },
  // The airport.
  airbench: { scale: 0.3, tris: 620, texture: 256 }, trolley: { scale: 0.0198, tris: 3600, texture: 256, colors: true }, catering: { tris: 3600, texture: 512 }, bagcart: { scale: 0.073, tris: 900, texture: 512 },
  korean_fire_extinguisher_01: { tris: 900, texture: 256 }, wooden_display_shelves_01: { tris: 1500, texture: 512 }, WetFloorSign_01: { texture: 256 },
}
/** Pictures for walls, floors and cloth: file name, size, and whether the game gives them their colour. */
const COVERS = {
  marble: ['marble_01', 1024], parquet: ['herringbone_parquet', 1024], panel: ['dark_paneled_wood', 512], walnut: ['black_walnut_veneer_01', 512], cherry: ['cherry_veneer', 512], teak: ['teak_veneer', 512],
  plaster: ['white_plaster_02', 512, 7], sandstone: ['red_sandstone_wall', 512], velvet: ['velour_velvet', 512, true], pattern: ['quatrefoil_jacquard_fabric', 512, true], flowers: ['floral_jacquard', 512, true], leather: ['brown_leather', 512, true], concrete: ['concrete_wall_008', 512, true],
  checks: ['floor_tiles_06', 1024], paving: ['square_concrete_pavers', 1024], terrazzo: ['terrazzo_tiles', 512], ballast: ['bicolour_gravel', 512], iron: ['corrugated_iron_02', 512, 40],
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const count = (doc) => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)

async function model(name) {
  const spec = LIST[name]
  const own = spec.file ?? name
  const file = existsSync(`${from}/${own}.glb`) ? `${from}/${own}.glb` : `${haven}/${own}/${own}.gltf`
  if (!existsSync(file)) return console.log(name, 'is missing')
  const doc = await io.read(file)
  doc.setLogger(new Logger(Logger.Verbosity.ERROR))
  const root = doc.getRoot()
  for (const a of root.listAnimations()) a.dispose()
  await doc.transform(dequantize(), metalRough())
  for (const m of root.listMaterials()) {
    m.setOcclusionTexture(null)
    if (spec.without && m.getName().includes(spec.without)) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (p.getMaterial() === m) mesh.removePrimitive(p)
    if (spec.bare) m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null)
    if (spec.plain) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setRoughnessFactor(1).setMetallicFactor(0)
    for (const e of m.listExtensions()) m.setExtension(e.extensionName, null)
  }
  for (const mesh of root.listMeshes()) {
    mesh.setWeights([])
    for (const p of mesh.listPrimitives()) for (const t of p.listTargets()) p.removeTarget(t)
  }
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) for (const s of p.listSemantics()) if (/COLOR|TEXCOORD_[1-9]|TANGENT|JOINTS|WEIGHTS/.test(s) || (spec.bare && s.startsWith('TEXCOORD'))) p.setAttribute(s, null)
  if (spec.colors) await doc.transform(palette({ min: 2 }))
  await doc.transform(flatten(), dedup(), join({ keepMeshes: false, keepNamed: false }), weld())
  const before = count(doc)
  const most = spec.tris ?? 6000
  if (before > most) {
    // Smooth points keep a surface together. A second, rougher pass helps scans and thin parts.
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: most / before, error: 0.006 }))
    if (count(doc) > most * 1.3) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: most / count(doc), error: 0.05 }))
  }
  // Real size, on the floor, around its middle.
  const scene = root.listScenes()[0]
  const s = spec.scale ?? 1
  const box = getBounds(scene)
  const mid = [(box.min[0] + box.max[0]) / 2, spec.hang ? box.max[1] : box.min[1], (box.min[2] + box.max[2]) / 2]
  const a = ((spec.turn ?? 0) * Math.PI) / 2
  const [c, n] = [Math.cos(a), Math.sin(a)]
  const holder = doc.createNode(name).setScale([s, s, s]).setRotation([0, Math.sin(a / 2), 0, Math.cos(a / 2)]).setTranslation([-(mid[0] * c + mid[2] * n) * s, -mid[1] * s, -(-mid[0] * n + mid[2] * c) * s])
  for (const child of scene.listChildren()) holder.addChild(child)
  scene.addChild(holder)
  await doc.transform(flatten(), prune(), unpartition(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [spec.texture ?? 512, spec.texture ?? 512], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
  await io.write(`${out}/${name}.glb`, doc)
  const b = getBounds(scene)
  console.log(name.padEnd(30), `${Math.round(before)} -> ${Math.round(count(doc))}`.padEnd(18), b.max.map((v, k) => (v - b.min[k]).toFixed(2)).join(' x ').padEnd(22), `${Math.round(statSync(`${out}/${name}.glb`).size / 1024)} kB`)
}

const names = Object.keys(LIST).filter((n) => !only.length || only.includes(n))
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map((n) => model(n).catch((e) => console.log(n, 'FAILED', e.message))))
for (const [name, [file, size, plain]] of Object.entries(COVERS)) {
  if (only.length && !only.includes(name)) continue
  const save = async (kind, to, quality) => {
    const image = sharp(`${pictures}/${file}_${kind}.jpg`).resize(size, size)
    if (plain && kind === 'Diffuse') {
      // Light grey around the same brightness, so that a colour can be put over it.
      const mean = (await image.clone().greyscale().stats()).channels[0].mean
      const more = Math.min(1.6, (plain === true ? 60 : plain) / Math.max(12, (await image.clone().greyscale().stats()).channels[0].stdev))
      return sharp(await image.greyscale().toBuffer()).linear(more, 205 - mean * more).webp({ quality }).toFile(`${out}/${to}.webp`)
    }
    return image.webp({ quality }).toFile(`${out}/${to}.webp`)
  }
  await Promise.all([save('Diffuse', name, 78), save('nor_gl', `${name}_normal`, 76)])
}

if (!only.length || only.includes('stripes')) {
  // Cream and brown rows of stone, like the outside of the station. One picture is 1.8 metres.
  const size = 512
  const row = size / 6
  const block = (x, y, w, h, color) => `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" fill="${color}"/>`
  const rows = [0, 3].flatMap((k, n) => [
    ...[0, 1].map((i) => block(((i + n / 2) % 2) * (size / 2) - (n && i ? size / 2 : 0) + (n && i ? size / 2 : 0), k * row, size / 2, row * 2, i ? '#efe3c8' : '#eadcbd')),
    ...(n ? [block(-size / 4, k * row, size / 2, row * 2, '#efe3c8')] : []),
    ...[0, 1, 2].map((i) => block((i - (n ? 0.5 : 0)) * (size / 2), (k + 2) * row, size / 2, row, i % 2 ? '#9a6d4f' : '#936548')),
  ])
  const lines = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#8a765c"/>${rows.join('')}</svg>`)
  const grain = await sharp(`${pictures}/concrete_wall_008_Diffuse.jpg`).resize(size, size).greyscale().linear(0.55, 145).toBuffer()
  await sharp(lines).composite([{ input: grain, blend: 'multiply' }]).linear(1.12, 0).webp({ quality: 80 }).toFile(`${out}/stripes.webp`)
  const deep = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${[0, 2, 3, 5].map((k) => `<rect y="${k * row - 3}" width="${size}" height="3" fill="rgb(128,60,220)"/><rect y="${k * row}" width="${size}" height="3" fill="rgb(128,196,220)"/>`).join('')}</svg>`)
  await sharp(`${pictures}/concrete_wall_008_nor_gl.jpg`).resize(size, size).composite([{ input: deep }]).webp({ quality: 76 }).toFile(`${out}/stripes_normal.webp`)
}
