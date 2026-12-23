import { useState } from 'react'
import { TIMETABLE } from '../game/balance'
import type { Game } from '../game/game'
import { changeTrain, clockText, railMoney, routeText, startTrain, stationFacts, stopTrain, trainsAt, ways, whyNoTrain, type Departure, type Train } from '../game/timetable'
import { people } from '../map/draw'
import { amount, Close, perDay } from './bits'
import { useGame } from './store'

const often = (hours: number) => (hours === 1 ? 'Every hour' : `Every ${hours} hours`)

/** What a station does: its level, its passengers and its money. */
export function StationNumbers({ id }: { id: number }) {
  const game = useGame((s) => s.game)
  const city = game.cities.find((c) => c.id === id)
  if (!city) return null
  const facts = stationFacts(game, city)
  return (
    <>
      <dl className="numbers">
        <div>
          <dt>Level</dt>
          <dd>{facts.level}</dd>
        </div>
        <div>
          <dt>Platforms</dt>
          <dd>
            {facts.platforms.length + facts.free}
            {facts.free > 0 && `, ${facts.free} free`}
          </dd>
        </div>
        <div>
          <dt>Passengers</dt>
          <dd>{people(facts.passengers)} a day</dd>
        </div>
        <div>
          <dt>Money per day</dt>
          <dd className={facts.money < 0 ? 'minus' : 'plus'}>{perDay(facts.money)}</dd>
        </div>
      </dl>
      {!facts.platforms.length && <p className="hint">No railway comes here yet. Join this city with another one on the map.</p>}
    </>
  )
}

function Often({ value, label, onChange }: { value: number; label: string; onChange: (hours: number) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {TIMETABLE.every.map((h) => (
        <option key={h} value={h}>
          {often(h)}
        </option>
      ))}
    </select>
  )
}

function Row({ game, train, id }: { game: Game; train: Train; id: number }) {
  const { act } = useGame.getState()
  // Seen from this city, the other end comes last.
  const stops = train.stops.at(-1) === id ? [...train.stops].reverse() : train.stops
  const name = (stops[0] === id ? '' : `${game.cities.find((c) => c.id === stops[0])?.name} to `) + routeText(game, stops)
  return (
    <li>
      <b>{name}</b>
      <span>
        <Often value={train.every} label={`How often the train to ${name} runs`} onChange={(h) => act((g) => changeTrain(g, train.id, h))} />
        <button onClick={() => act((g) => stopTrain(g, train.id))} aria-label={`Stop the train to ${name}`}>
          Stop
        </button>
      </span>
    </li>
  )
}

/** The player's timetable: which trains run from this city, on which way and how often. */
export function TrainsCard({ id, next, onClose }: { id: number; next?: Departure[]; onClose: () => void }) {
  const game = useGame((s) => s.game)
  const [adding, setAdding] = useState(false)
  const [to, setTo] = useState<number | null>(null)
  const [way, setWay] = useState(0)
  const [every, setEvery] = useState(TIMETABLE.normal)
  const city = game.cities.find((c) => c.id === id)
  if (!city) return null
  const trains = trainsAt(game, id)
  const reach = game.cities.filter((c) => c.id !== id && ways(game, id, c.id).length)
  const all = to === null ? [] : ways(game, id, to)
  const stops = all[way]
  const why = stops ? whyNoTrain(game, stops) : ''
  const more = stops && !why ? railMoney(startTrain(game, stops, every)!) - railMoney(game) : 0
  const choose = (city: number) => {
    const list = ways(game, id, city)
    setTo(city)
    // Start with a way that has no train yet.
    setWay(Math.max(0, list.findIndex((w) => !whyNoTrain(game, w))))
  }
  return (
    <section className="card inside trains" aria-label="Trains and timetable">
      <Close onClick={onClose} />
      <h2>Trains from {city.name}</h2>
      {next && next.length > 0 && (
        <table>
          <caption>Next trains</caption>
          <tbody>
            {next.slice(0, 4).map((d) => (
              <tr key={`${d.train}-${d.leave}-${d.to}`}>
                <td>{clockText(d.leave)}</td>
                <td>
                  {d.to}
                  {d.via && <small> via {d.via}</small>}
                </td>
                <td>
                  <small>Platform</small> {d.platform}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {trains.length > 0 ? (
        <ul>
          {trains.map((t) => (
            <Row key={t.id} game={game} train={t} id={id} />
          ))}
        </ul>
      ) : (
        <p>{reach.length ? 'No train runs from here now.' : 'Join this city with another one by rail first. You do that on the map.'}</p>
      )}
      {reach.length > 0 && !adding && (
        <button className="main" onClick={() => setAdding(true)}>
          New train
        </button>
      )}
      {adding && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!stops || !useGame.getState().act((g) => startTrain(g, stops, every))) return
            setAdding(false)
            setTo(null)
          }}
        >
          <label>
            Go to
            <select value={to ?? ''} onChange={(e) => choose(Number(e.target.value))}>
              <option value="" disabled>
                Choose a city
              </option>
              {reach.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {to !== null && (
            <fieldset>
              <legend>Which way</legend>
              {all.map((w, n) => (
                <label key={w.join()} className={n === way ? 'on' : ''}>
                  <input type="radio" name="way" checked={n === way} onChange={() => setWay(n)} />
                  {w.length === 2 ? 'Direct' : `Via ${w.slice(1, -1).map((c) => game.cities.find((x) => x.id === c)?.name).join(', ')}`}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            How often
            <Often value={every} label="How often" onChange={setEvery} />
          </label>
          {why ? <p className="problem">{why}</p> : stops && <p>
            With this train your railways earn <b className={more < 0 ? 'minus' : 'plus'}>{amount(Math.abs(more))} {more < 0 ? 'less' : 'more'}</b> a day.
          </p>}
          <div className="buttons">
            <button type="button" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button className="main" disabled={!stops || !!why}>
              Start the train
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
