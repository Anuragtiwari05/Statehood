import { useState } from 'react'
import { WAR, WORLD } from '../game/balance'
import { COUNTRIES } from '../game/countries'
import { countryName, leaderOf, nation, worth } from '../game/nations'
import { declare, endArmy, sendArmy, sendPlanes, siteAt, SITE_LOSS, whyNoPlanes } from '../game/war'
import { countText } from '../map/war'
import { amount, Close, Coin } from './bits'
import { FlagOf } from './leaders'
import { useGame } from './store'
import { Meter } from './World'

/** The army that the player tapped. */
export function ArmyCard({ id }: { id: number }) {
  const game = useGame((s) => s.game)
  const { clear, act } = useGame.getState()
  const army = game.world.armies.find((a) => a.id === id)
  if (!army) return null
  const own = army.owner === 0
  const number = game.world.armies.filter((a) => a.owner === army.owner).indexOf(army) + 1
  const foe = army.target?.startsWith('army:') ? game.world.armies.find((a) => `army:${a.id}` === army.target) : undefined
  const goal = foe ? `the army of ${countryName(game, foe.owner)}` : army.target?.startsWith('at:') ? 'the place you chose' : army.target ? siteAt(game, army.target)?.name : ''
  return (
    <section className="card">
      <Close onClick={clear} />
      <h2>
        <FlagOf n={army.owner} />
        {own ? `Your army ${number}` : `Army of ${COUNTRIES[army.owner].name}`}
      </h2>
      <Meter name="Soldiers" value={(army.men / army.full) * 100} text={`${countText(army.men)} of ${countText(army.full)}`} />
      <p>{army.busy ? 'Fighting now.' : own && goal ? `On the way to ${goal}.` : own ? 'Waiting for you.' : nation(game, army.owner).war !== null ? 'Your enemy.' : 'Your ally. They fight beside you.'}</p>
      {own ? (
        <>
          <p className="hint">Tap a target on the map: a place with a red ring, an enemy army, or land where they should wait.</p>
          <div className="buttons">
            <button onClick={() => (act((g) => endArmy(g, id)), clear())}>Send them home</button>
            <button disabled={!army.target} onClick={() => act((g) => sendArmy(g, id, null))}>
              Stop
            </button>
          </div>
        </>
      ) : (
        nation(game, army.owner).war !== null && <p className="hint">Tap one of your armies first, then tap this one.</p>
      )}
    </section>
  )
}

/** A port, base, airport, railway or capital of another country. */
export function SiteCard({ id }: { id: string }) {
  const game = useGame((s) => s.game)
  const { clear, act, phone, openRoom } = useGame.getState()
  const [asking, setAsking] = useState(false)
  const noor = id === 'noor'
  if (noor && game.world.port !== 0) {
    const holder = game.world.port
    return (
      <section className="card">
        <Close onClick={clear} />
        <h2>{WORLD.port.name}</h2>
        <p>{holder === null ? 'The world council keeps this harbour. Queen Ilsa says it is hers, and General Varko wants it because his country has no sea.' : `${COUNTRIES[holder].name} has this harbour now.`}</p>
        <p className="hint">It is worth {amount(worth(game, WORLD.port.money))} a day. You can buy it from Queen Ilsa, ask the world council, or ask for it after a war.</p>
        <div className="buttons">
          <button onClick={() => phone(holder ?? 2)}>Call {leaderOf(holder ?? 2)}</button>
          <button className="main" onClick={() => openRoom('world')}>
            The world
          </button>
        </div>
      </section>
    )
  }
  const site = siteAt(game, id)
  if (!site) return null
  const n = site.owner
  const war = n > 0 && nation(game, n).war !== null
  const own = game.world.armies.filter((a) => a.owner === 0)
  const planes = whyNoPlanes(game, site)
  const small = n > 0 && game.gov.tension[n - 1] < WORLD.danger
  return (
    <section className="card">
      <Close onClick={clear} />
      <h2>
        <FlagOf n={n} />
        {site.name}
      </h2>
      <p>{site.hp <= 0 ? `Broken. It works again in ${Math.max(1, Math.ceil(site.until - game.day))} days.` : n ? (site.kind === 'capital' ? `The capital of ${COUNTRIES[n].name}. Most of their soldiers guard it.` : war ? 'You can attack this place.' : 'It can only be attacked in a war.') : noor ? `It brings you ${amount(worth(game, WORLD.port.money))} a day.` : 'Your enemies can attack this place.'}</p>
      <Meter name="Standing" value={site.hp} text={`${Math.ceil(site.hp)} of 100`} />
      {n > 0 && (
        <p className="hint">
          When it falls, they lose {WAR.hp[site.kind]} of 100 health: {SITE_LOSS[site.kind]}.
        </p>
      )}
      {war && site.hp > 0 && (
        <>
          <div className="buttons wrap">
            {own.map((a, k) => (
              <button key={a.id} disabled={a.target === id} onClick={() => act((g) => sendArmy(g, a.id, id))}>
                {a.target === id ? `Army ${k + 1} is on it` : `Army ${k + 1}, attack`}
              </button>
            ))}
            <button disabled={!!planes} onClick={() => act((g) => sendPlanes(g, site))}>
              <span className="price">
                Planes, <Coin /> {amount(worth(game, WAR.planes.cost))}
              </span>
            </button>
          </div>
          {planes && <p className="hint">Planes: {planes}</p>}
        </>
      )}
      {n > 0 && !war && nation(game, n).fallen === null && (
        <>
          {asking ? (
            <div className="sure">
              <p>
                Begin a war with {COUNTRIES[n].name}? {small ? 'They did nothing bad enough for a war. Other countries will stop trading with you.' : 'The tension is so high that the world will understand.'}
              </p>
              <div className="buttons">
                <button onClick={() => setAsking(false)}>No</button>
                <button className="danger" onClick={() => (act((g) => declare(g, n)), setAsking(false))}>
                  Begin the war
                </button>
              </div>
            </div>
          ) : (
            <div className="buttons">
              <button onClick={() => setAsking(true)}>Attack</button>
              <button className="main" onClick={() => phone(n)}>
                Call {leaderOf(n)}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

/** The end of the country. */
export function LostCard() {
  const game = useGame((s) => s.game)
  const [none, setNone] = useState(false)
  const { goBack, restart } = useGame.getState()
  const by = game.world.lost
  if (by === null) return null
  return (
    <div className="shade">
      <section className="card away" role="alertdialog" aria-modal="true" aria-label="Your country fell">
        <h2>
          <FlagOf n={by} /> {countryName(game, 0)[0].toUpperCase() + countryName(game, 0).slice(1)} fell
        </h2>
        <p>
          The flag of {COUNTRIES[by].name} is over your capital. {leaderOf(by)} walks through your parliament.
        </p>
        {none ? <p className="problem">There is no save from before the war.</p> : <p>You can go back to the day before the war, and decide differently.</p>}
        <div className="buttons">
          <button onClick={restart}>Start over</button>
          <button className="main" disabled={none} onClick={() => goBack().then((ok) => !ok && setNone(true))}>
            Go back
          </button>
        </div>
      </section>
    </div>
  )
}
