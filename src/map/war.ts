import type { Game } from '../game/game'
import type { Army, Strike } from '../game/nations'
import { drawnWay, siteAt, sitesOf, type Site } from '../game/war'
import { WORLD } from '../game/balance'
import { toScreen, type Screen, type View } from './draw'
import { COUNCIL, drawFlagOf } from './flags'
import { EDGE, INK } from './ink'

type Ctx = CanvasRenderingContext2D
export const armyWidth = (v: View) => 46 * Math.min(1.5, Math.max(0.78, (v.scale / 16) ** 0.5))
const placeWidth = (v: View) => 30 * Math.min(1.5, Math.max(0.75, (v.scale / 16) ** 0.5))
export const NOOR: Site = { id: 'noor', owner: -1, kind: 'port', name: WORLD.port.name, x: WORLD.port.x, z: WORLD.port.z, hp: 100, until: 0 }

/** Places that can be tapped now. The player's own places are only shown in a war. */
export function shownSites(game: Game, v: View, army: number | null): Site[] {
  const list: Site[] = []
  for (const n of [1, 2, 3, 4]) {
    const o = game.world.nations[n - 1]
    if (o.fallen !== null) continue
    const near = o.war !== null || army !== null || v.scale > 9.5
    list.push(...sitesOf(game, n).filter((s) => near || s.kind === 'capital'))
  }
  if (army !== null || game.world.nations.some((n) => n.war !== null)) list.push(...sitesOf(game, 0).filter((s) => s.id !== 'noor'))
  if (v.scale > 5) list.push({ ...NOOR, owner: game.world.port ?? -1, hp: game.world.port === 0 ? (siteAt(game, 'noor')?.hp ?? 100) : 100 })
  return list
}

function bar(g: Ctx, x: number, y: number, w: number, part: number, color: string) {
  g.fillStyle = 'rgba(251,245,230,0.95)'
  g.fillRect(x - w / 2 - 1.5, y - 1.5, w + 3, 7)
  g.fillStyle = '#c9bfa8'
  g.fillRect(x - w / 2, y, w, 4)
  g.fillStyle = color
  g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, part)), 4)
  g.strokeStyle = INK.line
  g.lineWidth = 1
  g.strokeRect(x - w / 2 - 1.5, y - 1.5, w + 3, 7)
}
const health = (p: number) => (p > 0.55 ? '#3f9458' : p > 0.28 ? '#d98f1f' : '#c23b2a')

/** Small drawings of a port, a base, an airport, a railway and a capital, 1 wide. */
function placeIcon(g: Ctx, kind: Site['kind']) {
  g.lineJoin = g.lineCap = 'round'
  g.beginPath()
  g.arc(0, 0, 0.5, 0, 7)
  g.fillStyle = INK.paper
  g.fill()
  g.lineWidth = 0.055
  g.strokeStyle = INK.line
  g.stroke()
  g.lineWidth = 0.075
  g.beginPath()
  if (kind === 'port') {
    // An anchor.
    g.arc(0, -0.24, 0.07, 0, 7)
    g.moveTo(0, -0.17)
    g.lineTo(0, 0.28)
    g.moveTo(-0.15, -0.06)
    g.lineTo(0.15, -0.06)
    g.moveTo(-0.26, 0.06)
    g.quadraticCurveTo(-0.22, 0.27, 0, 0.28)
    g.quadraticCurveTo(0.22, 0.27, 0.26, 0.06)
    g.stroke()
  } else if (kind === 'airport') {
    plane(g, 0.62)
  } else if (kind === 'railway') {
    for (const x of [-0.13, 0.13]) {
      g.moveTo(x * 0.7, -0.3)
      g.lineTo(x * 1.35, 0.3)
    }
    for (const y of [-0.2, -0.02, 0.17]) {
      g.moveTo(-0.22 - y * 0.1, y)
      g.lineTo(0.22 + y * 0.1, y)
    }
    g.stroke()
  } else if (kind === 'base') {
    // A tent with a small door.
    g.moveTo(-0.32, 0.2)
    g.lineTo(0, -0.24)
    g.lineTo(0.32, 0.2)
    g.closePath()
    g.fillStyle = '#7f8a5a'
    g.fill()
    g.stroke()
    g.beginPath()
    g.moveTo(-0.08, 0.2)
    g.lineTo(0, 0)
    g.lineTo(0.08, 0.2)
    g.closePath()
    g.fillStyle = INK.line
    g.fill()
  } else {
    // A star for the capital.
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      const r = k % 2 ? 0.14 : 0.33
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r + 0.02)
    }
    g.closePath()
    g.fillStyle = '#f0b32e'
    g.fill()
    g.lineWidth = 0.045
    g.stroke()
  }
}
function plane(g: Ctx, s: number, color: string = INK.line) {
  g.save()
  g.scale(s, s)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, -0.5)
  g.quadraticCurveTo(0.08, -0.42, 0.075, -0.18)
  g.lineTo(0.5, 0.1)
  g.lineTo(0.5, 0.2)
  g.lineTo(0.07, 0.09)
  g.lineTo(0.05, 0.32)
  g.lineTo(0.17, 0.42)
  g.lineTo(0.17, 0.49)
  g.lineTo(0, 0.44)
  g.lineTo(-0.17, 0.49)
  g.lineTo(-0.17, 0.42)
  g.lineTo(-0.05, 0.32)
  g.lineTo(-0.07, 0.09)
  g.lineTo(-0.5, 0.2)
  g.lineTo(-0.5, 0.1)
  g.lineTo(-0.075, -0.18)
  g.quadraticCurveTo(-0.08, -0.42, 0, -0.5)
  g.fill()
  g.restore()
}

