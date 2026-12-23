import { create } from 'zustand'
import { CITY, TIME } from '../game/balance'
import { advance, expandCity, foundCity, makeBigger, newGame, orderService, passTimeAway, placeBuilding, removeBuilding, settleWaiting, suggestSite, type AwayReport, type Game, type Placed } from '../game/game'
import { bestRoute, buildRailway, closeRailway, drawnRoute, shorterLines, whyNoLine } from '../game/railway'
import { listen } from '../game/demands'
import { buildWork, type WorkKind } from '../game/works'
import { coastDistance } from '../game/land'
import { atWar } from '../game/nations'
import { deleteSave, readPeace, readSave, writePeace, writeSave } from '../game/save'
import { moveWar, sendArmy, siteAt } from '../game/war'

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
export type Room = 'all' | 'world' | 'vote' | 'states' | 'parliament' | 'office' | 'bank' | 'finance' | 'revenue' | 'court' | 'defence'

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
  /** The army that waits for an order, and the place of a country that the player tapped. */
  army: number | null
  site: string | null
  /** The map shows people on the move. */
  walkers: boolean
  setWalkers: (walkers: boolean) => void
  /** The leader on the phone. */
  call: number | null
  /** The city whose station or airport the player is in, and which of the two. */
  station: number | null
  hall: 'station' | 'airport'
  /** The government room that is open. The clock stops meanwhile. */
  room: Room | null
  /** The city that is open in 3D. */
  inside: number | null
  /** The player looks for a place for a building. The clock stops meanwhile. */
  placing: boolean
  /** The player only looks. Every menu, card and button is hidden. */
  bare: boolean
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
  setBare: (bare: boolean) => void
  openStation: (city: number | null, hall?: 'station' | 'airport') => void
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
  /** Open the phone, with a leader or with the list. */
  phone: (leader: number | null) => void
  tapArmy: (id: number) => void
  tapSite: (id: string) => void
  /** The country as it was before the war. */
  goBack: () => Promise<boolean>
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

const nothing = { spot: null, selected: null, railway: null, work: null, army: null, site: null }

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

  /** Keep the country as it was before a war begins. */
  const keepPeace = (before: Game, after: Game) => {
    if (!atWar(before) && atWar(after)) writePeace(before).catch(() => {})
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
    army: null,
    site: null,
    walkers: !globalThis.localStorage || localStorage.getItem('statehood-walkers') !== 'off',
    setWalkers: (walkers) => {
      set({ walkers })
      try {
        localStorage.setItem('statehood-walkers', walkers ? 'on' : 'off')
      } catch {
        // Only this visit then.
      }
    },
    call: null,
    room: null,
    station: null,
    hall: 'station',
    inside: null,
    placing: false,
    bare: false,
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
      if (!ready || !speed || draft || line || placing || room || report || game.world.lost !== null) return
      const days = (seconds * speed) / TIME.secondsPerDay
      // Armies walk and letters come only while somebody plays.
      const next = moveWar(advance(game, days), days)
      const now = Math.floor(next.day) === Math.floor(game.day) ? next : listen(next)
      keepPeace(game, now)
      set({ game: now })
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
    tapLand: (x, z) => {
      const { army, game } = get()
      // An army goes to the tapped land.
      if (army !== null && game.world.armies.some((a) => a.id === army)) {
        if (coastDistance(x, z) > 0.2) get().act((g) => sendArmy(g, army, `at:${x.toFixed(2)}:${z.toFixed(2)}`))
        return
      }
      set({ ...nothing, spot: { x, z } })
    },
    tapWork: (id) => set({ ...nothing, work: id }),
    tapArmy: (id) => {
      const { army, game } = get()
      const [own, tapped] = [army, id].map((k) => game.world.armies.find((a) => a.id === k))
      if (own?.owner === 0 && tapped && tapped.owner > 0 && game.world.nations[tapped.owner - 1].war !== null) get().act((g) => sendArmy(g, own.id, `army:${id}`))
      else set({ ...nothing, army: id })
    },
    tapSite: (id) => {
      const { army, game } = get()
      const own = game.world.armies.find((a) => a.id === army && a.owner === 0)
      const place = siteAt(game, id)
      if (own && place && (place.owner === 0 || game.world.nations[place.owner - 1].war !== null)) get().act((g) => sendArmy(g, own.id, id))
      else set({ ...nothing, site: id })
    },
    phone: (call) => set({ call, room: 'world' }),
    goBack: async () => {
      const old = await readPeace().catch(() => null)
      if (!old) return false
      // Nobody has to run into the same war again on the same day.
      const news = old.world.news.map((e) => ({ ...e, day: Math.floor(old.day) }))
      set({ ...nothing, room: null, inside: null, placing: false, game: { ...old, gov: { ...old.gov, tension: old.gov.tension.map((t) => Math.max(0, t - 12)) }, world: { ...old.world, news, lost: null } } })
      save()
      return true
    },
    buildWork: (kind) => {
      const { spot, game } = get()
      if (spot && get().act((g) => buildWork(g, kind, spot.x, spot.z))) set({ spot: null, work: game.nextId })
    },
    openRoom: (room) => set({ room, ...(room !== 'world' && { call: null }) }),
    act: (rule) => {
      const next = rule(get().game)
      if (!next) return false
      keepPeace(get().game, next)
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
      else set({ ...nothing, selected: id })
    },
    clear: () => set({ ...nothing, draft: null, line: null, away: null }),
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
    enter: (id) => set({ ...nothing, inside: id, selected: id, draft: null, line: null }),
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
    setBare: (bare) => set({ bare }),
    openStation: (station, hall = 'station') => set({ station, hall }),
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
      set({ game: fresh(), speed: 1, ...nothing, draft: null, line: null, call: null, room: null, inside: null, placing: false, away: null, born: new Map() })
    },
    startLine: (from) => set({ line: { from, to: null, points: null, byHand: false, trace: null, text: '' }, ...nothing }),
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
    tapRailway: (id) => set({ ...nothing, railway: id }),
    closeLine: (id) => {
      const next = closeRailway(get().game, id)
      if (!next) return
      set({ game: next, railway: null })
      save()
    },
  }
})

if (import.meta.env.MODE !== 'production') Object.assign(window, { statehood: useGame })
// After a change in the rules the page starts again from the save. Two copies of the game must never run beside each other.
import.meta.hot?.accept(() => location.reload())
