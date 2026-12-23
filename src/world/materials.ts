import * as THREE from 'three'

/** Values that every material of the city shares and that change with the time of day. */
export const shared = {
  time: { value: 0 },
  /** 0 by day, 1 in the middle of the night. */
  night: { value: 0 },
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]

/** Add code to a built-in material: where = [name of the include, code that follows it]. */
export function extend<T extends THREE.Material>(material: T, key: string, uniforms: Record<string, THREE.IUniform>, vertex: [string, string][], fragment: [string, string][]) {
  material.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, uniforms)
    for (const [at, code] of vertex) shader.vertexShader = shader.vertexShader.replace(`#include <${at}>`, `#include <${at}>\n${code}`)
    for (const [at, code] of fragment) shader.fragmentShader = shader.fragmentShader.replace(`#include <${at}>`, `#include <${at}>\n${code}`)
  }
  material.customProgramCacheKey = () => key
  return material
}

const WORLD_VERTEX: [string, string][] = [
  ['common', 'varying vec3 vPlace;'],
  ['begin_vertex', 'vec4 placeAt = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nplaceAt = instanceMatrix * placeAt;\n#endif\nvPlace = (modelMatrix * placeAt).xyz;'],
]

/** An empty house is marked with a dark tint that no other house has. */
const HOUSE_VERTEX: [string, string][] = [
  [WORLD_VERTEX[0][0], `${WORLD_VERTEX[0][1]}\nvarying float vEmpty;`],
  [WORLD_VERTEX[1][0], `${WORLD_VERTEX[1][1]}\nvEmpty = 0.0;\n#ifdef USE_INSTANCING_COLOR\nvEmpty = step(instanceColor.r, 0.6);\n#endif`],
]

const HASH = `
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float smoothNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}`

/** Dark glass in upright walls lights up at night, some windows and not others. */
const WINDOWS = `
{
  vec3 wallNormal = inverseTransformDirection(normal, viewMatrix);
  float upright = 1.0 - smoothstep(0.25, 0.5, abs(wallNormal.y));
  float bright = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  float glass = 1.0 - smoothstep(glassLimit * 0.5, glassLimit, bright);
  vec2 side = normalize(vec2(wallNormal.z, -wallNormal.x) + 1e-5);
  vec2 room = vec2(floor(dot(vPlace.xz, side) / 3.6), floor(vPlace.y / 3.3));
  float chance = hash21(room + floor(wallNormal.xz * 3.0) * 17.0);
  float lit = step(0.6, chance) * glass * upright * night;
  vec3 lamp = mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.78, 0.5), step(0.84, chance));
  totalEmissiveRadiance += lamp * lit * (0.25 + chance * 0.75) * 1.15 * (1.0 - vEmpty);
  // Nobody lives here now: boards in the windows, and grey walls.
  float boards = glass * upright * step(chance, 0.62) * (0.75 + 0.25 * step(0.2, fract(vPlace.y / 0.34)));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(0.8, 0.77, 0.7), vec3(0.3, 0.21, 0.13), boards), vEmpty * 0.85);
}`

export function buildingMaterial(map: THREE.Texture | null, gain = 1, holes = false) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: holes ? 0.4 : 0, side: holes ? THREE.DoubleSide : THREE.FrontSide, vertexColors: !map, flatShading: true, roughness: 0.72, metalness: 0, color: new THREE.Color(gain, gain * 0.985, gain * 0.96) })
  return extend(
    m,
    `building${!!map}${holes}`,
    { night: shared.night, glassLimit: { value: map ? 0.075 * gain : 0.06 } },
    HOUSE_VERTEX,
    [
      ['common', `varying vec3 vPlace;\nvarying float vEmpty;\nuniform float night;\nuniform float glassLimit;\n${HASH}`],
      ['emissivemap_fragment', WINDOWS],
    ],
  )
}

/** Far buildings: simple blocks that carry pictures of the real model on their sides. */
export function farBuildingMaterial(pictures: THREE.Texture, gain: number) {
  const m = new THREE.MeshStandardMaterial({ map: pictures, roughness: 0.75, metalness: 0 })
  return extend(m, 'farBuilding', { night: shared.night, glassLimit: { value: 0.075 * gain } }, HOUSE_VERTEX, [
    ['common', `varying vec3 vPlace;\nvarying float vEmpty;\nuniform float night;\nuniform float glassLimit;\n${HASH}`],
    ['emissivemap_fragment', WINDOWS],
  ])
}

