import { useMemo } from 'react'
import * as THREE from 'three'
import { LAND } from '../game/balance'
import { countryAt } from '../game/countries'
import { clamp, fbm, hash, smoothstep } from '../game/noise'
import { RAIL, groundHeight, riverDistance } from '../game/terrain'
import { nearest } from '../game/path'
import { env } from './env'
import { field, forest } from './nature'
import { C, COUNTRY_COLORS } from './palette'

const H = LAND.halfSize

/** Grid lines: close together near the capital, wider far away. */
function gridLines() {
  const lines: number[] = []
  const far = Math.ceil((H - LAND.detailRadius) / LAND.farCell)
  for (let i = 0; i < far; i++) lines.push(-H + (i / far) * (H - LAND.detailRadius))
  for (let v = -LAND.detailRadius; v < LAND.detailRadius; v += LAND.detailCell) lines.push(v)
  for (let i = 0; i <= far; i++) lines.push(LAND.detailRadius + (i / far) * (H - LAND.detailRadius))
  return lines
}

const tones = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof typeof C, THREE.Color>
const mixed = new THREE.Color()

function groundColor(x: number, y: number, z: number, slope: number, roll: number) {
  if (y < -0.15) return mixed.copy(tones.seabed)
  const wobble = (roll - 0.5) * 0.9
  if (y > 6.2 + wobble && slope < 2.2) return mixed.copy(tones.snow)
  if (y > 3.6 + wobble || (slope > 1.25 && y > 1.5)) return mixed.copy(roll > 0.5 ? tones.rock : tones.rockDark)
  if (y < 0.4) {
    // Beaches are sand. River banks stay green.
    if (y < 0.12 || riverDistance(x, z) > 1.6) return mixed.copy(tones.sand)
  }
  const crop = field(x, z, y)
  if (crop && slope < 0.25 && !(Math.abs(x) < 20 && nearest(RAIL, x, z).distance < 0.9)) {
    return mixed.copy(crop > 0.68 ? tones.wheat : crop > 0.56 ? tones.crop : tones.soil)
  }
  const dry = smoothstep(0.46, 0.66, fbm(x * 0.06 + 30, z * 0.06, 3))
  mixed.copy(tones.grass).lerp(roll > 0.5 ? tones.grassLight : tones.grassDry, dry * 0.75)
  mixed.lerp(tones.forestFloor, forest(x, z, y) * 0.85)
  return mixed.lerp(tones.rock, smoothstep(2.2, 3.6, y) * 0.5)
}

function buildLand() {
  const lines = gridLines()
  const n = lines.length
  const px = new Float32Array(n * n)
  const py = new Float32Array(n * n)
  const pz = new Float32Array(n * n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const cell = Math.abs(lines[i]) < LAND.detailRadius && Math.abs(lines[j]) < LAND.detailRadius ? LAND.detailCell : LAND.farCell
      const k = j * n + i
      px[k] = lines[i] + (hash(i, j, 3) - 0.5) * cell * 0.5
      pz[k] = lines[j] + (hash(i, j, 4) - 0.5) * cell * 0.5
      py[k] = groundHeight(px[k], pz[k])
    }
  }
  const positions: number[] = []
  const colors: number[] = []
  const triangle = (a: number, b: number, c: number) => {
    const top = Math.max(py[a], py[b], py[c])
    if (top < -1.5) return
    const low = Math.min(py[a], py[b], py[c])
    const x = (px[a] + px[b] + px[c]) / 3
    const y = (py[a] + py[b] + py[c]) / 3
    const z = (pz[a] + pz[b] + pz[c]) / 3
    const wide = Math.max(Math.abs(px[a] - px[b]), Math.abs(px[b] - px[c]), Math.abs(pz[a] - pz[b]), Math.abs(pz[b] - pz[c]))
    const color = groundColor(x, y, z, (top - low) / wide, hash(a, c, 5))
    const shade = 0.955 + hash(b, c, 6) * 0.09
    for (const k of [a, b, c]) {
      positions.push(px[k], py[k], pz[k])
      colors.push(color.r * shade, color.g * shade, color.b * shade)
    }
  }
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i
      const b = a + 1
      const c = a + n
      const d = c + 1
      if ((i + j) % 2) {
        triangle(a, c, b)
        triangle(b, c, d)
      } else {
        triangle(a, c, d)
        triangle(a, d, b)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

/** Country colour in RGB, distance to the closest border in A. */
function buildCountryMap() {
  const size = 352
  const data = new Uint8Array(size * size * 4)
  const colors = COUNTRY_COLORS.map((c) => new THREE.Color(c))
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const { index, border } = countryAt(((i + 0.5) / size) * 2 * H - H, ((j + 0.5) / size) * 2 * H - H)
      const k = (j * size + i) * 4
      data[k] = colors[index].r * 255
      data[k + 1] = colors[index].g * 255
      data[k + 2] = colors[index].b * 255
      data[k + 3] = clamp(border / 6) * 255
    }
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function buildMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  const map = { value: buildCountryMap() }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCountry = map
    shader.uniforms.uFar = env.u.far
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;\nuniform sampler2D uCountry;\nuniform float uFar;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 owner = texture2D(uCountry, vPlace.xz / ${(2 * H).toFixed(1)} + 0.5);
        float border = owner.a * 6.0;
        float dry = smoothstep(0.0, 0.12, vPlace.y);
        float wash = uFar * (0.2 + 0.5 * smoothstep(2.6, 0.2, border));
        diffuseColor.rgb = mix(diffuseColor.rgb, owner.rgb, wash * dry);
        float width = mix(0.24, 0.34, uFar);
        float line = 1.0 - smoothstep(width, width + max(fwidth(border), 0.04), border);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.84), line * dry * mix(0.42, 1.0, uFar));`,
      )
  }
  return material
}

export function Terrain() {
  const land = useMemo(() => ({ geo: buildLand(), material: buildMaterial() }), [])
  return <mesh geometry={land.geo} material={land.material} castShadow receiveShadow />
}
