import { UPGRADE } from '../game/balance'
import { BUILDS, sizeOf, type Stop } from '../game/builds'
import { nextLevel, startUpgrade, whyNoUpgrade, type Placed } from '../game/game'
import { LEVEL_TEXT, nextFacts, stopFacts } from '../game/levels'
import { amount, Coin, perDay } from '../ui/bits'
import { useGame } from '../ui/store'

const people = (n: number) => amount(Math.round(n))
const picture = (kind: string, level: number) => `${import.meta.env.BASE_URL}thumbs/${kind}${level}.webp`

/** Level, passengers and money of a station or an airport. */
export function StopNumbers({ id, placed }: { id: number; placed: Placed }) {
  const game = useGame((s) => s.game)
  const city = game.cities.find((c) => c.id === id)
  if (!city) return null
  const facts = stopFacts(game, city, placed)
  const station = placed.kind === 'station'
  return (
    <>
      <dl className="numbers">
        <div>
          <dt>Level</dt>
          <dd>{facts.level}</dd>
        </div>
        <div>
          <dt>{station ? 'Platforms' : 'Gates'}</dt>
          <dd>
            {facts.places}
            {station && facts.free > 0 && `, ${facts.free} free`}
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
      {station && facts.free === facts.places && <p className="hint">No railway comes here yet. Join this city with another one on the map.</p>}
      <Work placed={placed} />
    </>
  )
}

/** How far the work on the next level is. */
function Work({ placed }: { placed: Placed }) {
  const day = useGame((s) => s.game.day)
  const { upgrade } = placed
  if (!upgrade) return null
  const left = Math.max(1, Math.ceil(upgrade.ready - day))
  return (
    <div className="work">
      <p>
        Level {upgrade.size} opens in <b>{left === 1 ? '1 day' : `${left} days`}</b>
      </p>
      <progress max={upgrade.ready - upgrade.began} value={day - upgrade.began} aria-label={`Work on level ${upgrade.size}`} />
      <p className="hint">It earns {UPGRADE.less * 100}% less until then.</p>
    </div>
  )
}

/** Before and after, the price and the time. Nothing is paid before the player says yes. */
export function UpgradeOffer({ id, placed, onDone }: { id: number; placed: Placed; onDone: () => void }) {
  const game = useGame((s) => s.game)
  const city = game.cities.find((c) => c.id === id)
  const next = nextLevel(game, placed)
  const after = city && nextFacts(game, city, placed)
  if (!city || !next || !after) return null
  const kind = placed.kind as Stop
  const now = stopFacts(game, city, { ...placed, upgrade: undefined })
  const why = whyNoUpgrade(game, city, placed)
  const rows: [string, string, string][] = [
    [kind === 'station' ? 'Platforms' : 'Gates', String(now.places), String(after.places)],
    ['Passengers a day', people(now.passengers), people(after.passengers)],
    ['Money per day', perDay(now.money), perDay(after.money)],
    ['Upkeep per day', amount(now.upkeep), amount(after.upkeep)],
    ['Transport score', `+${now.transport}`, `+${after.transport}`],
  ]
  return (
    <div className="upgrade">
      <div className="pictures">
        {[now.level, after.level].map((level) => (
          <figure key={level}>
            <img src={picture(kind, level)} alt="" width="300" height="190" />
            <figcaption>Level {level}</figcaption>
          </figure>
        ))}
      </div>
      <p>{LEVEL_TEXT[kind][next.size - 1]}</p>
      <table>
        <thead>
          <tr>
            <td />
            <th scope="col">Now</th>
            <th scope="col">After</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, a, b]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{a}</td>
              <td className={a === b ? '' : name.startsWith('Upkeep') ? 'more' : 'new'}>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {kind === 'station' && <p className="hint">Each platform is for one railway line. More lines bring more passengers.</p>}
      <p className={why ? 'problem' : 'hint'}>{why || `The work takes ${next.days} days. The ${BUILDS[kind].name.toLowerCase()} stays open, but earns ${UPGRADE.less * 100}% less until then.`}</p>
      <div className="buttons">
        <button onClick={onDone}>Not now</button>
        <button
          className="main"
          disabled={!!why}
          onClick={() => {
            if (useGame.getState().act((g) => (sizeOf(placed) + 1 === next.size ? startUpgrade(g, id, kind) : null))) onDone()
          }}
        >
          Build for <Coin /> {amount(next.cost)}
        </button>
      </div>
    </div>
  )
}
