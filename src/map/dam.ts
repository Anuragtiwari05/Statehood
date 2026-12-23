import { RIVERS } from '../game/land'
import type { Game } from '../game/game'
import { missing } from '../game/river'
import { toScreen, type Screen, type View } from './draw'
import { INK } from './ink'

const river = RIVERS[4].points
/** Which point of the river the dam stands at: in Sangistan, a little above the border. */
export const DAM_AT = river.reduce((best, p, i) => (Math.hypot(p.x + 13, p.z + 23.6) < Math.hypot(river[best].x + 13, river[best].z + 23.6) ? i : best), 0)
export const DAM = river[DAM_AT]
const TURN = Math.atan2(river[DAM_AT + 3].z - river[DAM_AT - 3].z, river[DAM_AT + 3].x - river[DAM_AT - 3].x)

/** What the map shows of the dam. */
export interface DamState {
  ready: boolean
  /** Share of the water that does not come down. */
  missing: number
}
export const damState = (game: Game): DamState | null => (game.world.dam ? { ready: game.day >= game.world.dam.done, missing: missing(game) } : null)
export const damKey = (game: Game) => {
  const d = damState(game)
  return d ? `${d.ready} ${d.missing}` : ''
}

/** A curved wall across the river, with the water behind it. */
export function drawDam(g: CanvasRenderingContext2D, v: View, s: Screen, dam: DamState) {
  const [x, y] = toScreen(v, s, DAM.x, DAM.z)
  const w = Math.min(64, Math.max(17, v.scale * 1.7))
  g.save()
  g.translate(x, y)
  // The river flows to the right and down here, so the wall stands across it.
  g.rotate(TURN - Math.PI / 2)
  g.lineJoin = g.lineCap = 'round'
  const wall = (inner: number) => {
    g.beginPath()
    g.moveTo(-0.62 * w, -0.02 * w)
    g.quadraticCurveTo(0, -0.42 * w, 0.62 * w, -0.02 * w)
    g.lineTo(0.56 * w, inner * w)
    g.quadraticCurveTo(0, (inner - 0.4) * w, -0.56 * w, inner * w)
    g.closePath()
  }
  if (dam.ready) {
    g.beginPath()
    g.moveTo(-0.6 * w, 0)
    g.bezierCurveTo(-0.95 * w, -0.5 * w, -0.5 * w, -1.15 * w, -0.1 * w, -1.2 * w)
    g.bezierCurveTo(0.5 * w, -1.25 * w, 0.95 * w, -0.6 * w, 0.6 * w, 0)
    g.closePath()
    g.fillStyle = INK.river
    g.fill()
    g.lineWidth = 1.2
    g.strokeStyle = 'rgba(42,58,67,0.75)'
    g.stroke()
    if (dam.missing < 0.5) {
      // White water below the open gates
      g.strokeStyle = '#f4fbfa'
      g.lineWidth = Math.max(1.2, w * 0.05)
      for (const k of [-0.1, 0, 0.1]) {
        g.beginPath()
        g.moveTo(k * w, 0.05 * w)
        g.lineTo(k * 1.3 * w, 0.36 * w)
        g.stroke()
      }
    }
  }
  wall(dam.ready ? 0.2 : 0.06)
  g.fillStyle = '#ece4d3'
  g.fill()
  g.lineWidth = 1.5
  g.strokeStyle = INK.line
  g.stroke()
  g.lineWidth = 0.9
  for (const k of [-0.4, -0.2, 0, 0.2, 0.4]) {
    const top = -0.22 * w + Math.abs(k) * 0.3 * w
    g.beginPath()
    g.moveTo(k * w, top)
    g.lineTo(k * 0.94 * w, top + (dam.ready ? 0.2 : 0.09) * w)
    g.stroke()
  }
  if (!dam.ready) {
    // A crane, as long as they build
    g.rotate(-(TURN - Math.PI / 2))
    g.lineWidth = 1.6
    g.strokeStyle = '#b9791c'
    g.beginPath()
    g.moveTo(0.1 * w, 0)
    g.lineTo(0.1 * w, -0.95 * w)
    g.moveTo(-0.2 * w, -0.85 * w)
    g.lineTo(0.62 * w, -0.85 * w)
    g.moveTo(0.1 * w, -0.95 * w)
    g.lineTo(0.55 * w, -0.85 * w)
    g.moveTo(0.5 * w, -0.85 * w)
    g.lineTo(0.5 * w, -0.5 * w)
    g.stroke()
  }
  g.restore()
}