/** Leaves catch the light as one soft crown, not as single cards. */
const SOFT: [string, string][] = [['normal_fragment_maps', 'normal = normalize(mix((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, normal, 0.35));']]

export function leafMaterial(map: THREE.Texture | null) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, color: new THREE.Color(1.15, 1.25, 1) })
  return extend(m, 'leaves', {}, [], SOFT)
}

export function farTreeMaterial(atlas: THREE.Texture, rows: number) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, color: new THREE.Color(1.1, 1.2, 1) })
  return extend(m, 'farTree', { rows: { value: rows } }, [['common', 'attribute float row;\nuniform float rows;'], ['uv_vertex', 'vMapUv = vec2(uv.x, (row + uv.y) / rows);']], [
    ['map_fragment', 'diffuseColor.rgb /= max(diffuseColor.a, 0.05);'],
    ['normal_fragment_maps', 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);'],
  ])
}

export interface GroundPictures {
  grass: THREE.Texture
  soil: THREE.Texture
  rock: THREE.Texture
  sand: THREE.Texture
  grass_normal: THREE.Texture
  rock_normal: THREE.Texture
}

export function groundMaterial(t: GroundPictures) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
  return extend(
    m,
    'ground',
    { tGrass: { value: t.grass }, tSoil: { value: t.soil }, tRock: { value: t.rock }, tSand: { value: t.sand }, nGrass: { value: t.grass_normal }, nRock: { value: t.rock_normal } },
    [
      ['common', 'varying vec3 vPlace;\nattribute vec4 cover;\nattribute float wood;\nvarying vec4 vCover;\nvarying float vWood;'],
      ['begin_vertex', 'vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCover = cover;\nvWood = wood;'],
    ],
    [
      ['common', `varying vec3 vPlace;\nvarying vec4 vCover;\nvarying float vWood;\nuniform sampler2D tGrass, tSoil, tRock, tSand, nGrass, nRock;\n${HASH}\nfloat rocky;`],
      [
        'map_fragment',
        `
  vec2 p = vPlace.xz;
  float big = smoothNoise(p / 190.0), mid = smoothNoise(p / 47.0 + 9.0), small = smoothNoise(p / 11.0 + 3.0);
  float near = 1.0 - smoothstep(700.0, 2600.0, length(vViewPosition));
  // Two sizes of the same picture hide its repeats.
  vec3 grass = mix(texture2D(tGrass, p / 7.0).rgb, texture2D(tGrass, p.yx / 31.0 + 0.3).rgb, 0.45);
  grass *= mix(vec3(0.62, 1.06, 0.55), vec3(0.98, 1.2, 0.7), smoothstep(0.25, 0.8, big * 0.6 + mid * 0.4)) * 1.1;
  vec3 soil = mix(texture2D(tSoil, p / 9.0).rgb, texture2D(tSoil, p.yx / 37.0).rgb, 0.4);
  vec3 sand = texture2D(tSand, p / 8.0).rgb * vec3(1.75, 1.6, 1.32);
  vec2 cliff = vec2(vPlace.x + vPlace.z, vPlace.y * 1.4 + vPlace.z * 0.3);
  vec3 rock = mix(texture2D(tRock, cliff / 46.0).rgb, texture2D(tRock, p / 120.0).rgb, 0.5) * 1.3;
  // Grey stone. Far away the picture fades into soft bands, or its repeats would show.
  rock = mix(rock, vec3(dot(rock, vec3(0.33))), 0.72) * vec3(1.02, 1.0, 0.98);
  float bands = smoothNoise(vec2(vPlace.y / 26.0 + big * 5.0, (vPlace.x + vPlace.z) / 420.0)) * 0.5 + smoothNoise(p / 85.0) * 0.5;
  rock = mix(vec3(0.27, 0.262, 0.25) * (0.62 + 0.75 * bands), rock, 0.25 + 0.6 * near);
  float edge = (small - 0.5) * 0.5 + (mid - 0.5) * 0.4;
  float bare = smoothstep(0.62, 0.8, mid * 0.65 + small * 0.35) * 0.42 * near;
  vec3 land = mix(grass, soil * vec3(0.95, 1.05, 0.72), clamp(max(bare, smoothstep(0.35, 0.75, vCover.g + edge) * 0.75), 0.0, 1.0));
  // Forest that is too far away for single trees.
  land = mix(land, vec3(0.045, 0.085, 0.03) * (0.7 + 0.8 * small), smoothstep(0.3, 0.7, vWood + edge * 0.5) * mix(0.85, 0.5, near));
  rocky = smoothstep(0.4, 0.62, vCover.b + edge * 0.7);
  land = mix(land, rock, rocky);
  land = mix(land, sand, smoothstep(0.35, 0.65, vCover.r + edge * 0.6));
  land = mix(land, vec3(0.86, 0.9, 0.95), smoothstep(0.4, 0.6, vCover.a + edge * 0.6));
  // Wet at the water's edge.
  land *= mix(0.55, 1.0, smoothstep(0.1, 1.1, vPlace.y));
  diffuseColor.rgb = land;`,
      ],
      [
        'normal_fragment_maps',
        `
  {
    vec3 n1 = texture2D(nGrass, p / 7.0).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(nRock, p / 60.0).xyz * 2.0 - 1.0;
    vec3 bump = mix(n1 * vec3(0.5, 0.5, 1.0), n2 * vec3(1.2, 1.2, 1.0), rocky);
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    wn = normalize(wn + vec3(bump.x, 0.0, -bump.y) * 0.8);
    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  }`,
      ],
    ],
  )
}

