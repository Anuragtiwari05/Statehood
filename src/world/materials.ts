import * as THREE from 'three'
import { env } from './env'

/** Used by almost everything that is painted corner by corner. */
export const paintMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })

/** Used by copies that only have one colour each. */
export const plainMaterial = new THREE.MeshLambertMaterial({ flatShading: true })

/** Invisible by day, glows at night. */
export const lampMaterial = new THREE.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false,
})

/** Walls with windows drawn by the shader, so a tower costs only one box. */
export const buildingMaterial = new THREE.MeshLambertMaterial()
buildingMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uNight = env.u.night
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute vec4 aSize;
      varying vec3 vWall;
      varying vec3 vFace;
      varying float vSeed;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vWall = position * aSize.xyz;
      vFace = normal;
      vSeed = aSize.w;`,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float uNight;
      varying vec3 vWall;
      varying vec3 vFace;
      varying float vSeed;
      float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      if (abs(vFace.y) < 0.5) {
        vec2 g = vec2((abs(vFace.x) > 0.5 ? vWall.z : vWall.x) / 0.17 + 0.5, vWall.y / 0.2);
        vec2 cell = floor(g);
        vec2 f = fract(g);
        float pane = step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.8);
        float blur = smoothstep(0.35, 1.1, max(fwidth(g.x), fwidth(g.y)));
        float lit = step(0.45, roll(cell + vSeed * 91.7 + vFace.xz * 7.0));
        float seen = mix(pane, 0.28, blur);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.38, 0.5, 0.62), seen * 0.8);
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.34) * uNight * 1.25 * mix(pane * lit, 0.17, blur);
      }`,
    )
}
