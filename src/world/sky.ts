import * as THREE from 'three'
import { clamp, smoothstep } from '../game/noise'
import type { Library } from './library'
import { shared } from './materials'

/** Where the sun stands in the sky pictures, as a part of their width. */
const SUN_AT = { day: 0.595, dusk: 0.609 }
const FOG = { day: new THREE.Color('#b3cad6'), dusk: new THREE.Color('#c59678'), night: new THREE.Color('#16233a') }
const TAU = Math.PI * 2

/** Sun, moon, sky picture and the light that comes from the whole sky. time: 0 is midnight, 0.5 is noon. */
export class Sky {
  readonly lamp = new THREE.DirectionalLight('#ffffff', 3)
  readonly direction = new THREE.Vector3(0, 1, 0)
  private dome: THREE.Mesh
  private material: THREE.ShaderMaterial
  private maker: THREE.PMREMGenerator
  private mixed: THREE.DataTexture
  private light: THREE.WebGLRenderTarget | null = null
  private last = [-1, -1, -1]

  static async load(library: Library) {
    const names = ['day', 'dusk', 'night']
    const [pictures, lights] = await Promise.all([Promise.all(names.map((n) => library.picture(`sky_${n}`))), Promise.all(names.map((n) => library.light(n)))])
    return { pictures, lights }
  }

  constructor(
    renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private files: Awaited<ReturnType<typeof Sky.load>>,
  ) {
    for (const t of files.pictures) t.wrapT = THREE.ClampToEdgeWrapping
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: { day: { value: files.pictures[0] }, dusk: { value: files.pictures[1] }, night: { value: files.pictures[2] }, share: { value: new THREE.Vector3(1, 0, 0) }, turn: { value: new THREE.Vector2() }, haze: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vDir;\nuniform sampler2D day, dusk, night;\nuniform vec3 share, haze;\nuniform vec2 turn;
vec3 look(sampler2D sky, float shift, float around, float up) {
  float u = fract(around + shift);
  // Two ways to count around the circle, so that there is no seam.
  float other = fract(u + 0.5) - 0.5;
  vec2 dx = vec2(abs(dFdx(u)) < abs(dFdx(other)) ? dFdx(u) : dFdx(other), dFdx(up));
  vec2 dy = vec2(abs(dFdy(u)) < abs(dFdy(other)) ? dFdy(u) : dFdy(other), dFdy(up));
  return textureGrad(sky, vec2(u, up), dx, dy).rgb;
}
void main() {
  vec3 d = normalize(vDir);
  float around = atan(d.z, d.x) / 6.2831853;
  float up = clamp(1.0 - (0.5 - asin(d.y) / 3.1415927) / 0.547, 0.002, 0.998);
  vec3 c = look(day, turn.x, around, up) * share.x * 1.05 + look(dusk, turn.y, around, up) * share.y * 0.95 + look(night, 0.0, around, up) * share.z * vec3(0.14, 0.2, 0.34);
  c = mix(haze, c, smoothstep(-0.005, 0.16, d.y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    })
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), this.material)
    this.dome.frustumCulled = false
    this.dome.renderOrder = -10
    scene.add(this.dome, this.lamp, this.lamp.target)
    scene.fog = new THREE.Fog('#b4c8d6', 1500, 9000)
    this.maker = new THREE.PMREMGenerator(renderer)
    const { width, height } = files.lights[0].image as { width: number; height: number }
    this.mixed = new THREE.DataTexture(new Float32Array(width * height * 4).fill(1), width, height, THREE.RGBAFormat, THREE.FloatType)
    this.mixed.mapping = THREE.EquirectangularReflectionMapping
    this.mixed.flipY = true
  }