export function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0, transparent: true, depthWrite: false })
  return extend(
    m,
    'water',
    { time: shared.time },
    [
      ['common', 'attribute float deep;\nvarying float vDeep;\nvarying vec3 vPlace;'],
      ['begin_vertex', 'vDeep = deep;\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;'],
    ],
    [
      [
        'common',
        `varying float vDeep;\nvarying vec3 vPlace;\nuniform float time;\n${HASH}
float swell(vec2 p) {
  return smoothNoise(p * 0.05 + vec2(time * 0.06, time * 0.03)) * 1.2 + smoothNoise(p * 0.14 - vec2(time * 0.12, -time * 0.07)) * 0.55 + smoothNoise(p * 0.42 + vec2(-time * 0.25, time * 0.3)) * 0.22;
}`,
      ],
      [
        'map_fragment',
        `
  float d = max(vDeep, 0.0);
  vec3 shallow = vec3(0.10, 0.36, 0.36), deepSea = vec3(0.012, 0.075, 0.125);
  diffuseColor.rgb = mix(shallow, deepSea, 1.0 - exp(-d * 0.32));
  float broken = smoothNoise(vPlace.xz * 0.35 + time * 0.12) * 0.6 + smoothNoise(vPlace.xz * 1.1 - time * 0.2) * 0.4;
  float wave = 0.5 + 0.5 * sin(d * 7.0 - time * 0.9 + smoothNoise(vPlace.xz * 0.06) * 9.0);
  float foam = smoothstep(0.62, 0.0, d) * smoothstep(0.42, 0.62, broken + wave * 0.28);
  foam = max(foam, smoothstep(0.13, 0.0, d) * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.93, 0.93), foam);
  diffuseColor.a = max(smoothstep(-0.05, 0.05, vDeep) * mix(0.5, 0.97, 1.0 - exp(-d * 0.8)), foam);`,
      ],
      [
        'normal_fragment_maps',
        `
  {
    float far = length(vViewPosition);
    float e = 0.6;
    float h0 = swell(vPlace.xz);
    vec2 slope = vec2(swell(vPlace.xz + vec2(e, 0.0)) - h0, swell(vPlace.xz + vec2(0.0, e)) - h0) / e;
    slope *= mix(1.1, 0.25, smoothstep(150.0, 1800.0, far));
    normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);
  }`,
      ],
    ],
  )
}

