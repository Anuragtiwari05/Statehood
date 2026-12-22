import { useMemo } from 'react'
import { LAND } from '../game/balance'
import { makeRandom } from '../game/noise'
import { nearest } from '../game/path'
import { RAIL, ROADS, groundHeight, riverDistance } from '../game/terrain'
import { ball, cyl, instanced, merge, type Item } from './geo'
import { paintMaterial } from './materials'
import { roughHeight } from './heights'
import { forest } from './nature'
import { C } from './palette'

function plant(count: number, half: number, skip: number, seed: number) {
  const random = makeRandom(seed)
  const pines: Item[] = []
  const leafy: Item[] = []
  for (let tries = 0; pines.length + leafy.length < count && tries < count * 40; tries++) {
    const x = (random() * 2 - 1) * half
    const z = (random() * 2 - 1) * half
    if (Math.max(Math.abs(x), Math.abs(z)) < skip) continue
    const rough = roughHeight(x, z)
    if (rough < 0.5) continue
    const f = forest(x, z, rough)
    if (random() > f + (f > 0 ? 0 : 0.012)) continue
    const y = groundHeight(x, z)
    if (y < 0.5) continue
    if (Math.abs(groundHeight(x + 0.4, z) - y) > 0.5 || riverDistance(x, z) < 1.5) continue
    if (half < 30 && (nearest(RAIL, x, z).distance < 1.1 || ROADS.some((r) => nearest(r, x, z).distance < 0.7))) continue
    const size = 0.65 + random() * 0.55
    const shade = Math.round(205 + random() * 50)
    const item = { x, y: y - 0.05, z, sx: size, sy: size * (0.85 + random() * 0.4), sz: size, turn: random() * 6, color: `rgb(${shade},${shade},${Math.round(shade * 0.92)})` }
    if (y > 1.5 || random() < 0.35) pines.push(item)
    else leafy.push(item)
  }
  return { pines, leafy }
}

export function Trees() {
  const meshes = useMemo(() => {
    const trunk = () => cyl(0.045, 0.06, 0.25, 4, 0, 0, 0, C.trunk)
    const pine = merge([trunk(), cyl(0, 0.3, 0.6, 6, 0, 0.18, 0, C.pine), cyl(0, 0.21, 0.5, 6, 0, 0.5, 0, C.pine)])
    const leaf = merge([trunk(), ball(0.29, 0, 0.5, 0, C.leaf), ball(0.18, 0.17, 0.38, 0.08, C.leaf)])
    // Far trees are one simple shape each.
    const farPine = cyl(0, 0.34, 0.95, 5, 0, 0.05, 0, C.pine)
    const farLeaf = cyl(0.16, 0.34, 0.55, 5, 0, 0.08, 0, C.leaf)
    const near = plant(LAND.nearTrees, LAND.detailRadius, 0, 11)
    const far = plant(LAND.farTrees, LAND.halfSize - 4, LAND.detailRadius, 12)
    return [
      instanced(pine, paintMaterial, near.pines),
      instanced(leaf, paintMaterial, near.leafy),
      instanced(farPine, paintMaterial, far.pines),
      instanced(farLeaf, paintMaterial, far.leafy),
    ]
  }, [])
  return meshes.map((m) => <primitive key={m.uuid} object={m} />)
}
