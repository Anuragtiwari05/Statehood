import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CITY, LEVELS, RIVER, TIME } from '../game/balance'
import { damText } from '../game/river'
import { COUNTRIES, regionAt } from '../game/countries'
import {
  areaKm2, builtNames, checkSite, cityCapacity, cityCost, cityIncome, cityLevel, cityUpkeep, cleanName, dateText, siteFeatures, totalIncome, totalPopulation, type City,
} from '../game/game'
import { budgetDue, cityRepairs, happiness, repairCity, rulesOf, stateOfCity, statesOf, wornShare } from '../game/gov'
import { checkWork, depositAt, farmLand, workCost, WORK_NAMES } from '../game/works'
import { coastDistance } from '../game/land'
import { CountryMap, mapControls } from '../map/CountryMap'
import { people } from '../map/draw'
import { DAM } from '../map/dam'
import { flowsOf } from '../map/flows'
import { amount, Close, Coin, Face, Flag, Globe, perDay, Person, Pillars, Shield } from './bits'
import { Government } from './Government'
import { CityLife, CityServices, LetterNote, otherThings, ScoreParts, WeatherNote } from './LifeCards'
import { CityRail, LineCard, RailwayCard } from './RailCards'
import { useGame } from './store'
import { NewCountry, VoteNote } from './Vote'
import { ArmyCard, LostCard, SiteCard } from './WarCards'
import { WorldNote } from './World'
import { WorkCard } from './WorkCard'

const loadCity = () => import('../world/CityView')
const CityView = lazy(loadCity)

/** Everything below the top bar starts at its real height, which changes when the numbers need a second line. */
function measure(bar: HTMLElement | null) {
  if (!bar) return
  const watch = new ResizeObserver(() => document.documentElement.style.setProperty('--bar', `${bar.offsetHeight}px`))
  watch.observe(bar)
  return () => watch.disconnect()
}

