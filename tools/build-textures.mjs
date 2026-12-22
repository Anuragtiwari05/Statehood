// Makes the small ground textures and skies of the 3D city.
//   node tools/build-textures.mjs <folder with the downloaded pictures>
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { FloatType } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

const from = process.argv[2]
const out = 'public/textures'
mkdirSync(out, { recursive: true })
const GROUND = { grass: 'leafy_grass', soil: 'forest_ground_04', rock: 'aerial_rocks_02', sand: 'coast_sand_01', asphalt: 'clean_asphalt', pavers: 'concrete_pavers', concrete: 'concrete_floor_worn_001' }
for (const [name, file] of Object.entries(GROUND)) {
  await sharp(`${from}/${file}_diff.jpg`).resize(512, 512).webp({ quality: 80 }).toFile(`${out}/${name}.webp`)
  if (['rock', 'grass', 'soil'].includes(name)) await sharp(`${from}/${file}_nor.jpg`).resize(512, 512).webp({ quality: 82 }).toFile(`${out}/${name}_normal.webp`)
}
const SKY = { day: 'kloofendal_48d_partly_cloudy_puresky', dusk: 'belfast_sunset_puresky', night: 'qwantani_night_puresky' }
for (const [name, file] of Object.entries(SKY)) {
  const raw = readFileSync(`${from}/${file}.hdr`)
  const { data, width, height } = new HDRLoader().setDataType(FloatType).parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  // The picture of the sky.
  const mean = data.reduce((s, v, i) => s + (i % 4 < 3 && i < data.length / 2 ? Math.min(v, 4) : 0), 0) / (data.length * 0.375)
  const gain = 0.42 / mean
  const rgb = Buffer.alloc(width * height * 3)
  for (let i = 0; i < width * height; i++) for (let k = 0; k < 3; k++) {
    const v = data[i * 4 + k] * gain
    rgb[i * 3 + k] = 255 * Math.min(1, (v / (1 + v * 0.45)) ** (1 / 2.2))
  }
  await sharp(rgb, { raw: { width, height, channels: 3 } }).resize(2048, 1024).extract({ left: 0, top: 0, width: 2048, height: 560 }).webp({ quality: 84 }).toFile(`${out}/sky_${name}.webp`)
  // The light of the sky: very small, without the sun itself, because the sun is its own lamp.
  const [w, h] = [128, 64]
  const small = new Float32Array(w * h * 3)
  const step = width / w
  let brightest = { v: 0, i: 0 }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
    let sum = 0
    for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
      const v = data[((y * step + b) * width + x * step + a) * 4 + k]
      if (v > brightest.v) brightest = { v, i: (y * step + b) * width + x * step + a }
      sum += Math.min(v * gain, 3)
    }
    small[(y * w + x) * 3 + k] = sum / step ** 2
  }
  writeFileSync(`${out}/light_${name}.bin`, Buffer.from(new Uint8Array(small.buffer)))
  console.log(name, `${width}x${height}`, 'sun at', ((brightest.i % width) / width).toFixed(3), (Math.floor(brightest.i / width) / height).toFixed(3), 'mean', mean.toFixed(3), Math.round(statSync(`${out}/sky_${name}.webp`).size / 1024), 'kB')
}
