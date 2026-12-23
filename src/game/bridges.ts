import { BRIDGE } from './balance'
import type { City, Placed } from './game'
import { hash } from './noise'

export type BridgeType = keyof typeof BRIDGE.types
export const BRIDGE_TYPES = Object.keys(BRIDGE.types) as BridgeType[]
/** Heavy trains need a stiff bridge. Long cables bend too much. */
export const RAIL_TYPES: BridgeType[] = ['truss', 'arch', 'beam']

/** What is saved. Everything about how the bridge looks comes from its type and its seed. */
export interface BridgeMark {
  type: BridgeType
  seed: number
  name: string
}

/** The seven things that make a bridge look like no other. Each one is the number of a choice. */
export interface Design {
  type: BridgeType
  seed: number
  shape: number
  height: number
  pattern: number
  curve: number
  rail: number
  colour: number
  lights: number
}
export const FEATURES = ['shape', 'height', 'pattern', 'curve', 'rail', 'colour', 'lights'] as const
type Feature = (typeof FEATURES)[number]

const RAILS = ['plain bars', 'crossed bars', 'long rails', 'stone railings', 'glass railings', 'round loops']
export const COLOURS = [
  ['brick red', '#ad3f2b'], ['white', '#eeece6'], ['sea green', '#35806f'], ['sky blue', '#5c9cc4'], ['black', '#30373b'], ['gold', '#cf9d33'],
  ['deep blue', '#234a86'], ['sand', '#dcc592'], ['plum', '#74406a'], ['olive', '#6e7a3a'], ['silver', '#a7b2b8'], ['rose', '#cf7f8a'],
] as const
const LIGHTS = ['street lamps', 'a blue line of light', 'pearls of light', 'golden lines on the towers', 'a violet line of light', 'small lights in the railing']
/** Words for the choices that depend on the type. */
const WORDS: Record<BridgeType, Record<'shape' | 'height' | 'pattern' | 'curve', string[]>> = {
  susp: {
    shape: ['Stone gates', 'Steel towers', 'Stepped towers', 'Leaning towers', 'Towers with domes'],
    height: ['low', 'high', 'very high'],
    pattern: ['straight hangers', 'zigzag hangers', 'extra fans of cable', 'a net of hangers'],
    curve: ['a deep curve', 'a flat curve', 'side spans without hangers'],
  },
  cable: {
    shape: ['A towers', 'Straight twin masts', 'Wishbone towers', 'Diamond towers', 'Ring towers'],
    height: ['low', 'high', 'very high'],
    pattern: ['a fan of cables', 'cables like a harp', 'a half fan', 'crossed cables'],
    curve: ['two towers', 'one tower in the middle', 'one tower that leans back'],
  },
  arch: {
    shape: ['Square ribs', 'Round tubes', 'Ribs that lean together', 'Open steel ribs', 'Old stone arches'],
    height: ['low', 'high', 'very high'],
    pattern: ['straight hangers', 'a net of hangers', 'zigzag hangers', 'pairs of hangers'],
    curve: ['one round arch', 'one flat arch', 'two arches'],
  },
  truss: {
    shape: ['Straight ends', 'Sloping ends', 'Stone gates', 'Gates with domes', 'A roof of crossed beams'],
    height: ['low', 'high', 'very high'],
    pattern: ['slanted beams', 'triangles', 'big crosses', 'K beams'],
    curve: ['a flat top', 'a round top', 'peaks over the piers'],
  },
  beam: {
    shape: ['Solid piers', 'Twin columns', 'V piers', 'T piers', 'Round piers'],
    height: ['many short spans', 'middle spans', 'long spans'],
    pattern: ['smooth sides', 'ribs on the sides', 'fins on the sides', 'open sides'],
    curve: ['a straight line below', 'a soft wave below', 'deep arches below'],
  },
}
/** The old stone arches have no ribs or hangers. */
const STONE = {
  shape: WORDS.arch.shape,
  height: ['plain piers', 'small domes on the piers', 'towers with domes on the piers'],
  curve: ['middle arches', 'wide arches', 'many narrow arches'],
  pattern: ['smooth walls', 'round windows over the piers', 'small round holes', 'a brick line along the wall'],
}
const COUNT: Record<Feature, number> = { shape: 5, height: 3, pattern: 4, curve: 3, rail: RAILS.length, colour: COLOURS.length, lights: LIGHTS.length }

/** The same seed always gives the same bridge. */
export function designOf({ type, seed }: Pick<BridgeMark, 'type' | 'seed'>): Design {
  const pick = (f: Feature, n: number) => Math.min(COUNT[f] - 1, Math.floor(hash(seed * 0.618 + n * 37.7, n * 5.3 + (seed % 991)) * COUNT[f]))
  return { type, seed, ...(Object.fromEntries(FEATURES.map((f, n) => [f, pick(f, n)])) as Record<Feature, number>) }
}

