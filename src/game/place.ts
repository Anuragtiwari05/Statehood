import { CITY_VIEW as V, PLACING } from './balance'
import { buildCost, BUILDS, isBridge, type Kind } from './builds'
import type { Relief } from './cityLand'
import { isHome, overlap, RAIL_HALF, railLines, railPath, readLine, siteShape, type Shape } from './cityLines'
import { insideShape, makeSite, type Growth, type Plan } from './cityPlan'
import type { City, Placed } from './game'
import { clamp, hash } from './noise'

/** Everything that the placing rules look at. */
export interface Ground {
  city: City
  land: Relief
  plan: Plan
  growth: Growth
}

export interface PlaceCheck {
  ok: boolean
  /** Why not, or what else to know, in words for the player. */
  text: string
  cost: number
  /** Houses that have to make room. */
  moved: number
  away?: string[]
}

const STATION_OFF = 8.5

/** Put a building where the finger is, but in line with streets, tracks, coast or river. more is the turn the player added. */
export function snap(g: Ground, kind: Kind, x: number, z: number, more: number): Placed | null {
  const { plan, land } = g
  if (isBridge(kind)) {
    const free = plan.crossings.filter((c) => !c.built).sort((a, b) => Math.hypot(a.middle[0] - x, a.middle[1] - z) - Math.hypot(b.middle[0] - x, b.middle[1] - z))[0]
    if (!free) return null
    return { kind, x: free.middle[0], z: free.middle[1], turn: -Math.atan2(free.b[1] - free.a[1], free.b[0] - free.a[0]), line: free.id }
  }
  if (kind === 'rail_bridge') {
    const gap = plan.rail?.gaps.filter((c) => !c.built).sort((a, b) => Math.hypot(a.middle[0] - x, a.middle[1] - z) - Math.hypot(b.middle[0] - x, b.middle[1] - z))[0]
    return gap ? { kind, x: gap.middle[0], z: gap.middle[1], turn: -Math.atan2(gap.b[1] - gap.a[1], gap.b[0] - gap.a[0]), line: gap.id } : null
  }
  if (kind === 'rail') {
    const [u, v] = plan.from(x, z)
    const along = Math.round(more / (Math.PI / 2)) % 2 === 0
    const lines = railLines(plan.radius).filter((l) => readLine(l).along === along)
    const off = (l: string) => Math.abs(readLine(l).n * (along ? V.blockShort : V.blockLong) - (along ? v : u))
    const line = lines.sort((a, b) => off(a) - off(b))[0]
    if (!line) return null
    const n = readLine(line).n
    const [px, pz] = along ? plan.at(clamp(u, -plan.radius, plan.radius), n * V.blockShort) : plan.at(n * V.blockLong, clamp(v, -plan.radius, plan.radius))
    return { kind, x: px, z: pz, turn: plan.turnAt(u, v) + (along ? 0 : Math.PI / 2), line }
  }
  if (kind === 'station') {
    const d = BUILDS[kind].size![1]
    const { rail } = plan
    if (!rail) return null
    // On the side of the tracks where the finger is, with the platform to the tracks.
    let best = 0
    rail.points.forEach(([a, b], n) => {
      if (Math.hypot(a - x, b - z) < Math.hypot(rail.points[best][0] - x, rail.points[best][1] - z)) best = n
    })
    best = clamp(best, Math.min(6, rail.points.length >> 1), Math.max(rail.points.length - 7, rail.points.length >> 1))
    const [a, b] = [rail.points[Math.max(0, best - 5)], rail.points[Math.min(rail.points.length - 1, best + 5)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    const [mx, mz] = rail.points[best]
    const side = (x - mx) * nx + (z - mz) * nz >= 0 ? 1 : -1
    const off = (STATION_OFF + d / 2) * side
    return { kind, x: mx + nx * off, z: mz + nz * off, turn: Math.atan2(-nx * side, -nz * side) }
  }
  if (kind === 'port') {
    // Walk to the coast, then look out to the sea.
    let [px, pz] = [x, z]
    const slope = () => {
      const e = 24
      const [gx, gz] = [land.toCoast(px + e, pz) - land.toCoast(px - e, pz), land.toCoast(px, pz + e) - land.toCoast(px, pz - e)]
      const l = Math.hypot(gx, gz) || 1
      return [gx / l, gz / l]
    }
    for (let n = 0; n < 30; n++) {
      const [gx, gz] = slope()
      const off = land.toCoast(px, pz) - 24
      if (Math.abs(off) < 2) break
      const step = clamp(off, -90, 90)
      px -= gx * step
      pz -= gz * step
    }
    const [gx, gz] = slope()
    return { kind, x: px, z: pz, turn: Math.atan2(gx, gz) }
  }
  const [u, v] = plan.from(x, z)
  return { kind, x, z, turn: plan.turnAt(u, v) + more }
}

/** May this stand here? The first problem that the player can do something about comes back as text. */
export function checkPlace(g: Ground, placed: Placed): PlaceCheck {
  const kind = placed.kind as Kind
  const { land, plan, growth, city } = g
  const no = (text: string, length = 0): PlaceCheck => ({ ok: false, text, cost: buildCost(kind, length), moved: 0 })

  if (isBridge(kind)) {
    const c = plan.crossings.find((x) => x.id === placed.line)
    if (!c || c.built) return no('A bridge stands here already.')
    const text = c.opens ? 'Opens new land across the river.' : c.main ? 'The land behind it is outside your city for now.' : 'A second way across the river.'
    return { ok: true, text: `${Math.round(c.length)} metres. ${text}`, cost: buildCost(kind, c.length, 0, !c.main), moved: 0 }
  }

  if (kind === 'rail_bridge') {
    const gap = plan.rail?.gaps.find((c) => c.id === placed.line)
    if (!gap || gap.built) return no('A bridge stands here already.')
    // The tracks go on behind the bridge, so that ground must be free too.
    const path = railPath(city, plan, land, plan.rail!.line, [...plan.rail!.gaps.filter((c) => c.built).map((c) => c.id), gap.id])
    for (const s of plan.sites) if (s.kind !== 'station' && path?.points.some(([x, z]) => near(s.placed, BUILDS[s.kind].size!, x, z, RAIL_HALF))) return no(`${the(s.kind)} is in the way of the tracks.`, gap.length)
    const more = path ? Math.max(0, path.length - plan.rail!.length - gap.length) : 0
    return { ok: true, text: `${gap.length} metres. The tracks go on for ${(more / 1000).toFixed(1)} km behind it.`, cost: buildCost(kind, gap.length), moved: 0 }
  }

  if (kind === 'rail') {
    const path = railPath(city, plan, land, placed.line!)
    if (!path) return no('There is no dry ground for tracks here.')
    if (path.length < 450) return no('Too short here. Water or hills are in the way.', path.length)
    if (!path.leaves) return no('The line must leave the city on one side.', path.length)
    for (const s of plan.sites) if (path.points.some(([x, z]) => near(s.placed, BUILDS[s.kind].size!, x, z, RAIL_HALF))) return no(`${the(s.kind)} is in the way.`, path.length)
    return { ok: true, text: `${(path.length / 1000).toFixed(1)} km of track.`, cost: buildCost(kind, path.length), moved: 0 }
  }

  const [w, d] = BUILDS[kind].size!
  const { x, z, turn } = placed
  const shape = siteShape(x, z, turn, w, d)
  const reach = plan.radius + (kind === 'airport' ? 640 : kind === 'port' ? 240 : 70)
  if (Math.hypot(x, z) > reach) return no('Too far from the city.')

  // The ground itself
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  let [low, high, wet, border] = [Infinity, -Infinity, 0, false]
  let points = 0
  const [cols, rows] = [Math.ceil(w / 16), Math.ceil(d / 16)]
  for (let i = 0; i <= cols; i++) {
    for (let j = 0; j <= rows; j++) {
      const [p, q] = [(i / cols - 0.5) * w, (j / rows - 0.5) * d]
      const [px, pz] = [x + p * c + q * s, z - p * s + q * c]
      const h = land.height(px, pz)
      points++
      if (h < 1.4) wet++
      else [low, high] = [Math.min(low, h), Math.max(high, h)]
      if ((i % 4 === 0 || i === cols) && !isHome(city, px, pz)) border = true
    }
  }
  if (kind === 'port') {
    const sea = Array.from({ length: 9 }, (_, k) => (k / 8 - 0.5) * w * 0.9).map((p) => [x + p * c - (d / 2) * s, z - p * s - (d / 2) * c])
    if (land.toCoast(x, z) > 60) return no('A port must stand beside the sea.')
    if (sea.some(([a, b]) => land.toCoast(a, b) > 8 || land.height(a, b) > 1)) return no('The coast is too crooked here for ships.')
    if (wet / points > 0.62) return no('Too much of this is open water.')
    if (land.toRiver(x, z) < 90) return no('The river mouth must stay open.')
    if (high > 12) return no('The coast is too steep here.')
  } else if (wet) return no('There is water here.')
  if (border) return no('This crosses your border.')
  if (kind !== 'port' && high - low > (kind === 'airport' ? PLACING.steepestAirport : PLACING.steepest)) return no('The ground is too steep here.')

  // What stands here already
  for (const o of plan.sites) if (overlap(shape, o.shape)) return no(`${the(o.kind)} is in the way.`)
  if (plan.rail && kind !== 'station' && plan.rail.points.some(([a, b]) => near(placed, [w, d], a, b, 9))) return no('The railway line is in the way.')
  for (const r of plan.roads) {
    if (!r.main || !growth.roads.has(r.id)) continue
    if (r.points.some(([a, b]) => near(placed, [w, d], a, b, r.half + 1))) return no('A main road is in the way.')
  }
  if (plan.crossings.some((k) => near(placed, [w, d], ...k.a, 12) || near(placed, [w, d], ...k.b, 12))) return no('Keep this free for a bridge.')

  const small = siteShape(x, z, turn, w - 3, d - 3)
  const cleared: Shape[] = []
  for (const q of growth.ground.keys()) {
    const s = plan.shapes.get(q)!
    if (Math.hypot(s[0][0] - x, s[0][1] - z) < Math.hypot(w, d) / 2 + 90 && overlap(small, s)) cleared.push(s)
  }
  const away = growth.buildings.filter((b) => cleared.some((s) => insideShape(s, b.x, b.z))).map((b) => b.id)
  const moved = away.length
  return { ok: true, text: moved ? `${moved} ${moved === 1 ? 'building' : 'buildings'} will move away.` : '', cost: buildCost(kind, 0, moved), moved, away }
}

const the = (kind: Kind) => (kind === 'office' ? "The PM's office" : kind === 'defence' ? 'Defence HQ' : `The ${BUILDS[kind].name.toLowerCase()}`)

/** Is a point on this piece of ground, or closer to it than more metres? */
function near(p: Pick<Placed, 'x' | 'z' | 'turn'>, [w, d]: [number, number], x: number, z: number, more: number) {
  const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)]
  const [dx, dz] = [x - p.x, z - p.z]
  return Math.abs(dx * c - dz * s) < w / 2 + more && Math.abs(dx * s + dz * c) < d / 2 + more
}

