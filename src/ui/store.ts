import { create } from 'zustand'
import { CITY, TIME } from '../game/balance'
import { advance, expandCity, foundCity, makeBigger, newGame, orderService, passTimeAway, placeBuilding, removeBuilding, settleWaiting, suggestSite, type AwayReport, type Game, type Placed } from '../game/game'
import { bestRoute, buildRailway, closeRailway, drawnRoute, shorterLines, whyNoLine } from '../game/railway'
import { listen } from '../game/demands'
import { buildWork, type WorkKind } from '../game/works'
import { deleteSave, readSave, writeSave } from '../game/save'

export interface Draft {
  x: number
  z: number
  radius: number
  name: string
}

/** A railway that is being planned. */
export interface LineDraft {
  from: number
  to: number | null
  points: [number, number][] | null
  /** Drawn by the player, not found by the game. */
  byHand: boolean
  /** The finger is drawing right now. */
  trace: [number, number][] | null
  /** Why the last try did not work. */
  text: string
}

/** Where the player is inside the government. */
export type Room = 'all' | 'parliament' | 'office' | 'bank' | 'finance' | 'revenue' | 'court' | 'defence'

interface State {
  ready: boolean
  game: Game
  speed: number
  /** Empty land the player tapped. */
  spot: { x: number; z: number } | null
  /** The city being planned. The clock stops meanwhile. */
  draft: Draft | null
  selected: number | null
  /** The railway being planned. The clock stops meanwhile. */
  line: LineDraft | null
  /** The railway the player tapped. */
  railway: number | null
  /** The farm or mine the player tapped. */
  work: number | null
  /** The government room that is open. The clock stops meanwhile. */
  room: Room | null
  /** The city that is open in 3D. */
  inside: number | null
  /** The player looks for a place for a building. The clock stops meanwhile. */
  placing: boolean
  away: AwayReport | null
  /** False when this browser does not let the game save. */
  saving: boolean
  /** When each new city was built, for its little landing. */
  born: Map<number, number>

  load: () => Promise<void>
  save: () => void
  tick: (seconds: number) => void
  leave: () => void
  comeBack: () => void
  setSpeed: (speed: number) => void
  tapLand: (x: number, z: number) => void
  tapCity: (id: number) => void
  clear: () => void
  startDraft: () => void
  /** Let the game pick a good place, ready to name. */
  suggest: () => void
  changeDraft: (change: Partial<Draft>) => void
  build: () => void
  enter: (id: number) => void
  goOut: () => void
  expand: (id: number) => void
  setPlacing: (placing: boolean) => void
  /** True when it is built and paid. */
  place: (id: number, placed: Placed, cost: number) => boolean
  remove: (id: number, placed: Placed) => void
  /** Build a service from the map. */
  order: (id: number, kind: string) => void
  enlarge: (id: number, kind: string) => void
  restart: () => void
  tapWork: (id: number) => void
  buildWork: (kind: WorkKind) => void
  openRoom: (room: Room | null) => void
  /** Do something with the rules, and keep it. False when the rules say no. */
  act: (rule: (game: Game) => Game | null) => boolean
  /** Give new services their place in the 3D city. */
  settle: (id: number, found: Placed[]) => void
  startLine: (from: number) => void
  /** Choose the city at the other end. The game finds the best way, or uses the drawn one. */
  joinLine: (to: number, drawn?: [number, number][]) => void
  traceLine: (trace: [number, number][] | null) => void
  buildLine: () => void
  tapRailway: (id: number) => void
  closeLine: (id: number) => void
}

/** Only tell the player about an absence that lasted at least this many seconds. */
const WORTH_TELLING = 120
let leftAt = 0
/** Each new country gets its own weather. */
const fresh = () => newGame(Math.floor(Math.random() * 1e9))

