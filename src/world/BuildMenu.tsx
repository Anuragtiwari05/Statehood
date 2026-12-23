import { useEffect, useRef, useState } from 'react'
import { ARMY_BASE, SERVICE, WEAR } from '../game/balance'
import { biggerCost, BUILDS, isBridge, isService, isStop, KINDS, numbers, sizeOf, sizesOf, whyNot, type Group, type Kind } from '../game/builds'
import { repairBuilding, repairCost, statePart } from '../game/gov'
import { gain, nextLevel, refund, whyKeep, type City, type Placed } from '../game/game'
import { amount, Close, Coin, perDay } from '../ui/bits'
import { useGame, type Room } from '../ui/store'
import { StopNumbers, UpgradeOffer } from './Upgrade'
import { isAnyBridge, type BridgeMark } from '../game/bridges'
import { BridgeAbout, BridgeChoice } from './Bridges'
import type { CityWorld, Preview } from './world'

const GROUPS: { id: Group; name: string }[] = [
  { id: 'services', name: 'Services' },
  { id: 'transport', name: 'Transport' },
  { id: 'bridges', name: 'Bridges' },
  { id: 'government', name: 'Government' },
]
/** Remembered while the game is open, because bridges are often built one after the other. */
let lastGroup: Group = 'services'

function Gain({ city, kind }: { city: City; kind: Kind }) {
  const { money, score, jobs } = gain(useGame.getState().game, city, kind)
  return (
    <span className="gain">
      <b className={money < 0 ? 'minus' : 'plus'}>{perDay(money)} a day</b>
      {score >= 0.5 && `, city score +${Math.round(score)}`}
      {jobs >= 100 && `, ${amount(jobs)} jobs`}
    </span>
  )
}