/** The features that are clearly different. Towers, patterns and curves of two types are never alike. */
export const differences = (a: Design, b: Design) => FEATURES.filter((f) => a[f] !== b[f] || (a.type !== b.type && (f === 'shape' || f === 'pattern' || f === 'curve')))

/** All bridges of the country. */
export const allBridges = (game: { cities: Pick<City, 'placed'>[] }) => game.cities.flatMap((c) => c.placed.flatMap((p) => (p.bridge ? [designOf(p.bridge)] : [])))

/** New designs that look like no bridge in the country, and not like each other. */
export function newDesigns(others: Design[], type: BridgeType, seed: number, count: number = BRIDGE.designs): Design[] {
  const found: Design[] = []
  let best: { design: Design; least: number } | null = null
  for (let n = 0; found.length < count && n < BRIDGE.tries; n++) {
    const design = designOf({ type, seed: Math.floor(hash(seed * 0.37 + n * 1.13, n * 7.7 + type.length) * 1e9) })
    const least = Math.min(FEATURES.length, ...[...others, ...found].map((o) => differences(design, o).length))
    if (least >= BRIDGE.different) found.push(design)
    else if (!best || least > best.least) best = { design, least }
  }
  // After thousands of bridges there may be nothing really new.
  while (found.length < count && best) found.push(best.design)
  return found
}

/** One line about the design. */
export function describe(d: Design) {
  const w = d.type === 'arch' && d.shape === 4 ? STONE : WORDS[d.type]
  const first = w.shape[d.shape]
  return `${first}, ${w.height[d.height]}, ${w.curve[d.curve]}, ${w.pattern[d.pattern]}. ${COLOURS[d.colour][0][0].toUpperCase()}${COLOURS[d.colour][0].slice(1)}, with ${RAILS[d.rail]}. At night: ${LIGHTS[d.lights]}.`
}

/** How well a type fits this length, 0 to 1. */
export function fits(type: BridgeType, length: number) {
  const [from, to] = BRIDGE.types[type].best
  return length < from ? Math.max(0, 1 - (from - length) / from) : length > to ? Math.max(0, 1 - (length - to) / to) : 1
}
/** The types that suit this length, the best first. */
export const suited = (length: number, types: BridgeType[] = BRIDGE_TYPES) =>
  types.filter((t) => fits(t, length) === 1).sort((a, b) => Math.abs(length - middle(a)) / middle(a) - Math.abs(length - middle(b)) / middle(b))
const middle = (t: BridgeType) => (BRIDGE.types[t].best[0] + BRIDGE.types[t].best[1]) / 2

const NAMES = ['Noor', 'Mehtab', 'Dosti', 'Azadi', 'Sitara', 'Firoza', 'Shama', 'Zeenat', 'Umeed', 'Mohabbat', 'Subah', 'Gulzar', 'Chandni', 'Sukoon', 'Kohinoor', 'Darya', 'Saheli', 'Zafar', 'Naseem', 'Rahat', 'Parwaz', 'Shaheen', 'Bahar', 'Anmol']
/** A name that no other bridge has. */
export function bridgeName(game: { cities: Pick<City, 'placed'>[] }, seed: number) {
  const used = new Set(game.cities.flatMap((c) => c.placed.map((p) => p.bridge?.name)))
  for (let n = 0; n < NAMES.length; n++) {
    const name = `Pul-e-${NAMES[(seed + n * 5) % NAMES.length]}`
    if (!used.has(name)) return name
  }
  return `Pul ${used.size}`
}

export const isAnyBridge = (kind: string) => kind.startsWith('bridge_') || kind === 'rail_bridge'
export const typeOf = (p: Pick<Placed, 'kind' | 'bridge'>): BridgeType => p.bridge?.type ?? (p.kind === 'rail_bridge' ? 'truss' : (p.kind.slice(7) as BridgeType))

/** Bridges from before the designs get one each. */
export function giveDesigns<G extends { cities: City[] }>(game: G): G {
  if (!game.cities.some((c) => c.placed.some((p) => isAnyBridge(p.kind) && !p.bridge))) return game
  let next = game
  for (const c of game.cities) {
    for (const p of c.placed) {
      if (!isAnyBridge(p.kind) || p.bridge) continue
      const seed = Math.round(Math.abs(p.x * 13 + p.z * 7)) + c.seed
      const [design] = newDesigns(allBridges(next), typeOf(p), seed, 1)
      const bridge: BridgeMark = { type: design.type, seed: design.seed, name: bridgeName(next, seed) }
      next = { ...next, cities: next.cities.map((o) => (o.id === c.id ? { ...o, placed: o.placed.map((q) => (q.line === p.line && q.kind === p.kind ? { ...q, bridge } : q)) } : o)) }
    }
  }
  return next
}
