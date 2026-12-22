import { useMemo } from 'react'
import * as THREE from 'three'
import { LAND } from '../game/balance'
import { clamp } from '../game/noise'
import { env } from './env'
import { HEIGHT_CELLS, heights } from './heights'
import { C } from './palette'

const H = LAND.halfSize

/** Depth of the sea bed, so the shader can paint shallows and foam. */
function buildDepthMap() {
  const size = HEIGHT_CELLS
  const data = Uint8Array.from(heights, (h) => clamp((h + 2) / 3) * 255)
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

function buildMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uDepth: { value: buildDepthMap() },
      uShallow: { value: new THREE.Color(C.seaShallow) },
      uSea: { value: new THREE.Color(C.sea) },
      uDeep: { value: new THREE.Color(C.seaDeep) },
      uTime: env.u.time,
      uFar: env.u.far,
      uLightDir: env.u.lightDir,
      uLight: env.u.lightColor,
      uAmbient: env.u.ambient,
      uHaze: env.u.haze,
      uFogNear: env.u.fogNear,
      uFogFar: env.u.fogFar,
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      uniform sampler2D uDepth;
      uniform vec3 uShallow, uSea, uDeep, uLight, uAmbient, uHaze, uLightDir;
      uniform float uTime, uFar, uFogNear, uFogFar;
      float roll(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(roll(i), roll(i + vec2(1, 0)), f.x), mix(roll(i + vec2(0, 1)), roll(i + vec2(1, 1)), f.x), f.y);
      }
      float waves(vec2 p) {
        return noise(p * 0.9 + vec2(uTime * 0.22, uTime * 0.1)) * 0.6 + noise(p * 2.1 - vec2(uTime * 0.18, uTime * 0.26)) * 0.4;
      }
      void main() {
        vec2 p = vWorld.xz;
        float ground = texture2D(uDepth, p / ${(2 * H).toFixed(1)} + 0.5).r * 3.0 - 2.0;
        float deep = max(0.0, -ground);
        float w = waves(p);
        vec3 col = mix(uShallow, uSea, smoothstep(0.05, 0.8, deep));
        col = mix(col, uDeep, smoothstep(0.75, 1.9, deep + (w - 0.5) * 0.25));
        col *= 0.96 + 0.1 * step(0.56, w) * (1.0 - uFar);

        // Two soft lines of foam that breathe against the shore.
        float swell = sin(uTime * 1.1 + w * 7.0 + p.x * 0.3) * 0.05;
        float foam = smoothstep(0.17, 0.09, deep + swell);
        foam = max(foam, 0.5 * smoothstep(0.05, 0.0, abs(deep - 0.4 + swell * 1.6)) * step(0.45, w));
        col = mix(col, vec3(0.97, 0.99, 0.97), foam * 0.8);

        vec3 light = uAmbient + uLight * max(uLightDir.y, 0.0);
        col *= light;

        // Glitter from the sun or the moon.
        float e = 0.15;
        vec3 n = normalize(vec3((w - waves(p + vec2(e, 0.0))) * 1.1, 1.0, (w - waves(p + vec2(0.0, e))) * 1.1));
        vec3 view = normalize(cameraPosition - vWorld);
        float glint = pow(max(dot(n, normalize(view + uLightDir)), 0.0), 220.0);
        col += uLight * glint * 0.55 * (1.0 - foam) * (1.0 - uFar * 0.7);

        float mist = smoothstep(uFogNear, uFogFar, distance(cameraPosition, vWorld));
        col = mix(col, uHaze, mist);
        gl_FragColor = vec4(col, mix(0.72, 1.0, smoothstep(0.0, 0.9, deep)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

export function Water() {
  const material = useMemo(buildMaterial, [])
  return (
    <mesh rotation-x={-Math.PI / 2} material={material} renderOrder={1}>
      <planeGeometry args={[1800, 1800]} />
    </mesh>
  )
}
