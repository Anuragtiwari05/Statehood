import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CITY, CITY_VIEW, LEVELS } from '../game/balance'
import type { BridgeMark } from '../game/bridges'
import { isBridge, type Kind } from '../game/builds'
import { checkExpand, cityCapacity, cityIncome, cityLevel, expandCost, type Placed } from '../game/game'
import { landPrice, rulesOf } from '../game/gov'
import { net, today } from '../game/growth'
import { cityLinks, cityPassengers } from '../game/timetable'
import { mapControls } from '../map/CountryMap'
import { people } from '../map/draw'
import { Coin, Eye, Flag, amount, perDay } from '../ui/bits'
import { CityLife } from '../ui/LifeCards'
import { useGame } from '../ui/store'
import { TrainsCard } from '../ui/Trains'
import { BuildMenu, BuiltCard, PlacingCard } from './BuildMenu'
import type { Look } from './camera'
import { firstQuality, rememberQuality, type Quality } from './quality'
import { AreaCard } from './AreaCard'
import { CityWorld, TAGS, type Area, type DayTime, type Preview } from './world'

const StationView = lazy(() => import('./StationView'))

const TIMES: { id: DayTime; name: string }[] = [
  { id: 'auto', name: 'Day and night' },
  { id: 'morning', name: 'Day' },
  { id: 'dusk', name: 'Sunset' },
  { id: 'night', name: 'Night' },
]
const QUALITIES: Quality[] = ['low', 'medium', 'high']

/** Straight above the city and as far away as the map is now, so that the change is hard to see. */
function above(height: number, fov: number): Look {
  const metres = (height / mapControls.scale()) * CITY_VIEW.metresPerUnit
  return { x: 0, z: 0, turn: 0, tilt: Math.PI / 2 - 0.001, distance: metres / (2 * Math.tan((fov * Math.PI) / 360)) }
}

/** How fast a city grows in a month, and its score. */
function lifeOf(id: number) {
  const { game } = useGame.getState()
  const n = game.cities.findIndex((c) => c.id === id)
  if (n < 0) return { rate: 0, score: 50 }
  const { states, changes } = today(game)
  return { rate: (net(changes[n]) * 3000) / Math.max(1, game.cities[n].population), score: states[n].score }
}

