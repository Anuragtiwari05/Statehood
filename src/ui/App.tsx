import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CITY, LEVELS, TIME } from '../game/balance'
import { COUNTRIES, regionAt, STATES } from '../game/countries'
import {
  areaKm2, builtNames, checkSite, cityCapacity, cityCost, cityIncome, cityLevel, cityUpkeep, cleanName, dateText, siteFeatures, totalIncome, totalPopulation,
} from '../game/game'
import { CountryMap, mapControls } from '../map/CountryMap'
import { people } from '../map/draw'
import { amount, Close, Coin, Flag, perDay, Person } from './bits'
import { CityLife, CityServices, otherThings, ScoreParts, WeatherNote } from './LifeCards'
import { CityRail, LineCard, RailwayCard } from './RailCards'
import { useGame } from './store'

const loadCity = () => import('../world/CityView')
const CityView = lazy(loadCity)

function TopBar() {
  const game = useGame((s) => s.game)
  const speed = useGame((s) => s.speed)
  const setSpeed = useGame((s) => s.setSpeed)
  const planning = useGame((s) => s.draft !== null || s.line !== null || s.placing)
  const income = totalIncome(game)
  return (
    <header className="bar">
      <div className="stat" aria-label="Money">
        <Coin />
        <b>{amount(game.money)}</b>
        <span className={income < 0 ? 'minus' : 'plus'}>{perDay(income)} a day</span>
      </div>
      <div className="stat" aria-label="Population">
        <Person />
        <b>{people(totalPopulation(game))}</b>
      </div>
      <div className="clock">
        <span className="date">{planning ? 'Clock stopped' : dateText(game.day)}</span>
        <div className="speeds" role="group" aria-label="Game speed">
          {TIME.speeds.map((v) => (
            <button key={v} aria-pressed={speed === v} aria-label={v ? `Speed ${v}` : 'Pause'} onClick={() => setSpeed(v)}>
              {v ? `${v}×` : <i className="pause" />}
            </button>
          ))}
        </div>
      </div>
    </header>
  )
}

function SpotCard() {
  const spot = useGame((s) => s.spot)!
  const cities = useGame((s) => s.game.cities)
  const { startDraft, suggest, clear } = useGame.getState()
  const check = checkSite(cities, spot.x, spot.z, CITY.minRadius)
  const home = regionAt(COUNTRIES, spot.x, spot.z) === 0
  if (!check.ok) {
    return (
      <section className="card">
        <Close onClick={clear} />
        <h2>{home ? 'No city here' : 'Outside your country'}</h2>
        <p>{check.reason}</p>
        <div className="buttons">
          {!home && (
            <button
              onClick={() => {
                clear()
                mapControls.home()
              }}
            >
              Show my country
            </button>
          )}
          <button className="main" onClick={suggest}>
            Pick a good place
          </button>
        </div>
      </section>
    )
  }
  const f = siteFeatures(spot.x, spot.z, CITY.startRadius)
  return (
    <section className="card">
      <Close onClick={clear} />
      <h2>Empty land in {f.state}</h2>
      <p>
        {f.coast ? 'Beside the sea, so a port is possible.' : 'Inland, so no port.'}
        {f.river && ' The river runs past.'}
      </p>
      <button className="main" onClick={startDraft}>
        Build a city here
      </button>
    </section>
  )
}

