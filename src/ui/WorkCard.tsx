import { WEAR, WORKS } from '../game/balance'
import { repairWork, workRepairs } from '../game/gov'
import { missing, onRiver, watered } from '../game/river'
import { farmLand, gives, growWork, removeWork, supply, workCost, workUpkeep, WORK_NAMES } from '../game/works'
import { people } from '../map/draw'
import { amount, Close, Coin } from './bits'
import { useGame } from './store'

/** A farm, mine or oil well on the map. */
export function WorkCard({ id }: { id: number }) {
  const game = useGame((s) => s.game)
  const { clear, act } = useGame.getState()
  const work = game.works.find((w) => w.id === id)
  if (!work) return null
  const farm = work.kind === 'farm'
  const next = workCost(work.kind, work.size + 1)
  const wet = farm ? watered(work, game) : 1
  const more = WORKS.gives[work.size] * (farm ? farmLand(work.x, work.z) * wet : 1)
  const repair = workRepairs(work)
  const s = supply(game)
  const needed = farm ? Math.max(0, s.eat - s.food) : s.need
  return (
    <section className="card">
      <Close onClick={clear} />
      <h2>{WORK_NAMES[work.kind]}</h2>
      <p>
        Size {work.size} of {WORKS.gives.length}. {farm ? `Feeds ${people(gives(work) * wet)} people.` : `Enough ${work.kind} for ${people(gives(work))} factory workers.`}
      </p>
      {wet < 0.995 && (
        <p className="minus">
          {missing(game) > 0 ? 'The dam in Sangistan keeps the water of the river back.' : 'You share the river with Zarkhez.'} This farm grows {Math.round((1 - wet) * 100)}% less.
        </p>
      )}
      {farm && wet >= 0.995 && onRiver(work) > 0.3 && <p className="hint">It gets its water from the river.</p>}
      <dl>
        <div>
          <dt>Running cost</dt>
          <dd>{amount(workUpkeep(work))} a day</dd>
        </div>
        <div>
          <dt>Worn out</dt>
          <dd className={work.worn > WEAR.fine ? 'minus' : ''}>{Math.round(work.worn * 100)}%</dd>
        </div>
      </dl>
      <p className="hint">
        {farm
          ? needed > 0
            ? `Your cities still buy food for ${people(needed)} people abroad.`
            : 'Your country grows enough food. The rest is sold abroad.'
          : needed > 0
            ? `Your factories give work to ${people(needed)} people. With their own ${work.kind} they earn more. The rest is sold abroad.`
            : `You have no factories, so the ${work.kind} is sold abroad.`}
      </p>
      <div className="buttons">
        <button onClick={() => act((g) => removeWork(g, id)) && clear()}>Take away</button>
        {repair > 0 && work.worn > 0.05 && (
          <button disabled={repair > game.money} onClick={() => act((g) => repairWork(g, id))}>
            Repair, {amount(repair)}
          </button>
        )}
      </div>
      {next !== null && (
        <>
          <button className="main" disabled={next > game.money} onClick={() => act((g) => growWork(g, id))}>
            <span className="price">
              Make it bigger for <Coin /> {amount(next)}
            </span>
          </button>
          <p className="hint">Then {farm ? 'it feeds' : 'it is enough for'} {people(more)}.</p>
        </>
      )}
    </section>
  )
}