export default function CityView({ id }: { id: number }) {
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<CityWorld | null>(null)
  const labels = useRef<HTMLDivElement>(null)
  const [quality, setQuality] = useState(firstQuality)
  const [part, setPart] = useState(0)
  const station = useGame((s) => s.station)
  const [phase, setPhase] = useState<'loading' | 'inside' | 'leaving' | 'failed'>('loading')
  const [settings, setSettings] = useState(false)
  const [dayTime, setDayTime] = useState<DayTime>('auto')
  const [menu, setMenu] = useState(false)
  const [placing, setPlacing] = useState<Kind | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [mark, setMark] = useState<BridgeMark | null>(null)
  const [trains, setTrains] = useState(false)
  const [chosen, setChosen] = useState<Placed | null>(null)
  const [area, setArea] = useState<Area | null>(null)
  /** Kept when the graphics setting changes and the city is built again. */
  const kept = useRef<{ look: Look; time: number } | null>(null)

  useEffect(() => {
    const el = box.current!
    const canvas = document.createElement('canvas')
    el.prepend(canvas)
    setPhase('loading')
    setPart(0)
    let gone = false
    let w: CityWorld | null = null
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const begin = async () => {
      const city = useGame.getState().game.cities.find((c) => c.id === id)!
      const wide = el.clientWidth >= el.clientHeight
      const high = above(el.clientHeight, wide ? 40 : 50)
      w = world.current = new CityWorld(el, canvas, city, quality, kept.current?.look ?? high, cityPassengers(useGame.getState().game, id), cityLinks(useGame.getState().game, id))
      if (kept.current) w.time = kept.current.time
      w.dayTime = dayTime
      w.look = useGame.getState().game.gov.style
      w.life = lifeOf(id)
      w.onSettle = (found) => {
        useGame.getState().settle(id, found)
        return useGame.getState().game.cities.find((c) => c.id === id)!
      }
      if (import.meta.env.MODE !== 'production') Object.assign(window, { cityWorld: w })
      await w.load((p) => !gone && setPart(p))
      if (gone) return
      const tags = [...labels.current!.children] as HTMLElement[]
      const visible: boolean[] = []
      const texts: string[] = []
      w.onFrame = (all) =>
        tags.forEach((tag, n) => {
          const l = all[n]
          const shown = !!l?.shown
          // Only touch the page where something changed. That is slow on phones.
          if (visible[n] !== shown) {
            visible[n] = shown
            tag.style.opacity = shown ? '1' : '0'
          }
          if (!shown) return
          if (texts[n] !== l.text) tag.textContent = texts[n] = l.text
          tag.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) translate(-50%, -100%)`
        })
      w.onPreview = setPreview
      w.onChoose = (placed) => {
        // While the player only looks, a tap brings the buttons back.
        if (useGame.getState().bare) return useGame.getState().setBare(false)
        setChosen(placed)
        setTrains(false)
        if (placed) setMenu(false)
      }
      w.onArea = setArea
      w.start()
      setPhase('inside')
      if (!kept.current) await w.man.fly({ x: 0, z: 0, turn: -0.55, tilt: wide ? 0.44 : 0.55, distance: Math.min(900, 330 + city.radius * 95 + Math.log10(city.population / 1000 + 1) * 90) }, calm ? 1 : 2600)
    }
    canvas.addEventListener('webglcontextlost', () => !gone && setPhase('failed'))
    // Wait one moment, so that the loading text is on the screen first.
    const timer = setTimeout(() => {
      begin().catch((e) => {
        console.error(e)
        if (!gone) setPhase('failed')
      })
    }, 30)
    const off = useGame.subscribe((s) => {
      const city = s.game.cities.find((c) => c.id === id)
      if (w) w.paused = (s.room !== null && s.room !== 'all') || s.station !== null
      if (city && w) {
        w.look = s.game.gov.style
        w.life = lifeOf(id)
        w.update(city)
      }
    })
    return () => {
      gone = true
      clearTimeout(timer)
      off()
      if (w) kept.current = { look: { ...w.man.now }, time: w.time }
      w?.dispose()
      world.current = null
      setPlacing(null)
      setPreview(null)
      useGame.getState().setPlacing(false)
      useGame.getState().openStation(null)
      if (import.meta.env.MODE !== 'production') Object.assign(window, { cityWorld: null })
      canvas.remove()
    }
  }, [id, quality])

  useEffect(() => {
    if (world.current) world.current.dayTime = dayTime
  }, [dayTime])

  const leave = async () => {
    const w = world.current
    if (phase === 'inside' && w) {
      setPhase('leaving')
      const turn = Math.round(w.man.now.turn / (Math.PI * 2)) * Math.PI * 2
      await w.man.fly({ ...above(box.current!.clientHeight, w.man.camera.fov), turn }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1300)
    }
    useGame.getState().goOut()
  }
  const begin = (kind: Kind) => {
    setMenu(false)
    world.current?.showArea(null)
    setChosen(null)
    setPlacing(kind)
    setMark(null)
    useGame.getState().setPlacing(true)
    world.current?.startPlacing(kind).catch(() => cancel(true))
  }
  const cancel = (back: boolean) => {
    setPlacing(null)
    world.current?.stopPlacing()
    useGame.getState().setPlacing(false)
    setMenu(back)
  }
  const build = () => {
    if (!preview?.placed || !preview.check.ok || !useGame.getState().place(id, { ...preview.placed, ...(mark && { bridge: mark }) }, preview.check.cost)) return
    const again = isBridge(preview.kind) || preview.kind === 'rail_bridge'
    cancel(again)
  }
  // Escape goes back one step at a time.
  const back = () => (useGame.getState().bare ? useGame.getState().setBare(false) : station !== null ? useGame.getState().openStation(null) : placing ? cancel(true) : menu ? setMenu(false) : trains ? setTrains(false) : chosen ? setChosen(null) : area ? world.current?.showArea(null) : leave())
  const leaveRef = useRef(back)
  leaveRef.current = back
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && leaveRef.current()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const nextTime = TIMES[(TIMES.findIndex((t) => t.id === dayTime) + 1) % TIMES.length]
  const zoom = (f: number) => world.current?.man.zoom(f)
  return (
    <>
      <div className={`city ${phase}`} ref={box} tabIndex={0} role="application" aria-label="The city in 3D. Drag to move, pinch or use the wheel to zoom, right mouse button to turn.">
        <div className="tags" ref={labels} aria-hidden="true">
          {Array.from({ length: TAGS }, (_, n) => (
            <span key={n} />
          ))}
        </div>
      </div>
      {phase === 'loading' && (
        <div className="building" role="status">
          <p>Going into the city</p>
          <div className="track">
            <i style={{ transform: `scaleX(${part})` }} />
          </div>
        </div>
      )}
      {phase === 'failed' && (
        <div className="shade">
          <section className="card away" role="alertdialog" aria-label="The city could not be shown">
            <h2>The 3D city could not open</h2>
            <p>This device or browser stopped the 3D picture, or a file did not load. Your country is safe. Try again, or use Low graphics.</p>
            <div className="buttons">
              <button onClick={leave}>Back to map</button>
              <button
                className="main"
                onClick={() => {
                  if (quality !== 'low') setQuality('low')
                  else leave()
                }}
              >
                {quality === 'low' ? 'Close' : 'Use Low graphics'}
              </button>
            </div>
          </section>
        </div>
      )}
      <JustLooking />
      {station !== null && phase === 'inside' && (
        <Suspense fallback={<div className="station"><p className="building">Going inside</p></div>}>
          <StationView id={station} />
        </Suspense>
      )}
      <button className="back" onClick={leave}>
        <svg viewBox="0 0 16 16" width="15" aria-hidden="true">
          <path d="M10 2L4 8l6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back to map
      </button>
      {phase === 'inside' && (
        <>
          <div className="zoom">
            <button aria-label="Zoom in" onClick={() => zoom(0.62)}>
              +
            </button>
            <button aria-label="Zoom out" onClick={() => zoom(1.6)}>
              −
            </button>
            <button aria-label="Turn the city" title="Turn the city" onClick={() => world.current?.man.rotate(Math.PI / 4, 0)}>
              <Turn />
            </button>
            <button aria-label={`Time: ${TIMES.find((t) => t.id === dayTime)!.name}. Change to ${nextTime.name}`} title={TIMES.find((t) => t.id === dayTime)!.name} onClick={() => setDayTime(nextTime.id)}>
              <Clock time={dayTime} />
            </button>
            <button
              aria-label="Only look, hide all buttons"
              title="Only look"
              onClick={() => {
                setMenu(false)
                setChosen(null)
                setSettings(false)
                useGame.getState().setBare(true)
              }}
            >
              <Eye />
            </button>
            <button aria-label="Graphics" title="Graphics" aria-expanded={settings} onClick={() => setSettings(!settings)}>
              <Sliders />
            </button>
          </div>
          {settings && (
            <div className="graphics" role="group" aria-label="Graphics">
              <b>Graphics</b>
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  aria-pressed={q === quality}
                  onClick={() => {
                    rememberQuality(q)
                    setQuality(q)
                    setSettings(false)
                  }}
                >
                  {q[0].toUpperCase() + q.slice(1)}
                </button>
              ))}
            </div>
          )}
          {placing ? (
            <PlacingCard kind={placing} preview={preview} world={world.current} mark={mark} onMark={setMark} onTurn={(step) => world.current?.turnPlacing(step)} onCancel={() => cancel(true)} onBuild={build} />
          ) : menu ? (
            <BuildMenu
              id={id}
              onShow={(placed) => {
                setMenu(false)
                setChosen(placed)
              }}
              onPick={begin} onClose={() => setMenu(false)} />
          ) : trains && chosen ? (
            <TrainsCard id={id} onClose={() => setTrains(false)} />
          ) : chosen ? (
            <BuiltCard id={id} placed={chosen} onTrains={() => setTrains(true)} onClose={() => setChosen(null)} />
          ) : area ? (
            <AreaCard area={area} onClose={() => world.current?.showArea(null)} />
          ) : (
            <CityPanel id={id} onBuild={() => setMenu(true)} />
          )}
        </>
      )}
    </>
  )
}

/** Says for a moment how the buttons come back. */
export function JustLooking() {
  const bare = useGame((s) => s.bare)
  useEffect(() => () => useGame.getState().setBare(false), [])
  return bare ? (
    <p className="looking" role="status">
      Tap once to bring the buttons back
    </p>
  ) : null
}

function CityPanel({ id, onBuild }: { id: number; onBuild: () => void }) {
  const city = useGame((s) => s.game.cities.find((c) => c.id === id))
  const money = useGame((s) => s.game.money)
  const game = useGame((s) => s.game)
  if (!city) return null
  const income = cityIncome(city, rulesOf(game))
  const full = city.population / cityCapacity(city.radius)
  const cost = expandCost(city, landPrice(game))
  const check = checkExpand(game, id)
  const problem = cost === null || !check.ok ? (check.ok ? '' : check.reason) : cost > money ? `You need ${amount(cost - money)} more money.` : ''
  return (
    <section className="card inside">
      <h2>
        {city.capital && <Flag />}
        {city.name}
        <small>{LEVELS[cityLevel(city.population)].name}</small>
      </h2>
      <dl>
        <div>
          <dt>Population</dt>
          <dd>{people(city.population)}</dd>
        </div>
        <div>
          <dt>Money per day</dt>
          <dd className={income < 0 ? 'minus' : 'plus'}>{perDay(income)}</dd>
        </div>
        <div>
          <dt>Area used</dt>
          <dd>{full < 0.01 ? 'under 1%' : `${Math.min(100, Math.round(full * 100))}%`}</dd>
        </div>
      </dl>
      <CityLife city={city} />
      {full >= 0.6 && (
        <>
          <p className="hint">{full >= 1 ? 'The area is full, so buildings get taller. Growth is slower now.' : 'The area is almost full.'}</p>
          {city.radius < CITY.maxRadius && (
            <button disabled={!!problem} onClick={() => useGame.getState().expand(id)}>
              Expand for <Coin /> {amount(cost ?? 0)}
            </button>
          )}
          {problem && <p className="hint">{problem}</p>}
        </>
      )}
      <button className="main" onClick={onBuild}>
        Build
      </button>
    </section>
  )
}

const Turn = () => (
  <svg viewBox="0 0 20 20" width="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16.5 10a6.5 6.5 0 1 1-2-4.7M15 1.8v3.8h-3.8" />
  </svg>
)
const Sliders = () => (
  <svg viewBox="0 0 20 20" width="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M3 6h7M14 6h3M3 14h3M10 14h7" />
    <circle cx="12" cy="6" r="2" />
    <circle cx="8" cy="14" r="2" />
  </svg>
)
function Clock({ time }: { time: DayTime }) {
  if (time === 'night') {
    return (
      <svg viewBox="0 0 20 20" width="20" aria-hidden="true">
        <path d="M16.5 12.4A7 7 0 0 1 7.6 3.5a7 7 0 1 0 8.9 8.9z" fill="currentColor" />
      </svg>
    )
  }
  if (time === 'auto') {
    return (
      <svg viewBox="0 0 20 20" width="20" aria-hidden="true" stroke="currentColor" strokeWidth="2">
        <circle cx="10" cy="10" r="6.8" fill="none" />
        <path d="M10 3.2a6.8 6.8 0 0 1 0 13.6z" fill="currentColor" stroke="none" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 20 20" width="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {time === 'morning' ? (
        <>
          <circle cx="10" cy="10" r="3.4" fill="currentColor" />
          <path d="M10 1.8v2M10 16.2v2M1.8 10h2M16.2 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4" />
        </>
      ) : (
        <>
          <path d="M5.5 13a4.5 4.5 0 0 1 9 0z" fill="currentColor" />
          <path d="M2 16.5h16M10 3v2.4M3.6 7l1.6 1.4M16.4 7l-1.6 1.4" />
        </>
      )}
    </svg>
  )
}