function DraftCard() {
  const draft = useGame((s) => s.draft)!
  const game = useGame((s) => s.game)
  const { changeDraft, build, clear } = useGame.getState()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // On a phone the keyboard would hide the circle, so wait for a tap there.
    if (matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
  }, [])

  const cost = cityCost(draft.radius)
  const check = checkSite(game.cities, draft.x, draft.z, draft.radius)
  const name = cleanName(draft.name)
  const used = game.cities.some((c) => c.name.toLowerCase() === name.toLowerCase())
  const problem = !check.ok
    ? check.reason
    : cost > game.money
      ? `You need ${amount(cost - game.money)} more money.`
      : used
        ? `You already have a city called ${name}.`
        : ''
  return (
    <form
      className="card draft"
      onSubmit={(e) => {
        e.preventDefault()
        build()
      }}
    >
      <h2>{game.cities.length ? 'New city' : 'Your capital'}</h2>
      <label>
        Name
        <input ref={input} value={draft.name} maxLength={24} autoComplete="off" enterKeyHint="done" onChange={(e) => changeDraft({ name: e.target.value })} />
      </label>
      <label>
        <span className="row">
          Area <b>{Math.round(areaKm2(draft.radius))} km²</b>
        </span>
        <input
          type="range"
          min={CITY.minRadius}
          max={CITY.maxRadius}
          step={0.05}
          value={draft.radius}
          aria-valuetext={`${Math.round(areaKm2(draft.radius))} square kilometres`}
          onChange={(e) => changeDraft({ radius: Number(e.target.value) })}
        />
      </label>
      <p className="hint">Drag the edge of the circle to change its size, or the middle to move it.</p>
      <dl>
        <div>
          <dt>Room for</dt>
          <dd>{people(cityCapacity(draft.radius))} people</dd>
        </div>
        <div>
          <dt>Running cost</dt>
          <dd>{Math.round(cityUpkeep(draft.radius))} a day</dd>
        </div>
      </dl>
      <p className={problem ? 'problem' : 'problem todo'} role="status">
        {problem || (!name && 'Give the city a name.')}
      </p>
      <div className="buttons">
        <button type="button" onClick={clear}>
          Cancel
        </button>
        <button className="main" disabled={!!problem || !name}>
          Build for <Coin /> {amount(cost)}
        </button>
      </div>
    </form>
  )
}

