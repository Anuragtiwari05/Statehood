import { useEffect, useMemo, useRef, useState } from 'react'
import { clockText, dayPlan, stationFacts } from '../game/timetable'
import { Eye } from '../ui/bits'
import { useGame } from '../ui/store'
import { TrainsCard } from '../ui/Trains'
import { firstQuality, QUALITY } from './quality'
import type { Stand } from './station'
import { StationScene } from './stationScene'

const FLOORS = ['Ground floor', 'Upper floor', 'Top floor']

/** The inside of the railway station of a city. */
export default function StationView({ id }: { id: number }) {
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<StationScene | null>(null)
  const game = useGame((s) => s.game)
  const [part, setPart] = useState(0)
  const [phase, setPhase] = useState<'loading' | 'open' | 'failed'>('loading')
  const [spots, setSpots] = useState<Stand[]>([])
  const [spot, setSpot] = useState(0)
  const [minute, setMinute] = useState(0)
  const [trains, setTrains] = useState(false)
  const [moving, setMoving] = useState(false)
  const city = game.cities.find((c) => c.id === id)!
  const level = stationFacts(game, city).level
  const plan = useMemo(() => dayPlan(game, city), [game.trains, game.railways, id])

  useEffect(() => {
    const el = box.current!
    const canvas = document.createElement('canvas')
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', 'The station in 3D. Drag or use the arrow keys to look around.')
    el.prepend(canvas)
    setPhase('loading')
    setPart(0)
    setSpot(0)
    let gone = false
    let s: StationScene | null = null
    const failed = (e: unknown) => {
      console.error(e)
      if (!gone) setPhase('failed')
    }
    canvas.addEventListener('webglcontextlost', () => !gone && setPhase('failed'))
    const timer = setTimeout(() => {
      try {
        const now = useGame.getState().game
        const here = now.cities.find((c) => c.id === id)!
        const facts = stationFacts(now, here)
        s = scene.current = new StationScene(
          el,
          canvas,
          {
            name: here.name,
            level: facts.level,
            people: here.population,
            passengers: facts.passengers,
            platforms: facts.platforms.map((p) => p.city),
            plan: dayPlan(now, here),
            turn: here.placed.find((p) => p.kind === 'station')?.turn ?? 0,
          },
          QUALITY[firstQuality()],
        )
      } catch (e) {
        return failed(e)
      }
      s.onClock = setMinute
      s.look.onTap = () => useGame.getState().bare && useGame.getState().setBare(false)
      setSpots(s.spots)
      if (import.meta.env.MODE !== 'production') Object.assign(window, { stationScene: s })
      s.load((p) => !gone && setPart(p)).then(() => {
        if (gone) return
        s!.start()
        setPhase('open')
      }, failed)
    }, 30)
    return () => {
      gone = true
      clearTimeout(timer)
      s?.dispose()
      scene.current = null
      if (import.meta.env.MODE !== 'production') Object.assign(window, { stationScene: null })
      canvas.remove()
    }
  }, [id])

  useEffect(() => scene.current?.setPlan(plan), [plan])

  const goTo = (n: number) => {
    setSpot(n)
    // A short dark moment is nicer than flying through walls.
    setMoving(true)
    setTimeout(() => {
      scene.current?.stand(spots[n])
      setMoving(false)
    }, 180)
  }
  const floor = spots[spot]?.floor ?? 0
  const floors = [...new Set(spots.map((s) => s.floor))]
  const next = [...plan.filter((d) => d.leave >= minute), ...plan]
  const zoom = (f: number) => scene.current?.look.zoom(f)
  return (
    <div className={`station ${phase}${moving ? ' moving' : ''}`} ref={box} role="dialog" aria-label={`${city.name} station`}>
      {phase === 'loading' && (
        <div className="building" role="status">
          <p>Going into the station</p>
          <div className="track">
            <i style={{ transform: `scaleX(${part})` }} />
          </div>
        </div>
      )}
      {phase === 'failed' && <p className="building">The station could not open in 3D. Go back and try again, or use Low graphics.</p>}
      <button className="back" onClick={() => useGame.getState().openStation(null)}>
        <svg viewBox="0 0 16 16" width="15" aria-hidden="true">
          <path d="M10 2L4 8l6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back to city
      </button>
      {phase === 'open' && (
        <>
          <p className="stationname">
            <b>{city.name} station</b> <span>Level {level}</span> <time>{clockText(minute)}</time>
          </p>
          <div className="zoom">
            <button aria-label="Look closer" onClick={() => zoom(0.7)}>
              +
            </button>
            <button aria-label="Look wider" onClick={() => zoom(1.4)}>
              −
            </button>
            <button
              aria-label="Only look, hide all buttons"
              title="Only look"
              onClick={() => {
                setTrains(false)
                useGame.getState().setBare(true)
              }}
            >
              <Eye />
            </button>
          </div>
          {!trains && (
            <div className="places">
              {floors.length > 1 && (
                <div className="floors" role="group" aria-label="Floor">
                  {floors.map((f) => (
                    <button key={f} aria-pressed={f === floor} onClick={() => goTo(spots.findIndex((s) => s.floor === f))}>
                      {FLOORS[f]}
                    </button>
                  ))}
                </div>
              )}
              <div className="spots" role="group" aria-label="Where you stand">
                <button className="main" onClick={() => setTrains(true)}>
                  Timetable
                </button>
                {spots.map((s, n) =>
                  s.floor === floor ? (
                    <button key={s.name} aria-pressed={n === spot} onClick={() => goTo(n)}>
                      {s.name}
                    </button>
                  ) : null,
                )}
              </div>
            </div>
          )}
          {trains && <TrainsCard id={id} next={next} onClose={() => setTrains(false)} />}
        </>
      )}
    </div>
  )
}
