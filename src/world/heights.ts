import { LAND } from '../game/balance'
import { groundHeight } from '../game/terrain'

const H = LAND.halfSize
export const HEIGHT_CELLS = 288
const cell = (2 * H) / HEIGHT_CELLS

/** Heights at the middle of every cell, worked out once and shared by the sea and the trees. */
export const heights = new Float32Array(HEIGHT_CELLS * HEIGHT_CELLS)
for (let j = 0; j < HEIGHT_CELLS; j++) {
  for (let i = 0; i < HEIGHT_CELLS; i++) heights[j * HEIGHT_CELLS + i] = groundHeight((i + 0.5) * cell - H, (j + 0.5) * cell - H)
}

/** Fast, rough height. Use groundHeight when something must stand exactly on the ground. */
export function roughHeight(x: number, z: number) {
  const i = Math.min(HEIGHT_CELLS - 1, Math.max(0, Math.floor((x + H) / cell)))
  const j = Math.min(HEIGHT_CELLS - 1, Math.max(0, Math.floor((z + H) / cell)))
  return heights[j * HEIGHT_CELLS + i]
}