export function BuildMenu({ id, onPick, onShow, onClose }: { id: number; onPick: (kind: Kind) => void; onShow: (placed: Placed) => void; onClose: () => void }) {
  const city = useGame((s) => s.game.cities.find((c) => c.id === id))
  const money = useGame((s) => s.game.money)
  const [group, setGroup] = useState(lastGroup)
  if (!city) return null
  const choose = (g: Group) => {
    lastGroup = g
    setGroup(g)
  }
  return (
    <section className="card inside menu" aria-label="Build">
      <Close onClick={onClose} />
      <h2>Build</h2>
      <div className="groups" role="group" aria-label="Kind of building">
        {GROUPS.map((g) => (
          <button key={g.id} aria-pressed={g.id === group} onClick={() => choose(g.id)}>
            {g.name}
          </button>
        ))}
      </div>
      {group === 'government' && !city.capital ? (
        <p className="hint">Government buildings stand only in your capital.</p>
      ) : (
        <ul>
          {KINDS.filter((k) => BUILDS[k].group === group && (!isBridge(k) || k === 'bridge_beam')).map((kind) => {
            const { name, about } = isBridge(kind) ? ROAD_BRIDGE : BUILDS[kind]
            const { cost: list, perMetre } = numbers(kind)
            const cost = Math.round(list * statePart(useGame.getState().game, kind))
            const built = isService(kind) && city.placed.find((p) => p.kind === kind)
            const stands = built && !built.waiting ? built : null
            const why = stands ? '' : (built ? 'Built. It finds its place next time you come in.' : whyNot(kind, city)) || (cost > money ? `You need ${amount(cost - money)} more money.` : '')
            return (
              <li key={kind}>
                <button disabled={!!why} onClick={() => (stands ? onShow(stands) : onPick(kind))}>
                  <img src={`${import.meta.env.BASE_URL}thumbs/${isBridge(kind) ? 'bridge' : kind}.webp`} alt="" width="96" height="64" loading="lazy" />
                  <span className="words">
                    <span className="row">
                      <strong>{name}</strong>
                      <span className="price">
                        {stands ? (
                          `Size ${sizeOf(stands)}`
                        ) : (
                          <>
                            {perMetre ? 'from ' : ''}
                            <Coin /> {amount(cost)}
                          </>
                        )}
                      </span>
                    </span>
                    <span>{why || (stands ? 'Built. Make it bigger or repair it.' : about)}</span>
                    {!why && !stands && !isBridge(kind) && <Gain city={city} kind={kind} />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** The type is chosen when the place is known. */
const ROAD_BRIDGE = { name: 'Road bridge', about: 'Five types and always three new designs. You give it a name.' }

interface PlacingProps {
  kind: Kind
  preview: Preview | null
  world: CityWorld | null
  mark: BridgeMark | null
  onMark: (mark: BridgeMark) => void
  onTurn: (step: number) => void
  onCancel: () => void
  onBuild: () => void
}

export function PlacingCard({ kind: picked, preview, world, mark, onMark, onTurn, onCancel, onBuild }: PlacingProps) {
  const money = useGame((s) => s.game.money)
  const card = useRef<HTMLElement>(null)
  useEffect(() => card.current?.focus({ preventScroll: true }), [])
  // Another type of bridge is another kind of building.
  const kind = preview?.kind ?? picked
  const { name } = isBridge(kind) ? ROAD_BRIDGE : BUILDS[kind]
  const check = preview?.check
  const placed = preview?.placed
  const cost = check ? Math.round(check.cost * statePart(useGame.getState().game, kind)) : 0
  const poor = check?.ok && cost > money ? `You need ${amount(cost - money)} more money.` : ''
  const step = kind === 'airport' ? Math.PI / 8 : Math.PI / 2
  const turns = !!placed && !isBridge(kind) && kind !== 'rail_bridge' && kind !== 'station' && kind !== 'port'
  const how = kind === 'rail_bridge' ? 'This is where your railway meets the river.' : isBridge(kind) ? 'Tap a yellow place on the river to move it.' : kind === 'rail' ? 'Tap or drag to choose another line.' : 'Tap a place or drag the building.'
  return (
    <section ref={card} className="card inside placing" tabIndex={-1} aria-label={`Place: ${name}`}>
      <h2>
        {name}
        {check && placed && (
          <small>
            <Coin /> {amount(cost)}
          </small>
        )}
      </h2>
      <p className={check && (!check.ok || poor) ? 'problem' : 'fine'} role="status">
        {!check ? 'Looking for a good place' : poor || check.text || 'This is a good place.'}
      </p>
      {placed && !(isAnyBridge(kind) && !check?.ok) && <p className="hint">{how}</p>}
      {placed && isAnyBridge(kind) && world && <BridgeChoice preview={preview} world={world} mark={mark} onMark={onMark} />}
      <div className="buttons">
        {turns && kind === 'rail' && (
          <button aria-label="Change direction" title="Change direction" onClick={() => onTurn(step)}>
            <Turned />
          </button>
        )}
        {turns && kind !== 'rail' && (
          <>
            <button aria-label="Turn left" title="Turn left" onClick={() => onTurn(step)}>
              <Turned />
            </button>
            <button aria-label="Turn right" title="Turn right" onClick={() => onTurn(-step)}>
              <Turned right />
            </button>
          </>
        )}
        <button onClick={onCancel}>Cancel</button>
        {placed && (
          <button className="main" disabled={!check?.ok || !!poor} onClick={onBuild}>
            Build
          </button>
        )}
      </div>
    </section>
  )
}

/** One building that stands already. */
export function BuiltCard({ id, placed: tapped, onTrains, onClose }: { id: number; placed: Placed; onTrains: () => void; onClose: () => void }) {
  const city = useGame((s) => s.game.cities.find((c) => c.id === id))
  const railways = useGame((s) => s.game.railways)
  const money = useGame((s) => s.game.money)
  const [asking, setAsking] = useState(false)
  const [upgrading, setUpgrading] = useState(false)
  useEffect(() => (setAsking(false), setUpgrading(false)), [tapped])
  // It gets older and bigger, but it stays the same building.
  const placed = city?.placed.find((p) => p.kind === tapped.kind && p.x === tapped.x && p.z === tapped.z)
  if (!city || !placed) return null
  const kind = placed.kind as Kind
  const without = { ...city, placed: city.placed.filter((p) => p !== placed) }
  const why = whyKeep(city, placed, railways)
  const { act, openRoom, openStation, enlarge } = useGame.getState()
  const list = biggerCost(placed)
  const bigger = list === null ? null : Math.round(list * statePart(useGame.getState().game, kind))
  const repair = repairCost(placed)
  const worn = placed.worn ?? 0
  const stop = isStop(kind)
  if (upgrading && stop && !placed.upgrade) {
    return (
      <section className="card inside offer" aria-label={`Upgrade ${BUILDS[kind].name}`}>
        <Close onClick={onClose} />
        <h2>Upgrade the {BUILDS[kind].name.toLowerCase()}</h2>
        <UpgradeOffer id={id} placed={placed} onDone={() => setUpgrading(false)} />
      </section>
    )
  }
  return (
    <section className="card inside" aria-label={placed.bridge?.name ?? BUILDS[kind].name}>
      <Close onClick={onClose} />
      <h2>{placed.bridge?.name ?? BUILDS[kind].name}</h2>
      {stop ? <StopNumbers id={id} placed={placed} /> : placed.bridge ? <BridgeAbout key={placed.bridge.name} id={id} placed={placed} /> : <p>{BUILDS[kind].about}</p>}
      <p>
        {kind === 'army' ? `Size ${sizeOf(placed)} of ${sizesOf(kind)}, trains up to ${amount(ARMY_BASE.soldiers[sizeOf(placed) - 1])} soldiers. It costs ${amount(ARMY_BASE.upkeep[sizeOf(placed) - 1])} a day, and more for each soldier.` : isService(kind) ? `Size ${sizeOf(placed)} of ${SERVICE.serves.length}, for ${amount(SERVICE.serves[sizeOf(placed) - 1])} people.` : !stop && <Gain city={without} kind={kind} />}
        {worn > WEAR.fine && <b className="minus"> {Math.round(worn * 100)}% worn out, so it does less.</b>}
      </p>
      {kind === 'army' && bigger !== null && !asking && <p className="hint">The next size trains up to {amount(ARMY_BASE.soldiers[sizeOf(placed)])} soldiers. They come little by little.</p>}
      {stop && !asking && (
        <div className="buttons">
          <button className="main" onClick={() => openStation(id, kind as 'station' | 'airport')}>
            Enter
          </button>
          {!placed.upgrade && nextLevel(useGame.getState().game, placed) && <button onClick={() => setUpgrading(true)}>Upgrade</button>}
          {kind === 'station' && <button onClick={onTrains}>Trains</button>}
        </div>
      )}
      {BUILDS[kind].group === 'government' && !asking && (
        <button className="main" onClick={() => openRoom(kind as Room)}>
          Go inside
        </button>
      )}
      {!asking && (bigger !== null || (repair > 0 && worn > 0.05)) && (
        <div className="buttons">
          {bigger !== null && (
            <button className="main" disabled={bigger > money} onClick={() => enlarge(id, kind)}>
              Bigger for <Coin /> {amount(bigger)}
            </button>
          )}
          {repair > 0 && worn > 0.05 && (
            <button disabled={repair > money} onClick={() => act((g) => repairBuilding(g, id, placed))}>
              <span className="price">
                Repair, <Coin /> {amount(repair)}
              </span>
            </button>
          )}
        </div>
      )}
      {why ? (
        <p className="hint">{why}</p>
      ) : asking ? (
        <>
          <p>
            Take it away and get back <b>{amount(refund(placed))}</b> of the {amount(placed.paid ?? 0)} you paid?
          </p>
          <div className="buttons">
            <button onClick={() => setAsking(false)}>Keep it</button>
            <button
              className="danger"
              onClick={() => {
                useGame.getState().remove(id, placed)
                onClose()
              }}
            >
              Remove
            </button>
          </div>
        </>
      ) : (
        <div className="buttons">
          <button onClick={() => setAsking(true)}>Remove</button>
        </div>
      )}
    </section>
  )
}

const Turned = ({ right = false }: { right?: boolean }) => (
  <svg viewBox="0 0 20 20" width="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={right ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M4 8.5h8.2a4.2 4.2 0 0 1 0 8.4H8M7.6 4.6L3.7 8.5l3.9 3.9" />
  </svg>
)
