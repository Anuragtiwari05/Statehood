import { hash } from '../game/noise'
import { Builder } from './built'

const CONCRETE = '#b9b4a8'
const BRICK = '#a8583c'
const WOOD = '#b48a55'
const STEEL = '#5d5148'
const NET = '#3f8a68'
const FLOOR = 3.5

/**
 * A house or tower that is not finished yet. x and z are its width and depth, y goes up.
 * done runs from 0 (first floor) to 1 (all floors stand).
 */
export function siteBody(w: number, d: number, h: number, done: number, seed: number): Builder {
  const b = new Builder()
  const [x, z] = [w / 2, d / 2]
  const small = h < 12
  const floors = Math.max(1, Math.round(h / FLOOR))
  const up = Math.max(1, Math.round(floors * (0.25 + 0.7 * done)))
  b.box('stone', '#a39c8d', [-x - 0.6, -1.4, -z - 0.6], [x + 0.6, 0.25, z + 0.6], 99)

  if (small) {
    // Brick walls with holes for doors and windows, and then a roof frame
    const top = Math.max(2.4, Math.min(h * 0.62, up * 3))
    for (const [ax, az, bx, bz] of [[-x, z, x, z], [-x, -z, x, -z], [-x, -z, -x, z], [x, -z, x, z]]) {
      const long = Math.hypot(bx - ax, bz - az)
      const n = Math.max(2, Math.round(long / 2.4))
      for (let k = 0; k < n; k++) {
        const open = k % 2 === 1
        const at = (t: number): [number, number] => [ax + (bx - ax) * t, az + (bz - az) * t]
        const [[px, pz], [qx, qz]] = [at(k / n), at((k + 1) / n)]
        const wall = (y0: number, y1: number) => y1 > y0 && b.box('stone', BRICK, [Math.min(px, qx) - 0.13, y0, Math.min(pz, qz) - 0.13], [Math.max(px, qx) + 0.13, y1, Math.max(pz, qz) + 0.13], 99)
        wall(0.25, open ? Math.min(1, top) : top)
        if (open) wall(Math.min(2.3, top), top)
      }
    }
    if (done > 0.6) {
      const ridge = h * 0.95
      for (let k = 0; k <= 5; k++) {
        const px = -x + (w * k) / 5
        b.beam('stone', WOOD, [px, top, -z], [px, ridge, 0], 0.16).beam('stone', WOOD, [px, top, z], [px, ridge, 0], 0.16)
      }
      b.beam('stone', WOOD, [-x, ridge, 0], [x, ridge, 0], 0.2)
    }
  } else {
    const [nx, nz] = [Math.max(2, Math.round(w / 7)), Math.max(2, Math.round(d / 7))]
    const wide = h > 60 ? 0.42 : 0.28
    for (let f = 1; f <= up; f++) b.box('stone', CONCRETE, [-x, f * FLOOR - 0.3, -z], [x, f * FLOOR, z], 99)
    for (let i = 0; i <= nx; i++) {
      for (let k = 0; k <= nz; k++) {
        if (i % nx && k % nz) continue
        const [px, pz] = [-x + wide + ((w - 2 * wide) * i) / nx, -z + wide + ((d - 2 * wide) * k) / nz]
        b.box('stone', CONCRETE, [px - wide, 0, pz - wide], [px + wide, up * FLOOR, pz + wide], 99)
        // Bare iron sticks out for the next floor.
        for (const s of [-0.6, 0.6]) b.beam('steel', STEEL, [px + s * wide, up * FLOOR, pz], [px + s * wide, up * FLOOR + 1.3, pz], 0.05)
      }
    }
    // The shaft of the lifts is always ahead.
    b.box('stone', '#a8a296', [-w * 0.13, 0, -d * 0.13], [w * 0.13, up * FLOOR + 3.4, d * 0.13], 99)
    // Walls grow from below, green nets hang on the newest floors.
    const walls = Math.max(0, Math.floor(up * (done - 0.25)))
    if (walls) b.box('stone', '#cfc6b4', [-x + 0.12, 0.2, -z + 0.12], [x - 0.12, walls * FLOOR - 0.35, z - 0.12], 99)
    const low = Math.max(walls, up - 3) * FLOOR
    for (const s of [-1, 1]) b.box('steel', NET, [-x - 0.9, low, s * (z + 0.9) - 0.03], [x + 0.9, up * FLOOR + 1, s * (z + 0.9) + 0.03], 99)
    // Scaffold on one side
    for (let i = 0; i <= nx; i++) {
      const px = -x + (w * i) / nx
      b.pipe('steel', '#c9a23c', [px, 0, z + 1.5], [px, up * FLOOR + 1.1, z + 1.5], 0.06, 0.06, 5)
    }
    for (let f = 1; f <= up; f++) b.box('stone', WOOD, [-x, f * FLOOR - 0.1, z + 0.9], [x, f * FLOOR, z + 1.7], 99)
  }

  // Around it: a fence, bricks, pipes and sand
  const [fx, fz] = [x + (small ? 1.6 : 3.4), z + (small ? 2 : 3.4)]
  const panel = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 3))
    for (let k = 0; k < n; k++) {
      const [p, q] = [[ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n], [ax + ((bx - ax) * (k + 0.94)) / n, az + ((bz - az) * (k + 0.94)) / n]]
      b.box('steel', k % 2 ? '#e8e4d8' : '#2f6f9a', [Math.min(p[0], q[0]) - 0.04, 0, Math.min(p[1], q[1]) - 0.04], [Math.max(p[0], q[0]) + 0.04, 1.9, Math.max(p[1], q[1]) + 0.04], 99)
    }
  }
  if (!small) {
    panel(-fx, fz, fx * 0.3, fz)
    panel(-fx, -fz, fx, -fz)
    panel(-fx, -fz, -fx, fz)
    panel(fx, -fz, fx, fz)
  }
  const side = hash(seed, 3) < 0.5 ? -1 : 1
  const [px, pz] = [side * (x + (small ? 1 : 1.9)), z * 0.3]
  for (let k = 0; k < 3; k++) b.box('stone', k % 2 ? BRICK : '#c9a57c', [px - 0.6, 0, pz + k * 1.7 - 0.6], [px + 0.6, 0.8 + (k % 2) * 0.35, pz + k * 1.7 + 0.5], 99)
  b.pipe('stone', '#cdb98c', [px, 0, pz - 2.4], [px, 1.1, pz - 2.4], 1.4, 0.1, 9)
  return b
}