/** Asphalt with painted lines. road = metres across, metres along, length, half the width. */
export function roadMaterial(asphalt: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  return extend(
    m,
    'road',
    { tRoad: { value: asphalt } },
    [
      ['common', 'attribute vec4 road;\nattribute vec2 ends;\nvarying vec4 vRoad;\nvarying vec2 vEnds;\nvarying vec3 vPlace;'],
      ['begin_vertex', 'vRoad = road;\nvEnds = ends;\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;'],
    ],
    [
      ['common', `varying vec4 vRoad;\nvarying vec2 vEnds;\nvarying vec3 vPlace;\nuniform sampler2D tRoad;\n${HASH}\nfloat band(float v, float at, float w) { float a = fwidth(v) * 0.7 + 0.001; return 1.0 - smoothstep(w - a, w + a, abs(v - at)); }`],
      [
        'map_fragment',
        `
  vec3 tar = mix(texture2D(tRoad, vPlace.xz / 6.0).rgb, texture2D(tRoad, vPlace.zx / 23.0).rgb, 0.5) * 1.15;
  float x = vRoad.x, y = vRoad.y, len = vRoad.z, w = vRoad.w;
  tar *= 0.9 + 0.2 * smoothNoise(vPlace.xz / 9.0);
  tar *= 1.0 - 0.13 * (band(abs(x), w * 0.28, 0.5) + band(abs(x), w * 0.72, 0.5));
  float paint = 0.0;
  vec3 ink = vec3(0.72);
  if (len > 0.0) {
    float a = y - vEnds.x, b = len - y - vEnds.y;
    float open = step(6.0, min(a, b));
    float fadeOut = 1.0 - smoothstep(500.0, 1300.0, length(vViewPosition));
    paint = band(abs(x), w - 0.35, 0.09) * step(1.0, min(a, b));
    if (w > 6.0) {
      float mid = band(abs(x), 0.16, 0.08) * open;
      paint = max(paint, band(abs(x), w * 0.5, 0.08) * step(0.5, fract(y / 9.0)) * open);
      ink = mix(ink, vec3(0.78, 0.5, 0.1), mid);
      paint = max(paint, mid);
    } else paint = max(paint, band(x, 0.0, 0.07) * step(0.55, fract(y / 7.0)) * open);
    // Zebra crossings, and a line where cars stop.
    float near = min(a, b);
    if (vEnds.x + vEnds.y > 0.0) {
      float zebra = step(1.0, near) * step(near, 3.8) * step(0.5, fract(x / 1.1 + 0.25)) * step(abs(x), w - 0.7);
      paint = max(paint, zebra * 0.9);
      float side = a < b ? 1.0 : -1.0;
      paint = max(paint, band(near, 4.9, 0.18) * step(0.0, x * side) * step(abs(x), w - 0.5));
    }
    paint *= fadeOut * (0.75 + 0.25 * smoothNoise(vPlace.xz * 1.7));
  }
  diffuseColor.rgb = mix(tar, ink, paint * 0.9);`,
      ],
    ],
  )
}