/** The nearest good place around the finger, so nobody has to aim to the metre. */
export function settle(g: Ground, kind: Kind, x: number, z: number, more: number, reach: number) {
  const first = snap(g, kind, x, z, more)
  if (!first) return null
  let best = { placed: first, check: checkPlace(g, first) }
  if (best.check.ok || isBridge(kind) || kind === 'rail' || kind === 'rail_bridge') return best
  for (let r = 8; r <= reach; r += 8) {
    const count = Math.max(8, Math.round(r / 3))
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2
      const placed = snap(g, kind, x + Math.cos(a) * r, z + Math.sin(a) * r, more)!
      const check = checkPlace(g, placed)
      if (check.ok) return { placed, check }
    }
  }
  return best
}

/** A good place to begin with, so that the preview is green from the start where that is possible. */
export function suggest(g: Ground, kind: Kind, x: number, z: number): { placed: Placed; check: PlaceCheck; more: number } | null {
  const { plan } = g
  if (isBridge(kind)) {
    // The bridge that opens the most land.
    const best = plan.crossings.filter((c) => !c.built).sort((a, b) => b.opens - a.opens || Math.hypot(...a.middle) - Math.hypot(...b.middle))[0]
    const r = best && settle(g, kind, ...best.middle, 0, 0)
    return r ? { ...r, more: 0 } : null
  }
  if (kind === 'rail_bridge') {
    const r = settle(g, kind, x, z, 0, 0)
    return r && { ...r, more: 0 }
  }
  if (kind === 'rail') {
    const found = railLines(plan.radius)
      .map((line) => {
        const { along, n } = readLine(line)
        const place = along ? plan.at(0, n * V.blockShort) : plan.at(n * V.blockLong, 0)
        const more = along ? 0 : Math.PI / 2
        const placed = snap(g, kind, ...place, more)!
        return { placed, check: checkPlace(g, placed), more, far: Math.abs(n) * (along ? V.blockShort : V.blockLong) }
      })
      .sort((a, b) => Number(b.check.ok) - Number(a.check.ok) || Math.abs(a.far - plan.radius * 0.45) - Math.abs(b.far - plan.radius * 0.45))
    return found[0] ?? null
  }
  if (kind === 'airport') {
    let best: { placed: Placed; check: PlaceCheck; more: number; score: number } | null = null
    // From near to far, until nothing better can come.
    for (let d = plan.radius + 60; d < plan.radius + 640 && (!best || d < best.score); d += 80) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2
        if (g.land.height(Math.cos(a) * d, Math.sin(a) * d) < 2) continue
        for (const more of [0, Math.PI / 4, Math.PI / 2, -Math.PI / 4]) {
          const placed = snap(g, kind, Math.cos(a) * d, Math.sin(a) * d, more)!
          const check = checkPlace(g, placed)
          if (!check.ok) continue
          // The terminal looks at the city.
          if (Math.sin(placed.turn) * placed.x + Math.cos(placed.turn) * placed.z > 0) placed.turn += Math.PI
          const score = d + check.moved * 40
          if (!best || score < best.score) best = { placed, check, more: placed.turn - plan.turnAt(...plan.from(placed.x, placed.z)), score }
        }
      }
    }
    if (best) return best
  }
  if (kind === 'port') {
    let best: { placed: Placed; check: PlaceCheck; score: number } | null = null
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * Math.PI * 2
      for (let d = 60; d < plan.radius + 260; d += 30) {
        if (g.land.toCoast(Math.cos(a) * d, Math.sin(a) * d) > 24) continue
        const placed = snap(g, kind, Math.cos(a) * d, Math.sin(a) * d, 0)!
        const check = checkPlace(g, placed)
        const score = Math.hypot(placed.x, placed.z) + (check.ok ? 0 : 5000)
        if (!best || score < best.score) best = { placed, check, score }
        break
      }
    }
    return best && { ...best, more: 0 }
  }
  // Its front looks at the nearest street.
  const streets = plan.roads.filter((r) => g.growth.roads.has(r.id)).flatMap((r) => r.points.filter((_, n) => n % 2).map(([a, b]) => [a, b, r.half]))
  let best: { placed: Placed; check: PlaceCheck; more: number; score: number } | null = null
  for (const more of kind === 'station' ? [0] : [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const r = settle(g, kind, x, z, more, 260)
    if (!r) continue
    const d = BUILDS[kind].size![1]
    const [fx, fz] = [r.placed.x + Math.sin(r.placed.turn) * (d / 2), r.placed.z + Math.cos(r.placed.turn) * (d / 2)]
    const street = Math.min(60, ...streets.map(([a, b, half]) => Math.hypot(a - fx, b - fz) - half))
    const score = (r.check.ok ? 0 : 5000) + street * 3 + Math.hypot(r.placed.x - x, r.placed.z - z) + r.check.moved * 3
    if (!best || score < best.score) best = { ...r, more, score }
  }
  return best
}

