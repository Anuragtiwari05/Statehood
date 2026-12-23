import { useEffect, useMemo, useState } from 'react'
import { BRIDGE } from '../game/balance'
import { allBridges, BRIDGE_TYPES, bridgeName, describe, designOf, fits, newDesigns, RAIL_TYPES, suited, typeOf, type BridgeMark, type BridgeType, type Design } from '../game/bridges'
import { renameBridge, type Placed } from '../game/game'
import { useGame } from '../ui/store'
import type { CityWorld, Preview } from './world'

export const TYPE_NAMES: Record<BridgeType, string> = { susp: 'Suspension', cable: 'Cable-stayed', arch: 'Arch', truss: 'Truss', beam: 'Beam' }

interface ChoiceProps {
  preview: Preview
  world: CityWorld
  mark: BridgeMark | null
  onMark: (mark: BridgeMark) => void
}

/** Choose a type, one of three new designs, and a name. */
export function BridgeChoice({ preview, world, mark, onMark }: ChoiceProps) {
  const rail = preview.kind === 'rail_bridge'
  const long = preview.length ?? 100
  const types = rail ? RAIL_TYPES : BRIDGE_TYPES
  const best = useMemo(() => suited(long, types), [long, rail])
  const [type, setType] = useState<BridgeType>(best[0] ?? 'beam')
  const [round, setRound] = useState(0)
  const [designs, setDesigns] = useState<{ design: Design; picture: string }[]>([])
  const [own, setOwn] = useState<string | null>(null)

  useEffect(() => {
    const { game } = useGame.getState()
    const found = newDesigns(allBridges(game), type, Math.floor(game.day) * 31 + allBridges(game).length * 7 + round * 1009)
    const list = found.map((design) => ({ design, picture: world.portrait(design, long, rail ? 7 : 6, rail) }))
    setDesigns(list)
    take(found[0])
  }, [type, round])

  const name = own ?? mark?.name ?? ''
  function take(d: Design) {
    onMark({ type: d.type, seed: d.seed, name: own ?? bridgeName(useGame.getState().game, d.seed) })
    world.setBridge(d)
  }
  const chosen = designs.find((d) => d.design.seed === mark?.seed)?.design
  return (
    <div className="bridges">
      <p className="hint">
        Good for {Math.round(long)} metres: {best.map((t) => TYPE_NAMES[t].toLowerCase()).join(', ')}.{rail && ' Cables bend too much for heavy trains.'}
      </p>
      <div className="groups" role="group" aria-label="Type of bridge">
        {[...types].sort((a, b) => fits(b, long) - fits(a, long) || best.indexOf(a) - best.indexOf(b)).map((t) => (
          <button key={t} aria-pressed={t === type} onClick={() => setType(t)}>
            {TYPE_NAMES[t]}
          </button>
        ))}
      </div>
      <div className="designs" role="group" aria-label="Designs">
        {designs.map(({ design, picture }, n) => (
          <button key={design.seed} aria-pressed={design.seed === mark?.seed} aria-label={`Design ${n + 1}. ${describe(design)}`} onClick={() => take(design)}>
            <img src={picture} alt="" />
          </button>
        ))}
      </div>
      {chosen && <p className="about">{describe(chosen)}</p>}
      <div className="name">
        <label>
          <span>Name</span>
          <input aria-label="Name of the bridge" value={name} maxLength={BRIDGE.name} onChange={(e) => (setOwn(e.target.value), mark && onMark({ ...mark, name: e.target.value }))} />
        </label>
        <button onClick={() => setRound(round + 1)}>New designs</button>
      </div>
    </div>
  )
}

/** The name and design of a bridge that stands already. */
export function BridgeAbout({ id, placed }: { id: number; placed: Placed }) {
  const [text, setText] = useState<string | null>(null)
  if (!placed.bridge) return null
  const save = () => {
    if (text !== null) useGame.getState().act((g) => renameBridge(g, id, placed, text))
    setText(null)
  }
  return (
    <>
      <p>
        <b>{TYPE_NAMES[typeOf(placed)]} bridge.</b> {describe(designOf(placed.bridge))} No other bridge looks like it.
      </p>
      {text === null ? (
        <button onClick={() => setText(placed.bridge!.name)}>Change the name</button>
      ) : (
        <form
          className="bridges"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <div className="name">
            <label>
              <span>Name</span>
              <input autoFocus value={text} maxLength={BRIDGE.name} onChange={(e) => setText(e.target.value)} />
            </label>
            <button className="main">Save</button>
          </div>
        </form>
      )}
    </>
  )
}