/** Built ground: a sidewalk around it, and lawn, paving or park inside. pad = metres to both road sides, kind. */
export function padMaterial(t: { grass: THREE.Texture; pavers: THREE.Texture; concrete: THREE.Texture }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  return extend(
    m,
    'pad',
    { tGrass: { value: t.grass }, tPavers: { value: t.pavers }, tConcrete: { value: t.concrete } },
    [
      ['common', 'attribute vec3 pad;\nvarying vec3 vPad;\nvarying vec3 vPlace;'],
      ['begin_vertex', 'vPad = pad;\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;'],
    ],
    [
      ['common', `varying vec3 vPad;\nvarying vec3 vPlace;\nuniform sampler2D tGrass, tPavers, tConcrete;\n${HASH}`],
      [
        'map_fragment',
        `
  vec2 p = vPlace.xz;
  float edge = min(vPad.x, vPad.y);
  vec3 walk = texture2D(tPavers, p / 2.6).rgb * 2.2 * (0.85 + 0.3 * smoothNoise(p / 13.0));
  walk = mix(walk, vec3(0.5, 0.48, 0.44), 0.4);
  vec3 lawn = mix(texture2D(tGrass, p / 5.0).rgb, texture2D(tGrass, p.yx / 19.0).rgb, 0.4) * vec3(0.72, 1.2, 0.55) * (0.95 + 0.35 * smoothNoise(p / 21.0));
  vec3 stone = mix(texture2D(tConcrete, p / 6.0).rgb, texture2D(tConcrete, p.yx / 29.0).rgb, 0.5) * 1.25;
  stone = mix(stone, vec3(0.4, 0.385, 0.35), 0.55);
  vec3 inside = vPad.z < 0.5 ? lawn : stone;
  if (vPad.z > 2.5) {
    // Brown earth with the marks of trucks
    float track = smoothstep(0.1, 0.5, abs(fract(p.x / 3.1 + sin(p.y / 17.0)) - 0.5));
    inside = mix(vec3(0.3, 0.2, 0.12), vec3(0.42, 0.31, 0.2), smoothNoise(p / 2.3)) * (0.75 + 0.3 * track) * (0.8 + 0.4 * smoothNoise(p / 9.0));
  } else if (vPad.z > 1.5) {
    // Winding paths through the park.
    float path = abs(vPad.x - 26.0 - sin(vPad.y / 9.0) * 7.0);
    path = min(path, abs(vPad.y - 24.0 - sin(vPad.x / 12.0) * 5.0));
    inside = mix(vec3(0.5, 0.42, 0.3), lawn * 1.05, smoothstep(1.1, 1.5, path));
  }
  float kerb = 1.0 - smoothstep(0.22, 0.32, edge);
  vec3 c = mix(walk, inside, smoothstep(3.35, 3.5, edge));
  diffuseColor.rgb = mix(c, vec3(0.5), kerb * 0.7);`,
      ],
    ],
  )
}

/** Frames, ships and planes: the same light as buildings, but no windows. */
export function frameMaterial(map: THREE.Texture | null, gain = 1) {
  return new THREE.MeshStandardMaterial({ map, vertexColors: !map, flatShading: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide, color: new THREE.Color(gain, gain, gain) })
}

/** Engines and coaches. In the dark there is light behind the windows, which are the only strong blue in the sheet of plain colours. */
export function trainMaterial(map: THREE.Texture | null, plain: boolean) {
  const m = new THREE.MeshStandardMaterial({ map, flatShading: true, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide })
  if (!plain) return m
  return extend(m, 'train', { night: shared.night }, [], [
    ['common', 'uniform float night;'],
    ['emissivemap_fragment', 'if (diffuseColor.b > diffuseColor.r * 4.0 && diffuseColor.b > 0.1) totalEmissiveRadiance += vec3(1.5, 1.0, 0.5) * night;'],
  ])
}