export const useGame = create<State>((set, get) => {
  const save = () => {
    if (!get().ready) return
    writeSave(get().game).then(
      () => get().saving || set({ saving: true }),
      () => set({ saving: false }),
    )
  }
  const away = (game: Game, seconds: number) => {
    const result = passTimeAway(game, seconds)
    const tell = seconds >= WORTH_TELLING && game.cities.length > 0
    return { game: result.game, ...(tell && { away: result.report }) }
  }

  return {
    ready: false,
    game: fresh(),
    speed: 1,
    spot: null,
    draft: null,
    selected: null,
    line: null,
    railway: null,
    work: null,
    room: null,
    inside: null,
    placing: false,
    away: null,
    saving: true,
    born: new Map(),

    load: async () => {
      if (get().ready) return
      try {
        const file = await readSave()
        set({ ready: true, ...(file && away(file.game, (Date.now() - file.savedAt) / 1000)) })
      } catch {
        set({ ready: true, saving: false })
      }
    },
    save,
    tick: (seconds) => {
      const { ready, speed, draft, line, placing, room, away: report, game } = get()
      if (!ready || !speed || draft || line || placing || room || report) return
      const next = advance(game, (seconds * speed) / TIME.secondsPerDay)
      // Letters come once a day, and only while somebody plays.
      set({ game: Math.floor(next.day) === Math.floor(game.day) ? next : listen(next) })
    },
    leave: () => {
      leftAt = Date.now()
      save()
    },
    comeBack: () => {
      if (leftAt && get().ready) set(away(get().game, (Date.now() - leftAt) / 1000))
      leftAt = 0
    },
    setSpeed: (speed) => set({ speed }),
    tapLand: (x, z) => set({ spot: { x, z }, selected: null, railway: null, work: null }),
    tapWork: (id) => set({ work: id, spot: null, selected: null, railway: null }),
    buildWork: (kind) => {
      const { spot, game } = get()
      if (spot && get().act((g) => buildWork(g, kind, spot.x, spot.z))) set({ spot: null, work: game.nextId })
    },
    openRoom: (room) => set({ room }),
    act: (rule) => {
      const next = rule(get().game)
      if (!next) return false
      set({ game: next })
      save()
      return true
    },
    settle: (id, found) => {
      set({ game: settleWaiting(get().game, id, found) })
      save()
    },
    tapCity: (id) => {
      if (get().line) get().joinLine(id)
      else set({ selected: id, spot: null, railway: null, work: null })
    },
    clear: () => set({ work: null, spot: null, selected: null, draft: null, line: null, railway: null, away: null }),
    startDraft: () => {
      const { spot } = get()
      if (spot) set({ draft: { ...spot, radius: CITY.startRadius, name: '' }, spot: null, selected: null })
    },
    suggest: () => {
      const site = suggestSite(get().game)
      if (site) set({ spot: { x: site.x, z: site.z } })
      get().startDraft()
    },
    changeDraft: (change) => {
      const { draft } = get()
      if (!draft) return
      const next = { ...draft, ...change }
      next.radius = Math.round(Math.min(CITY.maxRadius, Math.max(CITY.minRadius, next.radius)) * 20) / 20
      set({ draft: next })
    },
    build: () => {
      const { game, draft, born } = get()
      const next = draft && foundCity(game, draft)
      if (!next) return
      const id = game.nextId
      set({ game: next, draft: null, selected: id, born: new Map(born).set(id, performance.now()) })
      save()
    },
    enter: (id) => set({ work: null, inside: id, selected: id, spot: null, draft: null, line: null, railway: null }),
    goOut: () => {
      set({ inside: null, placing: false })
      save()
    },
    expand: (id) => {
      const next = expandCity(get().game, id)
      if (!next) return
      set({ game: next })
      save()
    },
    setPlacing: (placing) => set({ placing }),
    place: (id, placed, cost) => {
      let next = placeBuilding(get().game, id, placed, cost)
      if (!next) return false
      if (placed.kind === 'rail_bridge') next = shorterLines(next, id)
      set({ game: next, placing: false })
      save()
      return true
    },
    remove: (id, placed) => {
      const next = removeBuilding(get().game, id, placed)
      if (!next) return
      set({ game: next })
      save()
    },
    order: (id, kind) => {
      const next = orderService(get().game, id, kind)
      if (!next) return
      set({ game: next })
      save()
    },
    enlarge: (id, kind) => {
      const next = makeBigger(get().game, id, kind)
      if (!next) return
      set({ game: next })
      save()
    },
    restart: () => {
      deleteSave().catch(() => {})
      set({ game: fresh(), speed: 1, spot: null, draft: null, selected: null, line: null, railway: null, work: null, room: null, inside: null, placing: false, away: null, born: new Map() })
    },
    startLine: (from) => set({ line: { from, to: null, points: null, byHand: false, trace: null, text: '' }, selected: null, spot: null, railway: null }),
    joinLine: (to, drawn) => {
      const { line, game } = get()
      if (!line || to === line.from) return
      const text = whyNoLine(game, line.from, to)
      if (text) return set({ line: { ...line, to: null, points: null, trace: null, text } })
      const [a, b] = [line.from, to].map((id) => game.cities.find((c) => c.id === id)!)
      const points = drawn ? drawnRoute(a, b, drawn) : bestRoute(game.cities, a, b)
      set({ line: { ...line, to, points, byHand: !!drawn, trace: null, text: points ? '' : `There is no way on dry land to ${b.name}.` } })
    },
    traceLine: (trace) => {
      const { line } = get()
      if (line) set({ line: { ...line, trace } })
    },
    buildLine: () => {
      const { line, game } = get()
      const next = line?.to != null && line.points && buildRailway(game, line.from, line.to, line.points)
      if (!next) return
      set({ game: next, line: null, railway: next.railways.at(-1)!.id })
      save()
    },
    tapRailway: (id) => set({ railway: id, selected: null, spot: null, work: null }),
    closeLine: (id) => {
      const next = closeRailway(get().game, id)
      if (!next) return
      set({ game: next, railway: null })
      save()
    },
  }
})

if (import.meta.env.MODE !== 'production') Object.assign(window, { statehood: useGame })
