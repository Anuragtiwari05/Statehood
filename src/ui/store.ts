import { create } from 'zustand'
import { CITY, TIME } from '../game/balance'
import { advance, expandCity, foundCity, newGame, passTimeAway, placeBuilding, removeBuilding, suggestSite, type AwayReport, type Game, type Placed } from '../game/game'
import { deleteSave, readSave, writeSave } from '../game/save'

export interface Draft {
  x: number
  z: number
  radius: number
  name: string
}

interface State {
  ready: boolean
  game: Game
  speed: number
  /** Empty land the player tapped. */
  spot: { x: number; z: number } | null
  /** The city being planned. The clock stops meanwhile. */
  draft: Draft | null
  selected: number | null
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
  restart: () => void
}

/** Only tell the player about an absence that lasted at least this many seconds. */
const WORTH_TELLING = 120
let leftAt = 0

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
    game: newGame(),
    speed: 1,
    spot: null,
    draft: null,
    selected: null,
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
      const { ready, speed, draft, placing, away: report, game } = get()
      if (!ready || !speed || draft || placing || report) return
      set({ game: advance(game, (seconds * speed) / TIME.secondsPerDay) })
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
    tapLand: (x, z) => set({ spot: { x, z }, selected: null }),
    tapCity: (id) => set({ selected: id, spot: null }),
    clear: () => set({ spot: null, selected: null, draft: null, away: null }),
    startDraft: () => {
      const { spot } = get()
      if (spot) set({ draft: { ...spot, radius: CITY.startRadius, name: '' }, spot: null, selected: null })
    },
    suggest: () => {
      const site = suggestSite(get().game.cities)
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
    enter: (id) => set({ inside: id, selected: id, spot: null, draft: null }),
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
      const next = placeBuilding(get().game, id, placed, cost)
      if (!next) return false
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
    restart: () => {
      deleteSave().catch(() => {})
      set({ game: newGame(), speed: 1, spot: null, draft: null, selected: null, inside: null, placing: false, away: null, born: new Map() })
    },
  }
})

if (import.meta.env.MODE !== 'production') Object.assign(window, { statehood: useGame })