/** Ground of what the player built. spot = metres right and front of the middle, kind. */
export function siteMaterial(t: { grass: THREE.Texture; pavers: THREE.Texture; concrete: THREE.Texture; asphalt: THREE.Texture }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  return extend(
    m,
    'site',
    { tGrass: { value: t.grass }, tPavers: { value: t.pavers }, tConcrete: { value: t.concrete }, tRoad: { value: t.asphalt }, night: shared.night },
    [
      ['common', 'attribute vec3 spot;\nattribute vec2 size;\nvarying vec3 vSpot;\nvarying vec2 vSize;\nvarying vec3 vPlace;'],
      ['begin_vertex', 'vSpot = spot;\nvSize = size;\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;'],
    ],
    [
      [
        'common',
        `varying vec3 vSpot;\nvarying vec2 vSize;\nvarying vec3 vPlace;\nuniform sampler2D tGrass, tPavers, tConcrete, tRoad;\nuniform float night;\n${HASH}
float line(float v, float at, float w) { float a = fwidth(v) * 0.7 + 0.001; return 1.0 - smoothstep(w - a, w + a, abs(v - at)); }
float within(vec2 p, vec2 low, vec2 high) { vec2 a = min(p - low, high - p); float e = fwidth(p.x) + 0.02; return smoothstep(-e, e, min(a.x, a.y)); }
float glow = 0.0;`,
      ],
      [
        'map_fragment',
        `
  vec2 g = vPlace.xz, p = vSpot.xy;
  float what = vSpot.z;
  vec3 stone = mix(texture2D(tConcrete, g / 6.0).rgb, texture2D(tConcrete, g.yx / 29.0).rgb, 0.5) * 1.25;
  vec3 tar = mix(texture2D(tRoad, g / 6.0).rgb, texture2D(tRoad, g.yx / 23.0).rgb, 0.5) * 1.15 * (0.9 + 0.2 * smoothNoise(g / 9.0));
  vec3 lawn = mix(texture2D(tGrass, g / 5.0).rgb, texture2D(tGrass, g.yx / 19.0).rgb, 0.4) * vec3(0.72, 1.2, 0.55) * (0.95 + 0.35 * smoothNoise(g / 21.0));
  vec3 pavers = mix(texture2D(tPavers, g / 2.6).rgb * 2.2 * (0.85 + 0.3 * smoothNoise(g / 13.0)), vec3(0.5, 0.48, 0.44), 0.4);
  float edge = min(vSize.x - abs(p.x), vSize.y - abs(p.y));
  vec3 c;
  if (what < 0.5) {
    // Airport: runway, taxiway, and a concrete yard in front of the terminal.
    c = lawn * 0.95;
    vec3 yard = mix(stone, vec3(0.42, 0.41, 0.39), 0.5) * (1.0 - 0.18 * max(line(fract(p.x / 8.0), 0.5, 0.012), line(fract(p.y / 8.0), 0.5, 0.012)));
    float busy = step(0.4, fract(what * 10.0 + 0.1)), level = floor(what * 10.0 + 0.1), two = step(2.5, level);
    float right = level < 2.5 ? 116.0 : level < 3.5 ? 272.0 : 443.0, gates = level < 1.5 ? 2.0 : level < 2.5 ? 4.0 : level < 3.5 ? 8.0 : 12.0, first = level < 1.5 ? -22.0 : -66.0;
    float low = mix(-60.0, -106.0, two);
    float taxi = max(within(p, vec2(-258.0, -29.0), vec2(max(258.0, right - 2.0), -15.0)), max(within(p, vec2(-258.0, low), vec2(-244.0, -20.0)), max(within(p, vec2(244.0, low), vec2(258.0, -20.0)), within(p, vec2(-7.0, low), vec2(7.0, -20.0)))));
    c = mix(c, tar * 1.25, taxi);
    c = mix(c, yard, within(p, vec2(-222.0, -16.0), vec2(right, 36.0)));
    c = mix(c, pavers, within(p, vec2(-120.0, 36.0), vec2(right, 85.0)));
    // Behind the middle between them it is the second runway.
    float r = p.y + (p.y < -90.0 ? 122.0 : 58.0), run = p.y < -90.0 ? two : 1.0;
    vec2 q = vec2(p.x, r);
    c = mix(c, tar * 0.92, within(q, vec2(-274.0, -18.0), vec2(274.0, 18.0)) * run);
    float white = line(abs(r), 16.5, 0.45);
    white = max(white, line(r, 0.0, 0.45) * step(0.45, fract(p.x / 34.0)) * step(abs(p.x), 205.0));
    float end = 266.0 - abs(p.x);
    white = max(white, step(0.0, end) * step(end, 26.0) * step(0.5, fract(r / 3.6)) * step(abs(r), 14.4) * step(1.8, abs(r)));
    white = max(white, line(end, 70.0, 11.0) * line(abs(r), 7.0, 1.6));
    c = mix(c, vec3(0.74), white * within(q, vec2(-270.0, -17.5), vec2(270.0, 17.5)) * 0.92 * run);
    float yellow = max(line(p.y, -22.0, 0.16) * step(-251.0, p.x) * step(p.x, max(251.0, right - 24.0)), line(abs(p.x), 251.0, 0.16) * step(p.y, -22.0) * step(low + 2.0, p.y) * step(abs(r), 60.0));
    float gate = (p.x - first) / 44.0;
    yellow = max(yellow, line((fract(gate + 0.5) - 0.5) * 44.0, 0.0, 0.16) * step(-0.5, gate) * step(gate, gates - 0.5) * step(-22.0, p.y) * step(p.y, 25.0));
    // Red lines keep the cars away from the planes.
    float bay = abs(fract(gate) - 0.5) * 44.0;
    c = mix(c, vec3(0.62, 0.12, 0.08), line(bay, 0.0, 0.12) * step(-1.0, gate) * step(gate, gates) * step(-14.0, p.y) * step(p.y, 24.0) * 0.8);
    c = mix(c, vec3(0.78, 0.55, 0.08), yellow * 0.9);
    // Bare earth where the next level is built.
    if (busy > 0.5 && level > 1.5) {
      vec3 earth = vec3(0.3, 0.215, 0.14) * (0.75 + 0.5 * smoothNoise(g / 5.0)) * (0.9 + 0.2 * smoothNoise(g * 1.7));
      float wide = level < 2.5 ? 272.0 : 443.0;
      c = mix(c, earth, within(p, vec2(right, -15.0), vec2(wide, level < 2.5 ? 42.0 : 84.0)));
      if (level < 2.5) c = mix(c, mix(earth, tar * 0.9, step(p.x, -60.0)), within(p, vec2(-274.0, -140.0), vec2(274.0, -104.0)));
    }
    // Small lights beside the runway and the taxiway.
    vec2 lamp = vec2(fract(p.x / 24.0) - 0.5, 0.0) * 24.0;
    glow = (1.0 - smoothstep(0.35, 0.9, length(vec2(lamp.x, abs(r) - 17.4)))) * night * run * step(abs(p.x), 274.0);
  } else if (what < 1.5) {
    // Port: worn concrete, a yellow edge and lanes for the cranes.
    c = mix(stone, vec3(0.36, 0.35, 0.33), 0.55) * (0.8 + 0.4 * smoothNoise(g / 17.0)) * (1.0 - 0.2 * max(line(fract(p.x / 10.0), 0.5, 0.01), line(fract(p.y / 10.0), 0.5, 0.01)));
    c = mix(c, vec3(0.75, 0.52, 0.08), line(p.y, -vSize.y + 1.1, 0.3));
    c = mix(c, vec3(0.12), max(line(p.y, -vSize.y + 5.0, 0.12), line(p.y, 9.0, 0.12)));
    c = mix(c, vec3(0.6), line(p.y, 42.0, 0.12) * step(0.5, fract(p.x / 6.0)));
  } else if (what < 2.5) c = pavers;
  else if (what < 3.5) c = mix(pavers, mix(stone, vec3(0.44, 0.42, 0.38), 0.4), smoothstep(3.3, 3.6, edge));
  else if (what < 4.5) {
    // Lawn with a wide path from the street to the door.
    c = mix(pavers, lawn, smoothstep(3.3, 3.6, edge) * smoothstep(8.8, 9.2, abs(p.x)));
    c = mix(c, lawn * 0.8, 0.0);
  } else c = stone * mix(0.32, 0.75, smoothstep(-1.0, 2.0, vPlace.y));
  diffuseColor.rgb = c;`,
      ],
      ['emissivemap_fragment', 'totalEmissiveRadiance += vec3(1.0, 0.85, 0.6) * glow * 3.0;'],
    ],
  )
}

