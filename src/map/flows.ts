import { MAP } from '../game/balance'
import { COUNTRIES, regionAt } from '../game/countries'
import type { Game } from '../game/game'
import { net, today } from '../game/growth'
import { landHeight } from '../game/land'
import { hash } from '../game/noise'
import { INK } from './ink'
import { toScreen, type Screen, type View } from './draw'

/** People on the move: where they go, and how fast each city grows. */
export interface Flows {
  lines: { from: [number, number]; to: [number, number]; count: number; good: boolean; bend: number }[]
  /** Percent a month, for each city. */
  rates: Map<number, number>
}

let last: { key: string; flows: Flows } | null = null

/** Worked out once for each day of the game. */
export function flowsOf(game: Game): Flows {
  const key = `${game.seed} ${Math.floor(game.day)} ${game.cities.map((c) => `${c.id} ${c.placed.length}`)} ${game.railways.length}`
  if (last?.key === key) return last.flows
  const { changes, moves } = today(game)
  const rates = new Map(game.cities.map((c, n) => [c.id, (net(changes[n]) * 3000) / Math.max(1, c.population)]))
  const at = (id: number) => game.cities.find((c) => c.id === id)!
  const lines: Flows['lines'] = []
  for (const m of [...moves].sort((a, b) => b.count - a.count).slice(0, MAP.flows)) {
    if (m.count * 30 < MAP.fewestMoving) continue
    if (m.from && m.to) {
      const [a, b] = [at(m.from), at(m.to)]
      lines.push({ from: [a.x, a.z], to: [b.x, b.z], count: m.count, good: true, bend: 0.16 })
      continue
    }
    // The villages lie all around, so a few short lines stand for them.
    const c = at(m.from || m.to)
    const n = m.count * 30 > 500 ? 3 : 2
    const around = Array.from({ length: 12 }, (_, k): [number, number] => {
      const turn = ((k + hash(c.id * 7, 3) * 0.8) / 12) * Math.PI * 2
      const far = c.radius + 3 + hash(c.id, k + 11) * 1.6
      return [c.x + Math.cos(turn) * far, c.z + Math.sin(turn) * far]
    }).filter(([x, z]) => landHeight(x, z) > 0 && regionAt(COUNTRIES, x, z) === 0)
    for (let k = 0; k < Math.min(n, around.length); k++) {
      const village = around[Math.floor((k * around.length) / n)]
      lines.push(m.to ? { from: village, to: [c.x, c.z], count: m.count / n, good: true, bend: 0.22 } : { from: [c.x, c.z], to: village, count: m.count / n, good: false, bend: 0.22 })
    }
  }
  last = { key, flows: { lines, rates } }
  return last.flows
}

/** Thin curved lines with dashes that walk the way the people go. */
export function drawFlows(g: CanvasRenderingContext2D, v: View, s: Screen, flows: Flows, game: Game, step: number) {
  g.lineCap = 'round'
  for (const l of flows.lines) {
    const [a, b] = [toScreen(v, s, ...l.from), toScreen(v, s, ...l.to)]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const long = Math.hypot(dx, dy)
    if (long < 26) continue
    // Begin and end at the edge of the city, not in its middle.
    const edge = (p: [number, number]) => {
      const c = game.cities.find((o) => o.x === p[0] && o.z === p[1])
      return c ? Math.min(long * 0.36, Math.max(22, c.radius * v.scale) + 4) : 0
    }
    const middle = [(a[0] + b[0]) / 2 - dy * l.bend, (a[1] + b[1]) / 2 + dx * l.bend]
    const towards = (p: number[], cut: number) => {
      const d = Math.hypot(middle[0] - p[0], middle[1] - p[1]) || 1
      return [p[0] + ((middle[0] - p[0]) / d) * cut, p[1] + ((middle[1] - p[1]) / d) * cut]
    }
    const [from, to] = [towards(a, edge(l.from)), towards(b, edge(l.to))]
    const wide = Math.min(2.7, 1 + Math.log10(1 + l.count * 30) * 0.42)
    const color = l.good ? INK.good : INK.bad
    g.beginPath()
    g.moveTo(from[0], from[1])
    g.quadraticCurveTo(middle[0], middle[1], to[0], to[1])
    g.strokeStyle = 'rgba(251,245,230,0.42)'
    g.lineWidth = wide + 1.8
    g.stroke()
    g.setLineDash([wide * 1.6, wide * 3.2])
    g.lineDashOffset = -step * 0.028
    g.strokeStyle = color
    g.lineWidth = wide
    g.stroke()
    g.setLineDash([])
    g.lineDashOffset = 0
    const turn = Math.atan2(to[1] - middle[1], to[0] - middle[0])
    g.save()
    g.translate(to[0], to[1])
    g.rotate(turn)
    g.beginPath()
    const big = 4.2 + wide
    g.moveTo(big * 0.7, 0)
    g.lineTo(-big * 0.6, big * 0.62)
    g.lineTo(-big * 0.6, -big * 0.62)
    g.closePath()
    g.lineWidth = 2.4
    g.strokeStyle = 'rgba(251,245,230,0.85)'
    g.stroke()
    g.fillStyle = color
    g.fill()
    g.restore()
  }
}

/** Up and green when a city grows, down and red when people leave. */
export function drawArrow(g: CanvasRenderingContext2D, x: number, y: number, rate: number) {
  if (Math.abs(rate) < 0.05) return
  const k = rate > 0 ? -1 : 1
  g.beginPath()
  g.moveTo(x, y + k * 6)
  g.lineTo(x + 6.5, y - k * 5)
  g.lineTo(x - 6.5, y - k * 5)
  g.closePath()
  g.lineJoin = 'round'
  g.lineWidth = 4
  g.strokeStyle = 'rgba(251,245,230,0.92)'
  g.stroke()
  g.fillStyle = rate > 0 ? INK.good : INK.bad
  g.fill()
}
