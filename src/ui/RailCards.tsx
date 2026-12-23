import { useState } from 'react'
import { LAND, RAILWAY } from '../game/balance'
import type { City } from '../game/game'
import { checkRoute, hasStation, lineBetween, lineMoney, railwayRoute, whyNoLine, type LineMoney } from '../game/railway'
import { railwayMoney } from '../game/timetable'
import { people } from '../map/draw'
import { amount, Close, Coin, perDay } from './bits'
import { useGame } from './store'

const km = (length: number) => `${Math.round(length * LAND.kmPerUnit)} km`

function Numbers({ length, bridges, money }: { length: number; bridges: number; money: LineMoney }) {
  return (
    <dl className="numbers">
      <div>
        <dt>Length</dt>
        <dd>
          {km(length)}
          {bridges > 0 && `, ${bridges} ${bridges === 1 ? 'bridge' : 'bridges'}`}
        </dd>
      </div>
      <div>
        <dt>Passengers</dt>
        <dd>{people(money.passengers)} a day</dd>
      </div>
      {money.freight > 0 && (
        <div>
          <dt>Goods for the port</dt>
          <dd className="plus">{perDay(money.freight)}</dd>
        </div>
      )}
      <div>
        <dt>Money per day</dt>
        <dd className={money.profit < 0 ? 'minus' : 'plus'}>{perDay(money.profit)}</dd>
      </div>
    </dl>
  )
}

/** Plan a railway: choose the other city, look at the way, pay. */
export function LineCard() {
  const line = useGame((s) => s.line)!
  const game = useGame((s) => s.game)
  const { joinLine, buildLine, clear } = useGame.getState()
  const from = game.cities.find((c) => c.id === line.from)!
  const to = game.cities.find((c) => c.id === line.to)
  if (!to || !line.points) {
    const open = game.cities.filter((c) => c !== from && !whyNoLine(game, from.id, c.id))
    const closed = game.cities.filter((c) => c !== from && !hasStation(c))
    return (
      <section className="card">
        <Close onClick={clear} />
        <h2>Railway from {from.name}</h2>
        {line.text ? (
          <p className="problem" role="status">
            {line.text}
          </p>
        ) : (
          <p>{open.length ? 'Which city should it go to?' : 'There is no city to join.'}</p>
        )}
        {open.length > 0 && (
          <div className="choices">
            {open.map((c) => (
              <button key={c.id} onClick={() => joinLine(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        )}
        <p className="hint">
          {open.length > 0 && `Or drag from ${from.name} to draw the line yourself. `}
          {closed.length > 0 && `No station yet: ${closed.map((c) => c.name).join(', ')}.`}
        </p>
      </section>
    )
  }
  const check = checkRoute(line.points)
  const money = lineMoney(from, to, check.length, check.upkeep)
  const problem = check.text || (check.cost > game.money ? `You need ${amount(check.cost - game.money)} more money.` : '')
  return (
    <section className="card">
      <Close onClick={clear} />
      <h2>
        {from.name} to {to.name}
      </h2>
      <Numbers length={check.length} bridges={check.bridges} money={money} />
      <p className={problem ? 'problem' : 'hint'} role="status">
        {problem || (money.profit < 0 ? 'This line loses money until the cities are bigger.' : `Drag from ${from.name} to draw it another way.`)}
      </p>
      <div className="buttons">
        {line.byHand ? <button onClick={() => joinLine(to.id)}>Best way</button> : <button onClick={clear}>Cancel</button>}
        <button className="main" disabled={!!problem} onClick={buildLine}>
          Build for <Coin /> {amount(check.cost)}
        </button>
      </div>
    </section>
  )
}

/** A railway that stands already. */
export function RailwayCard({ id }: { id: number }) {
  const game = useGame((s) => s.game)
  const { clear, closeLine } = useGame.getState()
  const [asking, setAsking] = useState(false)
  const r = game.railways.find((x) => x.id === id)
  if (!r) return null
  const [a, b] = [r.a, r.b].map((n) => game.cities.find((c) => c.id === n)!)
  const { length, bridges } = railwayRoute(r)
  return (
    <section className="card">
      <Close onClick={clear} />
      <h2>
        {a.name} to {b.name}
      </h2>
      <p>Trains stop at the station of each city. Enter a city to see them.</p>
      <Numbers length={length} bridges={bridges} money={railwayMoney(game, r)} />
      {asking && (
        <p>
          Close it and get back <b>{amount(r.paid * RAILWAY.refund)}</b> of the {amount(r.paid)} you paid?
        </p>
      )}
      <div className="buttons">
        {asking ? (
          <>
            <button onClick={() => setAsking(false)}>Keep it</button>
            <button className="danger" onClick={() => closeLine(id)}>
              Close the line
            </button>
          </>
        ) : (
          <button onClick={() => setAsking(true)}>Close the line</button>
        )}
      </div>
    </section>
  )
}

/** The lines of a city, and the way to a new one. */
export function CityRail({ city }: { city: City }) {
  const game = useGame((s) => s.game)
  const { tapRailway, startLine } = useGame.getState()
  const lines = game.railways.filter((r) => r.a === city.id || r.b === city.id)
  const others = game.cities.filter((c) => c.id !== city.id)
  if (!others.length) return null
  if (!hasStation(city)) return <p className="hint">To join it by rail, enter the city and build a railway line and a station.</p>
  const free = others.some((c) => !lineBetween(game.railways, city.id, c.id))
  return (
    <div className="rail">
      {lines.map((r) => {
        const { profit } = railwayMoney(game, r)
        return (
          <button key={r.id} className="line" onClick={() => tapRailway(r.id)}>
            <span>Rail to {game.cities.find((c) => c.id === (r.a === city.id ? r.b : r.a))!.name}</span>
            <b className={profit < 0 ? 'minus' : 'plus'}>{perDay(profit)}</b>
          </button>
        )
      })}
      {free && <button onClick={() => startLine(city.id)}>Join by rail</button>}
    </div>
  )
}