/** These are loud or dirty, so they stand at the edge of the city. */
const AT_EDGE = ['power', 'water', 'cleaning', 'factory']

/** Places for services that were paid for on the map. Where nothing fits, there is no answer for that one. */
export function findPlaces(g: Ground, kinds: Kind[]): Placed[] {
  const found: Placed[] = []
  const far = g.growth.buildings.map((b) => Math.hypot(b.x, b.z)).sort((a, b) => a - b)
  const reach = Math.max(120, far[Math.floor(far.length * 0.9)] ?? 0)
  let { plan } = g
  kinds.forEach((kind, k) => {
    const edge = AT_EDGE.includes(kind)
    let best: { placed: Placed; score: number } | null = null
    const tries = 5
    for (let n = 0; n < tries; n++) {
      const a = ((n + hash(k, g.city.seed)) / tries) * Math.PI * 2
      const d = edge ? reach + 50 : reach * (0.3 + 0.3 * hash(n, k, g.city.seed))
      const r = suggest({ ...g, plan }, kind, Math.cos(a) * d, Math.sin(a) * d)
      if (!r?.check.ok) continue
      const score = r.check.moved * 12 + Math.abs(Math.hypot(r.placed.x, r.placed.z) - d)
      if (!best || score < best.score) best = { placed: r.placed, score }
    }
    if (!best) return
    found.push(best.placed)
    // The next one keeps clear of it.
    plan = { ...plan, sites: [...plan.sites, makeSite(best.placed)] }
  })
  return found
}
