import { useEffect, useRef } from 'react'
import { checkSite } from '../game/game'
import { statesOf } from '../game/gov'
import { DEPOSITS } from '../game/works'
import { checkRoute, lineBetween, hasStation } from '../game/railway'
import { useGame } from '../ui/store'
import type { World } from '../game/nations'
import { buildAtlas, MAP_HALF, stateLines, type Atlas } from './atlas'
import { armyWidth, drawWar, shownSites } from './war'
import { drawOverlay, drawPage, iconWidth, MAP_FONTS, toMap, toScreen, workWidth, type Screen, type View } from './draw'
import { damKey, damState } from './dam'
import { flowsOf } from './flows'

const MAX_SCALE = 64
/** Fingers are less exact than a mouse. */
const HANDLE = 30
/** A click may slip this far, in pixels, before it counts as dragging the map. */
const TAP_MOVE = 14
/** The page is drawn larger than the screen by this share on every side, so moving it is only a slide. */
const MARGIN = 0.25
const taken = (w: World) => [1, 2, 3, 4].filter((n) => w.nations[n - 1].fallen !== null)
const ease = (t: number) => 1 - (1 - t) ** 3

/** What the buttons around the map can ask for. */
export const mapControls = {
  zoom: (_factor: number) => {},
  home: () => {},
  /** Fly down to a city before its 3D view opens. The way back starts by itself. */
  dive: async (_id: number) => {},
  /** Fly to a place, and keep it clear of the panel. */
  show: (_x: number, _z: number) => {},
  /** Points on the screen for one map unit. */
  scale: () => 1 as number,
}