function TopBar() {
  const game = useGame((s) => s.game)
  const speed = useGame((s) => s.speed)
  const setSpeed = useGame((s) => s.setSpeed)
  const planning = useGame((s) => s.draft !== null || s.line !== null || s.placing || s.room !== null || s.game.world.lost !== null)
  const income = totalIncome(game)
  const happy = Math.round(happiness(game))
  const letters = game.gov.demands.length + (budgetDue(game) ? 1 : 0)
  const outside = game.world.news.length
  return (
    <header className="bar" ref={measure}>
      <div className="stat" aria-label="Money">
        <Coin />
        <b>{amount(game.money)}</b>
        <span className={income < 0 ? 'minus' : 'plus'}>{perDay(income)}<i> a day</i></span>
      </div>
      <div className="stat" aria-label="Population">
        <Person />
        <b>{people(totalPopulation(game))}</b>
      </div>
      {game.cities.length > 0 && (
        <>
          <div className="stat" aria-label="Happiness" title="Happiness, from 0 to 100">
            <Face happy={happy} />
            <b>{happy}</b>
          </div>
          <div className="stat" aria-label="Health of the country" title="Health of the country, from 0 to 100">
            <Shield />
            <b>{Math.ceil(game.world.hp)}</b>
          </div>
          <button className="gov" aria-label={`Government${letters ? `, ${letters} waiting` : ''}`} onClick={() => useGame.getState().openRoom('all')}>
            <Pillars />
            <span>Government</span>
            {letters > 0 && <em>{letters}</em>}
          </button>
          <button className="gov" aria-label={`World${outside ? `, ${outside} waiting` : ''}`} onClick={() => useGame.getState().openRoom('world')}>
            <Globe />
            <span>World</span>
            {outside > 0 && <em>{outside}</em>}
          </button>
        </>
      )}
      <div className="clock">
        <span className="date">{planning ? 'Clock stopped' : dateText(game.day).split(', ').map((t, k) => <span key={k}>{k ? t : `${t}, `}</span>)}</span>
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
  const game = useGame((s) => s.game)
  const { startDraft, suggest, clear, buildWork, phone } = useGame.getState()
  const check = checkSite(game, spot.x, spot.z, CITY.minRadius)
  const country = regionAt(COUNTRIES, spot.x, spot.z)
  const home = country === 0
  const deposit = depositAt(spot.x, spot.z)
  const kind = deposit?.kind ?? 'farm'
  const cost = workCost(kind)!
  // The first thing in a country is its capital.
  const work = game.cities.length > 0 && home && checkWork(game, kind, deposit?.x ?? spot.x, deposit?.z ?? spot.z).ok
  const quality = farmLand(spot.x, spot.z)
  const state = home ? regionAt(statesOf(game.gov), spot.x, spot.z) : 0
  const workButton = work && (
    <button className={check.ok ? '' : 'main'} disabled={cost > game.money} onClick={() => buildWork(kind)}>
      <span className="price">
        Build {kind === 'iron' || kind === 'oil' ? 'an' : 'a'} {WORK_NAMES[kind].toLowerCase()} for <Coin /> {amount(cost)}
      </span>
    </button>
  )
  const ground = deposit ? `There is ${kind} in the ground.` : quality > 1.1 ? 'Very good land for a farm.' : quality > 0.75 ? 'Fair land for a farm.' : 'Poor land for a farm.'
  if (!check.ok && work) {
    return (
      <section className="card">
        <Close onClick={clear} />
        <h2>Land in {statesOf(game.gov)[state].name}</h2>
        <p>{ground}</p>
        <p className="hint">Too tight for a city. {check.reason}</p>
        {workButton}
      </section>
    )
  }
  const foreign = !home && coastDistance(spot.x, spot.z) > 0
  if (game.world.dam && Math.hypot(DAM.x - spot.x, DAM.z - spot.z) < 2.4) {
    return (
      <section className="card">
        <Close onClick={clear} />
        <h2>The dam on {RIVER.name}</h2>
        <p>{damText(game)}</p>
        <button className="main" onClick={() => phone(1)}>
          Call {COUNTRIES[1].leader}
        </button>
      </section>
    )
  }
  if (!check.ok) {
    return (
      <section className="card">
        <Close onClick={clear} />
        <h2>{home || !foreign ? 'No city here' : COUNTRIES[country].name}</h2>
        <p>{foreign ? `This is the country of ${COUNTRIES[country].leader}.` : check.reason}</p>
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
          {foreign && game.cities.length > 0 ? (
            <button className="main" onClick={() => phone(country)}>
              Call
            </button>
          ) : (
            <button className="main" onClick={suggest}>
              Pick a good place
            </button>
          )}
        </div>
      </section>
    )
  }
  const f = siteFeatures(spot.x, spot.z, CITY.startRadius)
  return (
    <section className="card">
      <Close onClick={clear} />
      <h2>Empty land in {statesOf(game.gov)[state].name}</h2>
      <p>
        {f.coast ? 'Beside the sea, so a port is possible.' : 'Inland, so no port.'}
        {f.river && ' The river runs past.'} {work && ground}
      </p>
      <button className="main" onClick={startDraft}>
        Build a city here
      </button>
      {workButton}
    </section>
  )
}

/** Shows or hides the lines of moving people, and says what they are. */
function Walkers() {
  const on = useGame((s) => s.walkers)
  const game = useGame((s) => s.game)
  const { lines } = flowsOf(game)
  const [come, go] = [lines.some((l) => l.good), lines.some((l) => !l.good)]
  const name = on ? 'Hide the lines of moving people' : 'Show the lines of moving people'
  return (
    <>
      <button aria-label={name} title={name} aria-pressed={on} onClick={() => useGame.getState().setWalkers(!on)}>
        <svg viewBox="0 0 20 20" width="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 14C6 7 10.500 6.500 16 8.500" strokeDasharray="3 3.600" />
          <path d="M12.500 5l4.500 3.700-5 2.800" />
        </svg>
      </button>
      {on && (come || go) && (
        <ul className="key">
          {come && <li>People move to a city</li>}
          {go && <li className="minus">People leave a city</li>}
        </ul>
      )}
    </>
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
  const check = checkSite(game, draft.x, draft.z, draft.radius)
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
  const game = useGame((s) => s.game)
  const city = game.cities.find((c) => c.id === id)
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
  const income = cityIncome(city, rulesOf(game))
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
        {city.capital ? 'Your capital, a' : 'A'} {LEVELS[cityLevel(city.population)].name.toLowerCase()} in {statesOf(game.gov)[stateOfCity(game.gov, city)].name}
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
      <Worn city={city} />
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

/** Old buildings work badly until somebody repairs them. */
function Worn({ city }: { city: City }) {
  const money = useGame((s) => s.game.money)
  const worn = wornShare(city)
  const cost = cityRepairs(city)
  if (worn < 0.2 || !cost) return null
  return (
    <p className="fix">
      <span>Buildings are {Math.round(worn * 100)}% worn out.</span>
      <button disabled={cost > money} onClick={() => useGame.getState().act((g) => repairCity(g, city.id))}>
        <span className="price">
          Repair, <Coin /> {amount(cost)}
        </span>
      </button>
    </p>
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
  const placing = useGame((s) => s.placing)
  const ready = useGame((s) => s.ready)
  const spot = useGame((s) => s.spot)
  const drafting = useGame((s) => s.draft !== null)
  const planning = useGame((s) => s.line !== null)
  const railway = useGame((s) => s.railway)
  const work = useGame((s) => s.work)
  const selected = useGame((s) => s.selected)
  const away = useGame((s) => s.away)
  const none = useGame((s) => s.game.cities.length === 0)
  const nameless = useGame((s) => !s.game.cities.length && !s.game.gov.name)
  const army = useGame((s) => s.army)
  const site = useGame((s) => s.site)
  const armed = useGame((s) => s.game.world.armies.some((a) => a.id === s.army))
  const saving = useGame((s) => s.saving)
  const inside = useGame((s) => s.inside)
  const [arrived, setArrived] = useState(false)
  const bare = useGame((s) => s.bare)

  useEffect(() => {
    document.documentElement.classList.toggle('only-looking', bare)
  }, [bare])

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
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const now = useGame.getState()
      if (now.room) {
        // Only the room closes, not the city behind it.
        e.stopImmediatePropagation()
        now.openRoom(null)
      } else if (now.inside === null) now.clear()
    }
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
          {!placing && (
            <div className="notes">
              <VoteNote />
              <WorldNote />
              <LetterNote />
              <WeatherNote />
            </div>
          )}
          <Government />
          <LostCard />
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
            {!none && <Walkers />}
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
            ) : army !== null && armed ? (
              <ArmyCard key={army} id={army} />
            ) : site !== null ? (
              <SiteCard key={site} id={site} />
            ) : work !== null ? (
              <WorkCard key={work} id={work} />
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
          {away ? <AwayCard /> : nameless && <NewCountry />}
        </>
      )}
    </>
  )
}