/** Stones, sleepers and rails. track = metres across, metres along, metres to the next road, 1 for steel. */
export function railMaterial(t: { rock: THREE.Texture; asphalt: THREE.Texture }, off: number) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })
  return extend(
    m,
    'rail',
    { tRock: { value: t.rock }, tRoad: { value: t.asphalt }, off: { value: off } },
    [
      ['common', 'attribute vec4 track;\nvarying vec4 vTrack;\nvarying vec3 vPlace;'],
      ['begin_vertex', 'vTrack = track;\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;'],
    ],
    [
      ['common', `varying vec4 vTrack;\nvarying vec3 vPlace;\nuniform sampler2D tRock, tRoad;\nuniform float off;\n${HASH}`],
      [
        'map_fragment',
        `
  vec2 g = vPlace.xz;
  float x = abs(abs(vTrack.x) - off);
  float grain = smoothNoise(g * 5.0) * 0.6 + smoothNoise(g * 11.0) * 0.4;
  vec3 c = mix(vec3(0.27, 0.25, 0.23), texture2D(tRock, g / 5.0).rgb * 1.2, 0.35) * (0.55 + 0.9 * grain);
  // From far away the sleepers melt into one soft band.
  float soft = fwidth(vTrack.y) * 1.2;
  float sleeper = mix(smoothstep(0.25 - soft, 0.25 + soft, 0.5 - abs(fract(vTrack.y / 0.68) - 0.5)), 0.5, clamp(soft * 2.0, 0.0, 1.0));
  c = mix(c, vec3(0.34, 0.32, 0.29), sleeper * step(x, 1.3) * 0.85);
  float w = fwidth(vTrack.x);
  float steel = 1.0 - smoothstep(0.05, 0.05 + max(w, 0.02), abs(x - 0.75));
  c = mix(c, vec3(0.46, 0.44, 0.42), max(vTrack.w, steel * 0.9));
  if (vTrack.w < 0.5) c = mix(texture2D(tRoad, g / 6.0).rgb * 1.15, c, max(smoothstep(-0.2, 0.2, vTrack.z), steel * 0.8));
  diffuseColor.rgb = c;`,
      ],
    ],
  )
}