export function CountryMap({ onReady }: { onReady: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLCanvasElement>(null)
  const top = useRef<HTMLCanvasElement>(null)
  const ready = useRef(onReady)
  ready.current = onReady

  useEffect(() => {
    const el = box.current!
    const canvases = [page.current!, top.current!]
    const [g, o] = canvases.map((c) => c.getContext('2d')!)
    const screen: Screen = { width: 1, height: 1, ratio: 1 }
    const view: View = { x: 0, z: 2, scale: 8 }
    let atlas: Atlas | null = null
    let dirtyPage = true
    /** How the page was drawn last, and when the view last moved. */
    const drawn: View = { x: 0, z: 0, scale: 0 }
    const sheet: Screen = { width: 1, height: 1, ratio: 1 }
    let movedAt = 0
    let dirtyTop = true
    let frame = 0
    let stopped = false
    const fingers = new Map<number, { x: number; y: number }>()
    let trip: { from: View; to: View; start: number; length?: number; done?: () => void } | null = null
    /** The view before the player went into a city. */
    let before3D: View | null = null
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

    const smallest = () => Math.max(screen.width, screen.height) / (2 * MAP_HALF)
    const clampView = () => {
      view.scale = Math.min(MAX_SCALE, Math.max(smallest(), view.scale))
      // The map always fills the screen.
      const mx = Math.max(0, MAP_HALF - screen.width / 2 / view.scale)
      const mz = Math.max(0, MAP_HALF - screen.height / 2 / view.scale)
      view.x = Math.min(mx, Math.max(-mx, view.x))
      view.z = Math.min(mz, Math.max(-mz, view.z))
      movedAt = performance.now()
      dirtyTop = true
    }
    const zoomAt = (factor: number, px: number, py: number) => {
      trip = null
      touched = true
      const [x, z] = toMap(view, screen, px, py)
      view.scale = Math.min(MAX_SCALE, Math.max(smallest(), view.scale * factor))
      const [x2, z2] = toMap(view, screen, px, py)
      view.x += x - x2
      view.z += z - z2
      clampView()
    }
    const travel = (to: View) => {
      if (calm) {
        Object.assign(view, to)
        clampView()
      } else trip = { from: { ...view }, to, start: performance.now() }
    }
    mapControls.zoom = (factor) => {
      touched = true
      travel({ ...view, scale: view.scale * factor })
    }

    mapControls.scale = () => view.scale
    mapControls.show = (x, z) => {
      touched = true
      const scale = Math.max(view.scale, Math.min(16, screen.width / 40))
      const phone = screen.width < 720
      travel({ x: x - (phone ? 0 : 150 / scale), z: z + (phone ? (screen.height * 0.16) / scale : 0), scale })
    }
    mapControls.dive = (id) =>
      new Promise((done) => {
        const city = useGame.getState().game.cities.find((c) => c.id === id)
        if (!city) return done()
        touched = true
        before3D = { ...view }
        // As near as the 3D city begins: a bit more than its own circle.
        const to = { x: city.x, z: city.z, scale: Math.min(MAX_SCALE, Math.min(screen.width, screen.height) / (city.radius * 2.6)) }
        trip = { from: { ...view }, to, start: performance.now(), length: calm ? 1 : 1000, done }
        // Whatever happens to the flight, the city opens.
        setTimeout(done, calm ? 50 : 1300)
      })

    // For test scripts that need to know where a place is on the screen.
    if (import.meta.env.MODE !== 'production') Object.assign(window, { mapPoint: (x: number, z: number) => toScreen(view, screen, x, z) })

    /** The player's whole country, between the top bar and the panel. */
    const home = (): View => ({ x: 0, z: 3, scale: Math.min(screen.width / 57, (screen.height - (screen.width < 720 ? 200 : 40)) / 52) })
    mapControls.home = () => travel(home())
    /** Keep fitting the country to the window until the player moves the map. */
    let touched = false
    const resize = () => {
      const { width, height } = el.getBoundingClientRect()
      if (!width || !height) return
      Object.assign(screen, { width, height, ratio: Math.min(devicePixelRatio || 1, 2) })
      Object.assign(sheet, { width: width * (1 + 2 * MARGIN), height: height * (1 + 2 * MARGIN), ratio: screen.ratio })
      canvases.forEach((c, i) => {
        const size = i ? screen : sheet
        c.width = Math.round(size.width * size.ratio)
        c.height = Math.round(size.height * size.ratio)
        c.style.width = `${size.width}px`
        c.style.height = `${size.height}px`
        c.style.left = i ? '0' : `${-MARGIN * width}px`
        c.style.top = i ? '0' : `${-MARGIN * height}px`
      })
      dirtyPage = true
      if (!touched) Object.assign(view, home())
      clampView()
    }
    const watcher = new ResizeObserver(resize)
    watcher.observe(el)
    resize()

    let [step, stepAt, nextStep] = [0, 0, 0]
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      // The map rests while the 3D city covers it.
      if (!atlas || (useGame.getState().inside !== null && !trip)) return
      if (trip) {
        const t = Math.min(1, (now - trip.start) / (trip.length ?? 480))
        const k = ease(Math.max(0, t))
        view.x = trip.from.x + (trip.to.x - trip.from.x) * k
        view.z = trip.from.z + (trip.to.z - trip.from.z) * k
        view.scale = trip.from.scale * (trip.to.scale / trip.from.scale) ** k
        if (t >= 1) {
          const { done } = trip
          trip = null
          done?.()
        }
        clampView()
      }
      const s = useGame.getState()
      const grown = view.scale / drawn.scale
      const dx = (drawn.x - view.x) * view.scale
      const dy = (drawn.z - view.z) * view.scale
      // Slide the page while the player moves. Draw it again near its edge, or once the map is still.
      const spareX = (sheet.width * grown - screen.width) / 2 - Math.abs(dx)
      const spareY = (sheet.height * grown - screen.height) / 2 - Math.abs(dy)
      const still = !trip && !fingers.size && now - movedAt > 160
      const low = Math.min(spareX / screen.width, spareY / screen.height) < MARGIN * 0.5
      if (dirtyPage || spareX < 0 || spareY < 0 || grown > 1.7 || (still && (grown !== 1 || low))) {
        drawPage(g, atlas, view, sheet, s.game.cities, s.game.railways, s.game.works, s.game.gov.states, s.game.gov.name, taken(s.game.world), damState(s.game))
        Object.assign(drawn, view)
        page.current!.style.transform = ''
        dirtyPage = false
      } else if (dx || dy || grown !== 1) {
        page.current!.style.transform = `translate(${dx}px, ${dy}px) scale(${grown})`
      }
      // The lines of moving people walk while the clock runs. Twenty pictures a second are enough for them.
      const walking = s.game.cities.length > 0 && !s.draft && !s.line
      const running = walking && !calm && s.speed > 0 && !s.placing && s.room === null
      if (running && s.walkers && now > nextStep && flowsOf(s.game).lines.length) {
        step += Math.min(100, now - stepAt)
        stepAt = now
        nextStep = now + 48
        dirtyTop = true
      }
      if (dirtyTop) {
        const d = s.draft
        const plan = d && { x: d.x, z: d.z, radius: d.radius, ok: checkSite(s.game, d.x, d.z, d.radius).ok }
        const l = s.line
        const line = l && {
          ...l,
          ok: !!l.points && checkRoute(l.points).ok,
          open: s.game.cities.filter((c) => c.id !== l.from && hasStation(c) && !lineBetween(s.game.railways, l.from, c.id)).map((c) => c.id),
        }
        const chosen = s.game.railways.find((r) => r.id === s.railway) ?? null
        const moving = drawOverlay(o, view, screen, { cities: s.game.cities, works: s.game.works, work: s.work, selected: s.selected, spot: s.spot, plan, line, chosen, born: s.born, now, flows: walking ? { flows: flowsOf(s.game), game: s.game, step, lines: s.walkers } : null, war: s.game.cities.length ? () => drawWar(o, view, screen, s.game, s.army, s.site, now) : undefined })
        dirtyTop = moving
      }
    }

    const unsubscribe = useGame.subscribe((s, before) => {
      dirtyTop = true
      if (s.game.cities.length !== before.game.cities.length || s.game.railways !== before.game.railways || s.game.works.length !== before.game.works.length) dirtyPage = true
      if (s.game.gov.name !== before.game.gov.name || damKey(s.game) !== damKey(before.game)) dirtyPage = true
      if (atlas && taken(s.game.world).join() !== taken(before.game.world).join()) {
        atlas.capture(taken(s.game.world))
        dirtyPage = true
      }
      if (atlas && s.game.gov.states !== before.game.gov.states) {
        atlas.states = stateLines(statesOf(s.game.gov))
        dirtyPage = true
      }
      if (s.game.day < before.game.day) mapControls.home()
      if (s.inside === null && before.inside !== null && before3D) {
        trip = { from: { ...view }, to: before3D, start: performance.now(), length: calm ? 1 : 900 }
        before3D = null
      }
      if (s.line && !before.line) {
        // Show every city that can be joined, above the panel.
        touched = true
        const ends = s.game.cities.filter((c) => c.id === s.line!.from || hasStation(c))
        const [x0, x1, z0, z1] = [Math.min(...ends.map((c) => c.x)), Math.max(...ends.map((c) => c.x)), Math.min(...ends.map((c) => c.z)), Math.max(...ends.map((c) => c.z))]
        const phone = screen.width < 720
        // Room for the names, which stand to the right of the cities.
        const names = phone ? 110 : 130
        const [w, h] = [screen.width - names - (phone ? 30 : 360), screen.height - (phone ? 330 : 170)]
        const scale = Math.max(smallest(), Math.min(26, w / (x1 - x0 + 5), Math.max(120, h) / (z1 - z0 + 5)))
        travel({ x: (x0 + x1) / 2 + (names / 2 - (phone ? 15 : 180)) / scale, z: (z0 + z1) / 2 + (phone ? 110 : 0) / scale, scale })
      }
      if (s.draft && !before.draft) {
        touched = true
        // Come closer, and keep the circle clear of the panel.
        const scale = Math.max(view.scale, Math.min(40, screen.width / 9))
        const phone = screen.width < 720
        travel({ x: s.draft.x + (phone ? 0 : -150 / scale), z: s.draft.z + (phone ? (screen.height * 0.2) / scale : 0), scale })
      }
    })

    // Fingers and mouse
    let mode: 'pan' | 'size' | 'move' | 'draw' | null = null
    let trace: [number, number][] = []
    const cityAt = (p: { x: number; y: number }, room = 0) =>
      useGame.getState().game.cities.find((c) => {
        const [cx, cy] = toScreen(view, screen, c.x, c.z)
        const w = Math.max(44, iconWidth(view, c.population)) + room
        return Math.hypot(p.x - cx, p.y - cy) < c.radius * view.scale + room || (Math.abs(p.x - cx) < w / 2 && p.y < cy + 14 && p.y > cy - w)
      })
    const workAt = (p: { x: number; y: number }) =>
      useGame.getState().game.works.find((k) => {
        const [cx, cy] = toScreen(view, screen, k.x, k.z)
        const w = Math.max(40, workWidth(view, k.size))
        return Math.abs(p.x - cx) < w / 2 && p.y < cy + 16 && p.y > cy - w * 0.6
      })
    const armyAt = (p: { x: number; y: number }) =>
      useGame.getState().game.world.armies.find((a) => {
        const [cx, cy] = toScreen(view, screen, a.x, a.z)
        const w = Math.max(46, armyWidth(view))
        return Math.abs(p.x - cx) < w * 0.6 && p.y < cy + w * 0.5 && p.y > cy - w * 0.85
      })
    /** A port, base, airport, railway or capital of a country. */
    const placeAt = (p: { x: number; y: number }) => {
      const { game, army } = useGame.getState()
      if (!game.cities.length) return undefined
      return shownSites(game, view, army)
        .map((k) => {
          const [cx, cy] = toScreen(view, screen, k.x, k.z)
          return { k, far: Math.hypot(p.x - cx, p.y - cy + (k.kind === 'capital' ? 8 : 0)) }
        })
        .filter((q) => q.far < 28)
        .sort((a, b) => a.far - b.far)[0]?.k
    }
    /** Coal, iron or oil under the finger. */
    const depositAt = (p: { x: number; y: number }) =>
      DEPOSITS.find((d) => {
        const [cx, cy] = toScreen(view, screen, d.x, d.z)
        return Math.hypot(p.x - cx, p.y - cy) < 24
      })
    /** A railway under the finger. */
    const railwayAt = (p: { x: number; y: number }) =>
      useGame.getState().game.railways.find((r) =>
        r.points.some((b, n) => {
          if (!n) return false
          const [ax, ay] = toScreen(view, screen, ...r.points[n - 1])
          const [bx, by] = toScreen(view, screen, ...b)
          const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)))
          return Math.hypot(p.x - ax - (bx - ax) * t, p.y - ay - (by - ay) * t) < 13
        }),
      )
    let travelled = 0
    let from = { x: 0, y: 0 }
    let pinch = 0
    let grab = [0, 0]
    const at = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const what = (x: number, y: number, touch: boolean) => {
      const { draft, line } = useGame.getState()
      if (line) return cityAt({ x, y }, touch ? 16 : 6)?.id === line.from ? 'draw' : 'pan'
      if (!draft) return 'pan'
      const [cx, cy] = toScreen(view, screen, draft.x, draft.z)
      const r = draft.radius * view.scale
      const reach = touch ? HANDLE : 20
      if (Math.hypot(x - cx - r, y - cy) < reach || Math.abs(Math.hypot(x - cx, y - cy) - r) < reach * 0.4) return 'size'
      return Math.hypot(x - cx, y - cy) < r ? 'move' : 'pan'
    }
    const down = (e: PointerEvent) => {
      if (e.button > 0 || useGame.getState().inside !== null) return
      const p = at(e)
      el.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId, p)
      trip = null
      if (fingers.size === 1) {
        travelled = 0
        from = p
        mode = what(p.x, p.y, e.pointerType !== 'mouse')
        const { draft } = useGame.getState()
        trace = []
        if (draft) {
          const [cx, cy] = toScreen(view, screen, draft.x, draft.z)
          grab = mode === 'size' ? [Math.hypot(p.x - cx, p.y - cy) - draft.radius * view.scale, 0] : [p.x - cx, p.y - cy]
        }
      } else {
        if (mode === 'draw') useGame.getState().traceLine(null)
        mode = 'pan'
        travelled = 99
        const [a, b] = [...fingers.values()]
        pinch = Math.hypot(a.x - b.x, a.y - b.y)
      }
    }
    const move = (e: PointerEvent) => {
      const p = at(e)
      const old = fingers.get(e.pointerId)
      if (!old) {
        if (e.pointerType === 'mouse') {
          const w = what(p.x, p.y, false)
          el.style.cursor = w === 'size' ? 'ew-resize' : w === 'move' ? 'move' : w === 'draw' ? 'crosshair' : ''
        }
        return
      }
      fingers.set(e.pointerId, p)
      travelled = Math.max(travelled, Math.hypot(p.x - from.x, p.y - from.y))
      const { draft, changeDraft } = useGame.getState()
      if (fingers.size >= 2) {
        const [a, b] = [...fingers.values()]
        const now = Math.hypot(a.x - b.x, a.y - b.y)
        view.x -= (p.x - old.x) / 2 / view.scale
        view.z -= (p.y - old.y) / 2 / view.scale
        if (pinch > 0) zoomAt(now / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2)
        pinch = now
      } else if (mode === 'size' && draft) {
        const [cx, cy] = toScreen(view, screen, draft.x, draft.z)
        changeDraft({ radius: (Math.hypot(p.x - cx, p.y - cy) - grab[0]) / view.scale })
      } else if (mode === 'draw') {
        const [x, z] = toMap(view, screen, p.x, p.y)
        const last = trace.at(-1)
        if (!last || Math.hypot(x - last[0], z - last[1]) > 5 / view.scale) {
          trace.push([x, z])
          if (trace.length > 1) useGame.getState().traceLine(trace.slice())
        }
      } else if (mode === 'move' && draft) {
        const [x, z] = toMap(view, screen, p.x - grab[0], p.y - grab[1])
        changeDraft({ x, z })
      } else if (travelled > TAP_MOVE) {
        touched = true
        view.x -= (p.x - old.x) / view.scale
        view.z -= (p.y - old.y) / view.scale
        clampView()
      }
    }
    const up = (e: PointerEvent) => {
      const p = at(e)
      if (!fingers.delete(e.pointerId)) return
      if (mode === 'draw' && travelled > TAP_MOVE && !fingers.size) {
        const s = useGame.getState()
        const end = e.type === 'pointercancel' ? undefined : cityAt(p, 18)
        if (end && s.line && end.id !== s.line.from) s.joinLine(end.id, trace)
        else s.traceLine(null)
        return
      }
      if (fingers.size || e.type === 'pointercancel' || travelled > TAP_MOVE) return
      const s = useGame.getState()
      const [x, z] = toMap(view, screen, p.x, p.y)
      if (s.draft) {
        if (mode === 'pan') s.changeDraft({ x, z })
        return
      }
      const army = s.line ? undefined : armyAt(p)
      if (army) return s.tapArmy(army.id)
      const place = s.line ? undefined : placeAt(p)
      if (place) return s.tapSite(place.id)
      const hit = cityAt(p)
      if (hit) return s.army !== null ? s.tapLand(hit.x, hit.z) : s.tapCity(hit.id)
      if (s.line) return
      const work = workAt(p)
      if (work) return s.tapWork(work.id)
      const line = railwayAt(p)
      const deposit = depositAt(p)
      if (line) s.tapRailway(line.id)
      else s.tapLand(deposit?.x ?? x, deposit?.z ?? z)
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = at(e)
      zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0016)), p.x, p.y)
    }
    const key = (e: KeyboardEvent) => {
      const step = 90 / view.scale
      const moves: Record<string, () => void> = {
        ArrowLeft: () => (view.x -= step),
        ArrowRight: () => (view.x += step),
        ArrowUp: () => (view.z -= step),
        ArrowDown: () => (view.z += step),
        '+': () => zoomAt(1.25, screen.width / 2, screen.height / 2),
        '=': () => zoomAt(1.25, screen.width / 2, screen.height / 2),
        '-': () => zoomAt(0.8, screen.width / 2, screen.height / 2),
        Enter: () => {
          const s = useGame.getState()
          if (!s.draft && !s.line) s.tapLand(view.x, view.z)
        },
      }
      const run = moves[e.key]
      if (!run) return
      e.preventDefault()
      trip = null
      run()
      clampView()
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('keydown', key)

    const start = async () => {
      await Promise.all([...MAP_FONTS.map((f) => document.fonts.load(f)), new Promise((r) => setTimeout(r, 30))]).catch(() => {})
      if (stopped) return
      atlas = buildAtlas()
      atlas.states = stateLines(statesOf(useGame.getState().game.gov))
      const lands = taken(useGame.getState().game.world)
      if (lands.length) atlas.capture(lands)
      dirtyPage = dirtyTop = true
      frame = requestAnimationFrame((now) => {
        draw(now)
        ready.current()
      })
    }
    start()

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      watcher.disconnect()
      unsubscribe()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('keydown', key)
    }
  }, [])

  return (
    <div ref={box} className="map" tabIndex={0} role="application" aria-label="Map of the country. Arrow keys move it, plus and minus zoom, Enter picks the middle of the screen.">
      <canvas ref={page} />
      <canvas ref={top} />
    </div>
  )
}