function CityCard({ id }: { id: number }) {
  const city = useGame((s) => s.game.cities.find((c) => c.id === id))
  const clear = useGame((s) => s.clear)
  const [view, setView] = useState<'city' | 'services' | 'score'>('city')
  if (!city) return null
  if (view !== 'city') {
    return (
      <section className="card long">
        <Close onClick={clear} />
        <h2>{view === 'services' ? `Services in ${city.name}` : `Score of ${city.name}`}</h2>
        {view === 'services' ? <CityServices city={city} /> : <ScoreParts city={city} />}
        <button onClick={() => setView('city')}>Back</button>
      </section>
    )
  }
  const income = cityIncome(city)
  const full = city.population / cityCapacity(city.radius)
  const built = builtNames(otherThings(city))
  return (
    <section className="card long">
      <Close onClick={clear} />
      <h2>
        {city.capital && <Flag />}
        {city.name}
      </h2>
      <p>
        {city.capital ? 'Your capital, a' : 'A'} {LEVELS[cityLevel(city.population)].name.toLowerCase()} in {STATES[regionAt(STATES, city.x, city.z)].name}
      </p>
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
          <dd>{full < 0.01 ? 'under 1%' : `${Math.round(full * 100)}%`}</dd>
        </div>
      </dl>
      <CityLife city={city} onScore={() => setView('score')} onServices={() => setView('services')} />
      {built.length > 0 && <p className="hint">Built: {built.join(', ').toLowerCase().replace(/pm's/g, "PM's").replace(/hq/g, 'HQ')}.</p>}
      <CityRail city={city} />
      {city.capital && <NextStep />}
      {income < 0 && <p className="hint">This city loses money until more people arrive.</p>}
      <div className="buttons">
        <button onClick={() => setView('services')}>Services</button>
        <button className="main" onClick={() => useGame.getState().enter(id)}>
          Enter
        </button>
      </div>
    </section>
  )
}

/** Tells a new player what to do while the first city grows. */
function NextStep() {
  const game = useGame((s) => s.game)
  if (game.cities.length > 1) return null
  const price = cityCost(CITY.minRadius)
  return <p className="hint">{game.money >= price ? 'You have enough money for a second city. Tap another place in your country.' : `Next: save ${amount(price)} for a second city. Press 3× to go faster.`}</p>
}

function AwayCard() {
  const report = useGame((s) => s.away)!
  const clear = useGame((s) => s.clear)
  const days = Math.floor(report.days)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => button.current?.focus(), [])
  return (
    <div className="shade">
      <section className="card away" role="dialog" aria-modal="true" aria-labelledby="away">
        <h2 id="away">While you were away</h2>
        <p>{days < 1 ? 'Less than a day' : days === 1 ? 'One day' : `${days.toLocaleString('en')} days`} passed in your country.</p>
        <dl>
          <div>
            <dt>Money earned</dt>
            <dd className="plus">{perDay(report.earned)}</dd>
          </div>
          <div>
            <dt>Money spent</dt>
            <dd className="minus">{perDay(-report.spent)}</dd>
          </div>
          <div>
            <dt>New people</dt>
            <dd>{perDay(Math.round(report.people))}</dd>
          </div>
        </dl>
        <button ref={button} className="main" onClick={clear}>
          Continue
        </button>
      </section>
    </div>
  )
}

function StartOver() {
  const [asking, setAsking] = useState(false)
  const restart = useGame((s) => s.restart)
  if (!asking) {
    return (
      <button className="quiet" onClick={() => setAsking(true)}>
        Start over
      </button>
    )
  }
  return (
    <div className="ask" role="alertdialog" aria-label="Start over">
      <span>Delete this country and start again?</span>
      <button onClick={() => setAsking(false)}>Keep it</button>
      <button
        className="danger"
        onClick={() => {
          restart()
          setAsking(false)
        }}
      >
        Delete
      </button>
    </div>
  )
}

export function App() {
  const [drawn, setDrawn] = useState(false)
  const ready = useGame((s) => s.ready)
  const spot = useGame((s) => s.spot)
  const drafting = useGame((s) => s.draft !== null)
  const planning = useGame((s) => s.line !== null)
  const railway = useGame((s) => s.railway)
  const selected = useGame((s) => s.selected)
  const away = useGame((s) => s.away)
  const none = useGame((s) => s.game.cities.length === 0)
  const saving = useGame((s) => s.saving)
  const inside = useGame((s) => s.inside)
  const [arrived, setArrived] = useState(false)

  // First the map flies to the city. Then the 3D city takes its place.
  useEffect(() => {
    setArrived(false)
    if (inside === null) return
    let left = false
    loadCity().catch(() => {})
    mapControls.dive(inside).then(() => !left && setArrived(true))
    return () => {
      left = true
    }
  }, [inside])

  useEffect(() => {
    const s = useGame.getState()
    s.load()
    let last = performance.now()
    const clock = setInterval(() => {
      const now = performance.now()
      if (!document.hidden) useGame.getState().tick(Math.min(2, (now - last) / 1000))
      last = now
    }, 200)
    const saver = setInterval(() => !document.hidden && useGame.getState().save(), 5000)
    const seen = () => (document.hidden ? s.leave() : s.comeBack())
    const key = (e: KeyboardEvent) => e.key === 'Escape' && useGame.getState().inside === null && useGame.getState().clear()
    document.addEventListener('visibilitychange', seen)
    addEventListener('pagehide', s.leave)
    addEventListener('keydown', key)
    return () => {
      clearInterval(clock)
      clearInterval(saver)
      document.removeEventListener('visibilitychange', seen)
      removeEventListener('pagehide', s.leave)
      removeEventListener('keydown', key)
    }
  }, [])

  return (
    <>
      <CountryMap onReady={() => setDrawn(true)} />
      {!(drawn && ready) ? (
        <div className="opening">
          <h1>Statehood</h1>
          <p>Drawing the map</p>
        </div>
      ) : (
        <>
          <TopBar />
          <WeatherNote />
          {inside !== null && (
            <>
              {arrived && (
                <Suspense fallback={<p className="building">Going into the city</p>}>
                  <CityView key={inside} id={inside} />
                </Suspense>
              )}
              {away && <AwayCard />}
            </>
          )}
        </>
      )}
      {drawn && ready && inside === null && (
        <>
          <div className="zoom">
            <button aria-label="Zoom in" onClick={() => mapControls.zoom(1.6)}>
              +
            </button>
            <button aria-label="Zoom out" onClick={() => mapControls.zoom(1 / 1.6)}>
              −
            </button>
            <button aria-label="Show my whole country" title="Show my whole country" onClick={() => mapControls.home()}>
              <svg viewBox="0 0 20 20" width="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 10l7-6 7 6M5.5 8.5V16h9V8.5" />
              </svg>
            </button>
          </div>
          {!drafting && !planning && <StartOver />}
          <div className="dock">
            {!saving && <p className="note">This browser does not allow saving. Your country will be lost when you close the page.</p>}
            {drafting ? (
              <DraftCard />
            ) : planning ? (
              <LineCard />
            ) : railway !== null ? (
              <RailwayCard key={railway} id={railway} />
            ) : spot ? (
              <SpotCard />
            ) : selected !== null ? (
              <CityCard key={selected} id={selected} />
            ) : (
              none && (
                <section className="card">
                  <h2>Build your first city</h2>
                  <p>Tap green land in the bright area. That is your country. Or let the game choose.</p>
                  <button className="main" onClick={() => useGame.getState().suggest()}>
                    Pick a good place
                  </button>
                </section>
              )
            )}
          </div>
          {away && <AwayCard />}
        </>
      )}
    </>
  )
}