/** Paint on the ground for the preview: stripes in one colour that the land shows through. */
export function markMaterial(color: string) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -12,
    uniforms: { night: shared.night, ink: { value: new THREE.Color(color) } },
    side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 mark;\nvarying vec4 vMark;\nvoid main() { vMark = mark; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec4 vMark;\nuniform float night;\nuniform vec3 ink;
void main() {
  // vMark = metres along, metres across, length, width
  float ends = min(vMark.x, vMark.z - vMark.x), sides = min(vMark.y, vMark.w - vMark.y);
  float edge = min(ends, sides);
  float dash = step(0.38, fract((sides < ends ? vMark.x : vMark.y) / 11.0));
  float line = (1.0 - smoothstep(0.9, 1.3, edge)) * dash;
  float stripe = smoothstep(0.44, 0.5, abs(fract((vMark.x + vMark.y) / 13.0) - 0.5));
  float a = max(line * 0.95, 0.22 + stripe * 0.2);
  gl_FragColor = vec4(ink * (1.0 - 0.3 * night), a);
}`,
  })
}

/** Concrete, steel and glass of everything that is made in code. Each corner has its own colour. */
export function builtMaterials(concrete: THREE.Texture): Record<'stone' | 'steel' | 'glass' | 'lamp', THREE.Material> {
  const grain = (key: string, m: THREE.MeshStandardMaterial, much: number) =>
    extend(m, key, { tConcrete: { value: concrete } }, WORLD_VERTEX, [
      ['common', 'varying vec3 vPlace;\nuniform sampler2D tConcrete;'],
      [
        'color_fragment',
        `{
  vec3 flat_ = abs(normalize(cross(dFdx(vPlace), dFdy(vPlace))));
  vec2 g = flat_.y > 0.6 ? vPlace.xz : flat_.x > flat_.z ? vPlace.zy : vPlace.xy;
  float a = dot(texture2D(tConcrete, g / 7.0).rgb, vec3(0.333)), b = dot(texture2D(tConcrete, g.yx / 31.0).rgb, vec3(0.333));
  diffuseColor.rgb *= mix(1.0, clamp((a * 0.6 + b * 0.4) * 2.6, 0.45, 1.3), ${much.toFixed(2)});
}`,
      ],
    ])
  const glass = new THREE.MeshStandardMaterial({ color: '#a9ccd6', transparent: true, opacity: 0.4, roughness: 0.06, metalness: 0.75, side: THREE.DoubleSide, depthWrite: false })
  const lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })
  const night = { night: shared.night }
  return {
    stone: grain('stone', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.75),
    steel: grain('steel', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.25, side: THREE.DoubleSide }), 0.3),
    glass: extend(glass, 'panes', night, [], [['common', 'uniform float night;'], ['emissivemap_fragment', 'totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * night * 0.55;']]),
    lamp: extend(lamp, 'lamps', night, [], [['common', 'uniform float night;'], ['emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * (0.15 + night * 2.2);']]),
  }
}
