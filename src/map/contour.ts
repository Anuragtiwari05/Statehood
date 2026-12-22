/** Finds smooth lines where a grid of numbers crosses a level. Used for coasts and borders. */

export interface Grid {
  size: number
  /** Map position of the first point, and the distance between points. */
  start: number
  step: number
  values: Float32Array
}

/** Several grids from one calculation. */
export function makeGrids(count: number, size: number, half: number, value: (x: number, z: number) => number[]): Grid[] {
  const step = (2 * half) / (size - 1)
  const grids = Array.from({ length: count }, () => ({ size, start: -half, step, values: new Float32Array(size * size) }))
  for (let k = 0; k < size * size; k++) {
    const v = value((k % size) * step - half, Math.floor(k / size) * step - half)
    for (let n = 0; n < count; n++) grids[n].values[k] = v[n]
  }
  return grids
}

export function makeGrid(size: number, half: number, value: (x: number, z: number, i: number) => number): Grid {
  const step = (2 * half) / (size - 1)
  const values = new Float32Array(size * size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) values[j * size + i] = value(i * step - half, j * step - half, j * size + i)
  }
  return { size, start: -half, step, values }
}

export function sample(grid: Grid, x: number, z: number) {
  const max = grid.size - 1.001
  const u = Math.min(max, Math.max(0, (x - grid.start) / grid.step))
  const v = Math.min(max, Math.max(0, (z - grid.start) / grid.step))
  const i = Math.floor(u)
  const j = Math.floor(v)
  const k = j * grid.size + i
  const a = grid.values
  const top = a[k] + (a[k + 1] - a[k]) * (u - i)
  const low = a[k + grid.size] + (a[k + grid.size + 1] - a[k + grid.size]) * (u - i)
  return top + (low - top) * (v - j)
}

export type Line = [number, number][]

export function contour(grid: Grid, level = 0): Line[] {
  const { size, start, step, values } = grid
  // Every crossing sits on one grid edge. Edges are numbered so that neighbouring cells find each other.
  const links = new Map<number, number[]>()
  const spots = new Map<number, [number, number]>()
  const across = (i: number, j: number) => (j * size + i) * 2
  const down = (i: number, j: number) => (j * size + i) * 2 + 1
  const spot = (edge: number, i: number, j: number, i2: number, j2: number) => {
    if (!spots.has(edge)) {
      const a = values[j * size + i] - level
      const b = values[j2 * size + i2] - level
      const t = a / (a - b)
      spots.set(edge, [start + (i + (i2 - i) * t) * step, start + (j + (j2 - j) * t) * step])
    }
    return edge
  }
  const join = (a: number, b: number) => {
    links.set(a, [...(links.get(a) ?? []), b])
    links.set(b, [...(links.get(b) ?? []), a])
  }
  for (let j = 0; j < size - 1; j++) {
    for (let i = 0; i < size - 1; i++) {
      const k = j * size + i
      const a = values[k] > level
      const b = values[k + 1] > level
      const c = values[k + size + 1] > level
      const d = values[k + size] > level
      if (a === b && b === c && c === d) continue
      const edges: number[] = []
      if (a !== b) edges.push(spot(across(i, j), i, j, i + 1, j))
      if (b !== c) edges.push(spot(down(i + 1, j), i + 1, j, i + 1, j + 1))
      if (c !== d) edges.push(spot(across(i, j + 1), i, j + 1, i + 1, j + 1))
      if (d !== a) edges.push(spot(down(i, j), i, j, i, j + 1))
      join(edges[0], edges[1])
      if (edges.length === 4) join(edges[2], edges[3])
    }
  }
  const lines: Line[] = []
  const used = new Set<number>()
  const walk = (from: number) => {
    const line: Line = []
    let at: number | undefined = from
    while (at !== undefined && !used.has(at)) {
      used.add(at)
      line.push(spots.get(at)!)
      at = links.get(at)!.find((n) => !used.has(n))
    }
    return line
  }
  // Open lines first, from their ends, then the closed rings.
  for (const [edge, next] of links) if (next.length === 1 && !used.has(edge)) lines.push(walk(edge))
  for (const edge of links.keys()) {
    if (used.has(edge)) continue
    const ring = walk(edge)
    ring.push(ring[0])
    lines.push(ring)
  }
  return lines.filter((l) => l.length > 16).map(smooth)
}

/** Round off corners. */
function smooth(line: Line): Line {
  const closed = line[0] === line[line.length - 1]
  const out: Line = closed ? [] : [line[0]]
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]]
    out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
  }
  out.push(closed ? out[0] : line[line.length - 1])
  return out
}

export function toPath(lines: Line[]) {
  const path = new Path2D()
  for (const line of lines) {
    line.forEach(([x, z], i) => (i ? path.lineTo(x, z) : path.moveTo(x, z)))
    if (line[0] === line[line.length - 1]) path.closePath()
  }
  return path
}