  set(time: number, clear: number) {
    const a = (time - 0.25) * TAU
    const height = Math.sin(a) * 50 + 7
    const day = smoothstep(3, 17, height)
    const night = 1 - smoothstep(-10, -1, height)
    const dusk = 1 - day - night
    const share = [day, dusk, night]
    shared.night.value = 1 - smoothstep(-3, 7, height)

    // The sun goes from the east (+x) over the south (+z) to the west.
    const up = THREE.MathUtils.degToRad(height)
    const round = (1 - Math.cos(a)) * 0.5 * Math.PI * 0.8 + Math.PI * 0.1
    const sun = height > -2
    if (sun) this.direction.set(Math.cos(round) * Math.cos(up), Math.max(0.045, Math.sin(up)), Math.sin(round) * Math.cos(up)).normalize()
    else this.direction.set(-0.45, 0.72, 0.52).normalize()
    this.lamp.color.set(sun ? '#ff9a58' : '#9db8ff').lerp(new THREE.Color(sun ? '#fff0da' : '#9db8ff'), smoothstep(2, 24, height))
    this.lamp.intensity = sun ? 3.4 * smoothstep(-2, 14, height) : 0.85 * (1 - smoothstep(-12, -2, height))

    const haze = this.material.uniforms.haze.value as THREE.Color
    haze.setRGB(0, 0, 0)
    ;[FOG.day, FOG.dusk, FOG.night].forEach((c, i) => {
      haze.r += c.r * share[i]
      haze.g += c.g * share[i]
      haze.b += c.b * share[i]
    })
    const fog = this.scene.fog as THREE.Fog
    fog.color.copy(haze)
    fog.near = clear * 0.45
    fog.far = clear
    this.material.uniforms.share.value.fromArray(share)
    const around = Math.atan2(this.direction.z, this.direction.x) / TAU
    this.material.uniforms.turn.value.set(SUN_AT.day - around, SUN_AT.dusk - around)

    // The soft light only changes in small steps, because each one costs a little work.
    if (share.some((v, i) => Math.abs(v - this.last[i]) > 0.045)) {
      this.last = share
      const out = this.mixed.image.data as Float32Array
      const all = this.files.lights.map((t) => t.image.data as Float32Array)
      const [d, k, n] = [day * 1, dusk * 0.62, night * 0.4]
      for (let i = 0; i < out.length; i += 4) {
        for (let c = 0; c < 3; c++) out[i + c] = all[0][i + c] * d + all[1][i + c] * k + all[2][i + c] * n * [0.75, 0.9, 1.3][c]
      }
      this.mixed.needsUpdate = true
      // The type of the second value is too narrow in three.js: it takes its own earlier result.
      this.light = this.maker.fromEquirectangular(this.mixed, this.light as never)
      this.scene.environment = this.light.texture
    }
  }

  /** The shadow covers a square around the place the camera looks at. */
  aim(x: number, y: number, z: number, half: number) {
    const camera = this.lamp.shadow.camera
    const size = this.lamp.shadow.mapSize.x
    if (camera.right !== half) {
      camera.left = camera.bottom = -half
      camera.right = camera.top = half
      camera.near = 10
      camera.far = 2600
      camera.updateProjectionMatrix()
      this.lamp.shadow.bias = -0.0004
      this.lamp.shadow.normalBias = clamp((half * 2) / size, 0.05, 2.2) * 1.1
    }
    // Move in whole dots of the shadow picture, or its edges would swim.
    const dot = (half * 2) / size
    const right = new THREE.Vector3(0, 1, 0).cross(this.direction).normalize()
    const top = this.direction.clone().cross(right)
    const p = new THREE.Vector3(x, y, z)
    const [a, b] = [p.dot(right), p.dot(top)]
    p.addScaledVector(right, Math.round(a / dot) * dot - a).addScaledVector(top, Math.round(b / dot) * dot - b)
    this.lamp.target.position.copy(p)
    this.lamp.position.copy(p).addScaledVector(this.direction, 1300)
    this.lamp.target.updateMatrixWorld()
    this.lamp.updateMatrixWorld()
  }

  dispose() {
    this.dome.geometry.dispose()
    this.material.dispose()
    this.mixed.dispose()
    this.light?.dispose()
    this.maker.dispose()
    this.lamp.dispose()
  }
}

export const clockTimes = { morning: 0.39, dusk: 0.752, night: 0.97 }
export const shortestWay = (from: number, to: number) => ((to - from + 1.5) % 1) - 0.5