const COATS = ['#1f7f86', '#a8322a', '#6d4792', '#3c7fb5', '#1f7a5c']
/** Three soldiers with helmets, 1 wide, standing on (0, 0). */
function soldiers(g: Ctx, owner: number, step: number) {
  g.lineJoin = g.lineCap = 'round'
  g.strokeStyle = INK.line
  for (const [k, x] of [[0, -0.3], [2, 0.3], [1, 0]]) {
    const y = k === 1 ? 0 : -0.1
    const up = Math.abs(Math.sin(step + k * 1.9)) * 0.04
    g.save()
    g.translate(x, y - up)
    g.lineWidth = 0.045
    // Rifle, coat, head and helmet.
    g.beginPath()
    g.moveTo(0.13, -0.06)
    g.lineTo(0.17, -0.62)
    g.lineWidth = 0.06
    g.stroke()
    g.lineWidth = 0.04
    g.beginPath()
    g.moveTo(-0.14, 0)
    g.quadraticCurveTo(-0.17, -0.36, 0, -0.37)
    g.quadraticCurveTo(0.17, -0.36, 0.14, 0)
    g.closePath()
    g.fillStyle = COATS[owner]
    g.fill()
    g.stroke()
    g.beginPath()
    g.arc(0, -0.45, 0.085, 0, 7)
    g.fillStyle = '#d9a47c'
    g.fill()
    g.stroke()
    g.beginPath()
    g.arc(0, -0.48, 0.115, Math.PI, 0)
    g.lineTo(0.14, -0.47)
    g.lineTo(-0.14, -0.47)
    g.closePath()
    g.fillStyle = '#5c6550'
    g.fill()
    g.stroke()
    g.restore()
  }
}
/** Smoke and sparks where people fight. */
function battle(g: Ctx, x: number, y: number, size: number, now: number, seed: number) {
  for (let k = 0; k < 5; k++) {
    const t = (now / 900 + k * 0.23 + seed * 0.37) % 1
    const a = k * 2.4 + seed
    const px = x + Math.cos(a) * size * 0.5
    const py = y + Math.sin(a) * size * 0.28 - t * size * 0.55
    g.beginPath()
    g.arc(px, py, size * (0.08 + t * 0.2), 0, 7)
    g.fillStyle = `rgba(90,84,78,${0.42 * (1 - t)})`
    g.fill()
    if (t < 0.22) {
      g.beginPath()
      for (let s = 0; s < 8; s++) {
        const r = size * (s % 2 ? 0.07 : 0.2)
        g.lineTo(px + Math.cos((s * Math.PI) / 4) * r, py + Math.sin((s * Math.PI) / 4) * r)
      }
      g.closePath()
      g.fillStyle = '#ffd25e'
      g.fill()
      g.strokeStyle = '#d0581f'
      g.lineWidth = 1.4
      g.stroke()
    }
  }
}

