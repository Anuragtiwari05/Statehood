/** Smooth paths on the map: railways, rivers, roads and ship routes. */

export interface Vec2 {
  x: number
  z: number
}

export interface Path {
  points: Vec2[]
  length: number
  step: number
  closed: boolean
  box: { x0: number; x1: number; z0: number; z1: number }
}

function catmull(a: number, b: number, c: number, d: number, t: number) {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)
}

/** Turn a few corner points into evenly spaced points on a smooth curve. */
export function makePath(corners: [number, number][], closed: boolean, spacing = 0.25): Path {
  const n = corners.length
  const at = (i: number) => (closed ? corners[(i + n) % n] : corners[Math.max(0, Math.min(n - 1, i))])
  const dense: Vec2[] = []
  const segments = closed ? n : n - 1
  for (let i = 0; i < segments; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < 60; k++) {
      dense.push({ x: catmull(a[0], b[0], c[0], d[0], k / 60), z: catmull(a[1], b[1], c[1], d[1], k / 60) })
    }
  }
  const last = closed ? corners[0] : corners[n - 1]
  dense.push({ x: last[0], z: last[1] })

  const cumulative = [0]
  for (let i = 1; i < dense.length; i++) {
    cumulative.push(cumulative[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z))
  }
  const length = cumulative[cumulative.length - 1]
  const count = Math.max(2, Math.round(length / spacing))
  const step = length / count
  const points: Vec2[] = []
  let j = 1
  for (let i = 0; i < (closed ? count : count + 1); i++) {
    const s = i * step
    while (j < cumulative.length - 1 && cumulative[j] < s) j++
    const span = cumulative[j] - cumulative[j - 1] || 1
    const t = Math.min(1, (s - cumulative[j - 1]) / span)
    points.push({
      x: dense[j - 1].x + (dense[j].x - dense[j - 1].x) * t,
      z: dense[j - 1].z + (dense[j].z - dense[j - 1].z) * t,
    })
  }
  const xs = points.map((p) => p.x)
  const zs = points.map((p) => p.z)
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
  return { points, length, step, closed, box }
}

/** Closest point of a path. A coarse pass first, then a fine one near the best hit. */
export function nearest(path: Path, x: number, z: number) {
  const pts = path.points
  const n = pts.length
  const stride = 6
  let best = 0
  let bestD = Infinity
  const test = (i: number) => {
    const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  for (let i = 0; i < n; i += stride) test(i)
  const centre = best
  for (let k = -stride; k <= stride; k++) {
    const i = centre + k
    if (path.closed) test((i + n) % n)
    else if (i >= 0 && i < n) test(i)
  }
  return { index: best, distance: Math.sqrt(bestD) }
}

/** Like nearest, but gives up at once when the path is further away than the limit. */
export function nearestWithin(path: Path, x: number, z: number, limit: number) {
  const b = path.box
  if (x < b.x0 - limit || x > b.x1 + limit || z < b.z0 - limit || z > b.z1 + limit) return { index: 0, distance: Infinity }
  return nearest(path, x, z)
}

/** Position and direction at distance s along a path. */
export function pointAt(path: Path, s: number) {
  const n = path.points.length
  let f = s / path.step
  if (path.closed) f = ((f % n) + n) % n
  else f = Math.max(0, Math.min(n - 1.0001, f))
  const i = Math.floor(f)
  const t = f - i
  const a = path.points[i]
  const b = path.points[path.closed ? (i + 1) % n : i + 1]
  const dx = b.x - a.x
  const dz = b.z - a.z
  const len = Math.hypot(dx, dz) || 1
  return { index: i, t, x: a.x + dx * t, z: a.z + dz * t, dx: dx / len, dz: dz / len }
}