export const countText = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)},000` : Math.round(n / 100) ? (Math.round(n / 100) * 100).toLocaleString('en') : String(Math.round(n)))

/** Places, armies and planes. Returns true while something moves by itself. */
export function drawWar(g: Ctx, v: View, s: Screen, game: Game, army: number | null, site: string | null, now: number) {
  let moving = false
  const seen = (x: number, y: number) => x > -80 && y > -80 && x < s.width + 80 && y < s.height + 80
  const war = game.world.nations.some((n) => n.war !== null)
  const chosen = game.world.armies.find((a) => a.id === army)
  const w = placeWidth(v)

  // The flag of the player over captured capitals.
  for (const n of [1, 2, 3, 4]) {
    const o = game.world.nations[n - 1]
    const at = sitesOf(game, n)[0]
    const [x, y] = toScreen(v, s, at.x, at.z)
    if (!seen(x, y)) continue
    g.save()
    g.translate(x - w * 0.5, y + 2)
    g.scale(w * 1.15, w * 1.15)
    drawFlagOf(g, o.fallen !== null ? 0 : n)
    g.restore()
    if (o.war !== null) bar(g, x, y + 20, 74, o.hp / 100, health(o.hp / 100))
  }

  for (const p of shownSites(game, v, army)) {
    const [x, y] = toScreen(v, s, p.x, p.z)
    if (!seen(x, y)) continue
    const enemy = p.owner > 0 && game.world.nations[p.owner - 1].war !== null
    const noor = p.id === 'noor'
    if (p.kind !== 'capital') {
      const k = noor ? 1.2 : 1
      g.save()
      g.globalAlpha = p.hp <= 0 ? 0.55 : 1
      if (site === p.id) {
        g.beginPath()
        g.arc(x, y, w * 0.72 * k, 0, 7)
        g.fillStyle = 'rgba(240,179,46,0.6)'
        g.fill()
      }
      g.translate(x, y)
      g.scale(w * k, w * k)
      placeIcon(g, p.kind)
      if (p.hp <= 0) {
        g.beginPath()
        g.moveTo(-0.33, -0.33)
        g.lineTo(0.33, 0.33)
        g.moveTo(0.33, -0.33)
        g.lineTo(-0.33, 0.33)
        g.lineWidth = 0.11
        g.strokeStyle = INK.bad
        g.stroke()
      }
      if (noor) {
        g.translate(0.42, -0.1)
        g.scale(0.85, 0.85)
        drawFlagOf(g, p.owner < 0 ? COUNCIL : p.owner)
      }
      g.restore()
    }
    // A ring around what the chosen army can attack.
    if (chosen && enemy && p.hp > 0) {
      g.beginPath()
      g.arc(x, y, w * 0.78, 0, 7)
      g.strokeStyle = INK.bad
      g.lineWidth = 2.4
      g.setLineDash([6, 4])
      g.stroke()
      g.setLineDash([])
    }
    if (p.hp < 100 && p.hp > 0) bar(g, x, y + w * 0.62, 34, p.hp / 100, health(p.hp / 100))
    if (noor && v.scale > 8) label(g, x + w * 1.1, y + 5, WORLD.port.name)
  }

  const all = [...game.world.armies].sort((a, b) => a.z - b.z)
  for (const a of all) {
    const aim = aimOf(game, a)
    if (!aim || (a.owner !== 0 && !war)) continue
    const way = drawnWay(a, aim)
    g.beginPath()
    for (const p of way) g.lineTo(...(toScreen(v, s, p[0], p[1]) as [number, number]))
    g.lineCap = 'round'
    g.strokeStyle = 'rgba(251,245,230,0.8)'
    g.lineWidth = 5
    g.stroke()
    g.strokeStyle = a.owner ? EDGE[a.owner] : COATS[0]
    g.lineWidth = 2.6
    g.setLineDash([7, 7])
    g.lineDashOffset = a.busy ? 0 : -now / 50
    g.stroke()
    g.setLineDash([])
    moving = true
  }
  const size = armyWidth(v)
  for (const a of all) {
    let [x, y] = toScreen(v, s, a.x, a.z)
    if (!seen(x, y)) continue
    // Two armies that fight stand face to face.
    const foe = a.busy ? all.find((b) => b.owner !== a.owner && b.busy && Math.hypot(a.x - b.x, a.z - b.z) < 1.7) : undefined
    if (foe) {
      const [fx, fy] = toScreen(v, s, foe.x, foe.z)
      x = (x + fx) / 2 + (a.x < foe.x || (a.x === foe.x && a.owner < foe.owner) ? -0.62 : 0.62) * size
      y = (y + fy) / 2
    }
    const goes = !a.busy && !!a.target
    if (a.id === army) {
      g.beginPath()
      g.ellipse(x, y, size * 0.78, size * 0.42, 0, 0, 7)
      g.fillStyle = 'rgba(240,179,46,0.6)'
      g.fill()
      g.strokeStyle = INK.line
      g.lineWidth = 1.4
      g.stroke()
    }
    g.save()
    g.translate(x, y + size * 0.16)
    g.scale(size, size)
    g.save()
    g.translate(-0.46, -0.05)
    g.scale(0.95, 0.95)
    drawFlagOf(g, a.owner)
    g.restore()
    soldiers(g, a.owner, goes ? now / 130 : 0)
    g.restore()
    bar(g, x, y + size * 0.26, size * 0.92, a.men / a.full, health(a.men / a.full))
    if (v.scale > 6) label(g, x + size * 0.56, y + size * 0.36, countText(a.men), 13)
    if (a.busy) {
      battle(g, x, y - size * 0.1, size, now, a.id)
      moving = true
    }
  }
  for (const k of game.world.strikes) moving = strike(g, v, s, k, game.day, now) || moving
  return moving
}
function label(g: Ctx, x: number, y: number, text: string, px = 14.5) {
  g.font = `700 ${px}px Alegreya, Georgia, serif`
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.lineJoin = 'round'
  g.lineWidth = 4
  g.strokeStyle = 'rgba(251,245,230,0.92)'
  g.strokeText(text, x, y)
  g.fillStyle = INK.line
  g.fillText(text, x, y)
}

/** Where an army goes, as a place on the map. */
export function aimOf(game: Game, a: Army): { x: number; z: number } | null {
  if (!a.target) return null
  if (a.target.startsWith('at:')) {
    const [x, z] = a.target.slice(3).split(':').map(Number)
    return { x, z }
  }
  if (a.target.startsWith('army:')) return game.world.armies.find((b) => `army:${b.id}` === a.target) ?? null
  return siteAt(game, a.target) ?? null
}

/** Three planes fly to a place, drop their bombs and fly back. */
function strike(g: Ctx, v: View, s: Screen, k: Strike, day: number, now: number) {
  const t = (day - k.start) / 1.6
  if (t >= 1 || t < 0) return false
  const [ax, ay] = toScreen(v, s, k.from.x, k.from.z)
  const [bx, by] = toScreen(v, s, k.to.x, k.to.z)
  const back = t > 0.5
  const q = back ? 2 - t * 2 : t * 2
  const [x, y] = [ax + (bx - ax) * q, ay + (by - ay) * q - Math.sin(q * Math.PI) * 26]
  const turn = Math.atan2(by - ay, bx - ax) + Math.PI / 2 + (back ? Math.PI : 0)
  for (const [dx, dy] of [[0, -8], [-17, 8], [17, 8]]) {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.translate(dx, dy)
    g.save()
    g.translate(5, 8)
    plane(g, 24, 'rgba(42,58,67,0.22)')
    g.restore()
    plane(g, 24, COATS[k.owner])
    g.restore()
  }
  if (t > 0.42 && t < 0.78) battle(g, bx, by, 46, now, k.id)
  return true
}
