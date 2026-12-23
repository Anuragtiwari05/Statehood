import { useState } from 'react'
import { WAR, WORLD } from '../game/balance'
import { COUNTRIES } from '../game/countries'
import { dateText, type Game } from '../game/game'
import { atWar, countryName, free, knownArmy, landTax, leaderOf, nation, peopleOf, tradeWith, worth } from '../game/nations'
import { askPeace, DEALS, lead, raiseArmy, reserves, whyNoArmy } from '../game/war'
import { careFor, councilVote, decide, greeting, loanSum, MOTIONS, portPrice, talk, tell, visit, waterPrice, whyNotTalk, whyNoVote, type CouncilVote, type Motion, type Topic } from '../game/world'
import { mapControls } from '../map/CountryMap'
import { people } from '../map/draw'
import { amount, Close, Coin, intoFocus, perDay } from './bits'
import { FlagOf, Portrait, type Mood } from './leaders'
import { useGame } from './store'

const moodOf = (game: Game, n: number): Mood => (nation(game, n).war !== null || nation(game, n).trust < 32 || game.gov.tension[n - 1] > 62 ? 'angry' : nation(game, n).trust > 66 ? 'happy' : 'calm')
export const tensionWord = (t: number) => (t < 25 ? 'calm' : t < 45 ? 'watchful' : t < 65 ? 'angry' : t < WORLD.danger ? 'close to war' : 'war can begin any day')

export const Meter = ({ name, value, text, bad = false }: { name: string; value: number; text?: string; bad?: boolean }) => {
  const good = bad ? 100 - value : value
  return (
    <div className="meter">
      <span className="row">
        <span>{name}</span>
        <b>{text ?? Math.round(value)}</b>
      </span>
      <span className={`track ${good > 60 ? 'good' : good > 34 ? 'middle' : 'low'}`}>
        <i style={{ transform: `scaleX(${Math.max(0.01, value / 100)})` }} />
      </span>
    </div>
  )
}

/** Things from outside that wait for the player. */
function News() {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  return (
    <ul className="letters">
      {game.world.news.map((e) => {
        const t = tell(game, e)
        const left = Math.max(1, Math.ceil(e.day + WORLD.events.wait - game.day))
        return (
          <li key={e.id} className="news">
            {!['spies', 'secret', 'port', 'rebels'].includes(e.kind) && <Portrait n={e.from} mood={e.kind === 'flood' || e.kind === 'join' ? 'calm' : e.kind === 'peace' || e.kind === 'rival' ? 'calm' : 'angry'} />}
            <div>
              <small>
                {t.who}, {left} {left === 1 ? 'day' : 'days'} left to answer
              </small>
              <h4>{t.title}</h4>
              <p>{t.text}</p>
            </div>
            <div className="picks">
              {t.choices.map((c, k) => (
                <button key={k} disabled={(c.cost ?? 0) > game.money} onClick={() => act((g) => decide(g, e.id, k))}>
                  <strong>
                    {c.text}
                    {c.cost ? (
                      <span className="price">
                        <Coin /> {amount(c.cost)}
                      </span>
                    ) : null}
                  </strong>
                  <span>{(c.cost ?? 0) > game.money ? 'You do not have enough money.' : c.hint}</span>
                </button>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function World() {
  const game = useGame((s) => s.game)
  const call = useGame((s) => s.call)
  const { phone, openRoom } = useGame.getState()
  const [council, setCouncil] = useState(false)
  const w = game.world
  const title = call ? leaderOf(call) : council ? 'World council' : 'The world'
  return (
    <div className="rooms" onClick={(e) => e.target === e.currentTarget && openRoom(null)}>
      <section className="card room" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={intoFocus}>
        <Close onClick={() => openRoom(null)} />
        <h2>
          {call && <FlagOf n={nation(game, call).fallen !== null ? 0 : call} />}
          {title}
        </h2>
        <div className="inner" key={`${call}${council}`}>
          {call ? (
            nation(game, call).fallen !== null ? (
              <Land n={call} />
            ) : (
              <Call n={call} />
            )
          ) : council ? (
            <Council />
          ) : (
            <>
              <div className="two">
                <Meter name="Health of your country" value={w.hp} text={`${Math.ceil(w.hp)} of 100`} />
                <Meter name="What the world thinks of you" value={w.respect} text={w.respect > 66 ? 'respected' : w.respect > 42 ? 'normal' : w.respect > 22 ? 'not trusted' : 'hated'} />
              </div>
              {w.news.length > 0 && (
                <>
                  <h3>Waiting for your decision</h3>
                  <News />
                </>
              )}
              {atWar(game) && <WarRoom />}
              <h3>Neighbours</h3>
              {w.trip && <p className="hint">You are on a visit to {COUNTRIES[w.trip.to].name}. You come home in {Math.max(1, Math.ceil(w.trip.until - game.day))} days.</p>}
              <ul className="nations">
                {[1, 2, 3, 4].map((n) => (
                  <Neighbour key={n} n={n} />
                ))}
              </ul>
              <h3>World council</h3>
              <p>All countries vote there. It can punish a country, help one, stop a war, or give you {WORLD.port.name}.</p>
              <button onClick={() => setCouncil(true)}>Go to the council</button>
            </>
          )}
          {(call || council) && (
            <button
              onClick={() => {
                phone(null)
                setCouncil(false)
              }}
            >
              Back to the world
            </button>
          )}
        </div>
      </section>
    </div>
  )
}

function Neighbour({ n }: { n: number }) {
  const game = useGame((s) => s.game)
  const o = nation(game, n)
  const t = game.gov.tension[n - 1]
  const tags = [o.war !== null && 'At war', o.ally && 'Ally', o.deal && 'Trade', o.sanction && 'Border closed', o.loan && 'You owe money'].filter(Boolean)
  return (
    <li>
      <Portrait n={n} mood={moodOf(game, n)} />
      <div>
        <strong>
          <FlagOf n={o.fallen !== null ? 0 : n} /> {COUNTRIES[n].name}
        </strong>
        {o.fallen !== null ? (
          <Meter name="Your land now. People are" value={o.calm} text={o.calm > 60 ? 'quiet' : o.calm > 30 ? 'unhappy' : 'close to an uprising'} />
        ) : (
          <>
            <small>
              {leaderOf(n)}
              {tags.length > 0 && <em>{tags.join(', ')}</em>}
            </small>
            <div className="two">
              <Meter name="Trust" value={o.trust} />
              <Meter name="Tension" value={t} bad />
            </div>
          </>
        )}
      </div>
      <button onClick={() => useGame.getState().phone(n)}>{o.fallen !== null ? 'Open' : o.war !== null ? 'Talk' : 'Call'}</button>
    </li>
  )
}

const ASK: Record<Topic, string> = {
  trade: 'Let us trade', stop: 'I stop our trade', borrow: 'Lend me money', repay: 'Here is your money', ally: 'Let us stand together', warn: 'I warn you', sorry: 'I am sorry', help: 'I want to help you', sanction: 'I close the border', port: `Sell me ${WORLD.port.name}`, peace: 'Peace', water: 'Open the gates of the dam',
}

/** A phone call with a leader. */
function Call({ n }: { n: number }) {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const [said, setSaid] = useState<{ text: string; mood: Mood } | null>(null)
  const o = nation(game, n)
  const t = game.gov.tension[n - 1]
  const war = o.war !== null
  const topics: Topic[] = war ? [] : [o.deal ? 'stop' : 'trade', o.loan ? 'repay' : 'borrow', 'ally', 'warn', 'sorry', 'help', 'sanction', ...(n === 1 && game.world.dam ? (['water'] as Topic[]) : []), ...(n === 2 && game.world.port !== 0 ? (['port'] as Topic[]) : [])]
  const about = (k: Topic) =>
    ({
      trade: `About ${amount(tradeWith(game, n))} a day`,
      stop: `You lose ${amount(tradeWith(game, n))} a day`,
      borrow: `${amount(loanSum(game, n))} for one year`,
      repay: o.loan ? amount(o.loan.sum) : '',
      ally: o.ally ? 'Allies already' : 'They help you in a war',
      warn: 'Works when your army is strong',
      sorry: 'Less tension',
      help: amount(worth(game, WORLD.help)),
      sanction: o.sanction === 'us' ? 'Goods can pass again' : 'No goods from them',
      port: amount(portPrice(game)),
      peace: '',
      water: `${waterPrice(game) ? amount(waterPrice(game)) : 'For free, because he trusts you'}, for one year`,
    })[k]
  return (
    <>
      <div className="call">
        <Portrait n={n} mood={said?.mood ?? moodOf(game, n)} />
        <blockquote role="status">
          <p>{said?.text ?? greeting(game, n)}</p>
        </blockquote>
      </div>
      <div className="two">
        <Meter name="Trust" value={o.trust} />
        <Meter name="Tension at the border" value={t} text={`${Math.round(t)}, ${tensionWord(t)}`} bad />
      </div>
      {war ? (
        <>
          <h3>Ask for peace</h3>
          <p className="hint">{lead(game, n) > 25 ? 'You are winning. They will listen.' : lead(game, n) > -12 ? 'Nobody is winning yet.' : 'You are losing. They will ask for a lot.'}</p>
          <div className="picks">
            {DEALS.filter((d) => d.kind !== 'port' || (n < 3 && game.world.port !== 0)).map((d) => (
              <button
                key={d.kind}
                onClick={() => {
                  const r = askPeace(useGame.getState().game, n, d.kind)
                  act(() => r.game)
                  setSaid(r.yes ? { text: 'Fine. Let it end here.', mood: 'calm' } : { text: d.need > 60 ? 'All my land? You are not even close to my capital.' : 'No. You have not earned that.', mood: 'angry' })
                }}
              >
                <strong>
                  {d.name}
                  {d.kind === 'money' && <span className="price"><Coin /> {amount(worth(game, WAR.pay[n - 1]))}</span>}
                </strong>
                <span>{d.about}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h3>Say something</h3>
          <div className="picks">
            {topics.map((k) => {
              const why = whyNotTalk(game, n, k)
              return (
                <button
                  key={k}
                  disabled={!!why}
                  onClick={() => {
                    const r = talk(useGame.getState().game, n, k)
                    if (!r) return
                    act(() => r.game)
                    setSaid({ text: r.text, mood: r.good ? 'happy' : 'angry' })
                  }}
                >
                  <strong>{k === 'sanction' && o.sanction === 'us' ? 'I open the border again' : ASK[k]}</strong>
                  <span>{why || about(k)}</span>
                </button>
              )
            })}
          </div>
          <h3>Visit {COUNTRIES[n].name}</h3>
          <p>A visit takes {WORLD.visit.days} days. It builds more trust than a call, and you see how strong they really are.</p>
          <button disabled={!!game.world.trip || game.money < worth(game, WORLD.visit.cost)} onClick={() => act((g) => visit(g, n))}>
            <span className="price">{game.world.trip ? 'You are travelling already' : <>Go there for <Coin /> {amount(worth(game, WORLD.visit.cost))}</>}</span>
          </button>
        </>
      )}
      <h3>What you know</h3>
      <ul className="lines">
        <li>
          <span>Soldiers {o.visited === null || game.day - o.visited > 720 ? '(your spies guess)' : '(you saw them)'}</span>
          <b>{amount(knownArmy(game, n))}</b>
        </li>
        <li>
          <span>Your soldiers</span>
          <b>{amount(game.gov.soldiers)}</b>
        </li>
        <li>
          <span>Health of the country</span>
          <b>{Math.ceil(o.hp)} of 100</b>
        </li>
      </ul>
      {o.memory.length > 0 && (
        <>
          <h3>What {leaderOf(n)} remembers</h3>
          <ol className="history">
            {[...o.memory].reverse().map((m, k) => (
              <li key={k} className={m.good ? 'good' : 'bad'}>
                <small>{dateText(m.day)}</small>
                <span>{m.text}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  )
}

/** Land that the player took. */
function Land({ n }: { n: number }) {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const o = nation(game, n)
  return (
    <>
      <p>
        {people(peopleOf(n))} people live in {COUNTRIES[n].name}. They pay you {perDay(landTax(game, n))} a day. {o.free ? 'They have their own small government.' : ''}
      </p>
      <Meter name="People are" value={o.calm} text={o.calm > 60 ? 'quiet' : o.calm > 30 ? 'unhappy' : 'close to an uprising'} />
      <p className="hint">If you treat them badly, they rise and throw your soldiers out.</p>
      <div className="picks">
        <button disabled={game.money < worth(game, WAR.land.help.cost)} onClick={() => act((g) => careFor(g, n, 'help'))}>
          <strong>
            Food, doctors and schools
            <span className="price">
              <Coin /> {amount(worth(game, WAR.land.help.cost))}
            </span>
          </strong>
          <span>People calm down.</span>
        </button>
        <button disabled={o.free} onClick={() => act((g) => careFor(g, n, 'free'))}>
          <strong>Their own small government</strong>
          <span>{o.free ? 'They have it already.' : 'Quiet for a long time, but half of the tax.'}</span>
        </button>
      </div>
    </>
  )
}

/** Both sides of a war, and the armies. */
export function WarRoom() {
  const game = useGame((s) => s.game)
  const { act, openRoom, tapArmy } = useGame.getState()
  const own = game.world.armies.filter((a) => a.owner === 0)
  const why = whyNoArmy(game)
  return (
    <>
      <h3>War</h3>
      <div className="two">
        <Meter name={countryName(game, 0)} value={game.world.hp} text={`${Math.ceil(game.world.hp)} of 100`} />
        {[1, 2, 3, 4].filter((n) => nation(game, n).war !== null).map((n) => (
          <Meter key={n} name={COUNTRIES[n].name} value={nation(game, n).hp} text={`${Math.ceil(nation(game, n).hp)} of 100`} />
        ))}
      </div>
      <ul className="lines">
        {own.map((a, k) => (
          <li key={a.id}>
            <span>
              Army {k + 1}, {a.busy ? 'fighting' : a.target ? 'on the way' : 'waiting for you'}
            </span>
            <button
              className="link"
              onClick={() => {
                openRoom(null)
                mapControls.show(a.x, a.z)
                tapArmy(a.id)
              }}
            >
              {amount(a.men)} soldiers
            </button>
          </li>
        ))}
        <li>
          <span>At home, guarding your cities</span>
          <b>{amount(reserves(game))}</b>
        </li>
      </ul>
      <button disabled={!!why} onClick={() => act(raiseArmy)}>
        New army
      </button>
      <p className="hint">{why || 'On the map: tap your army, then tap a target. They fight by themselves.'}</p>
    </>
  )
}

function Council() {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const [motion, setMotion] = useState<Motion>(atWar(game) ? 'peace' : 'port')
  const list = free(game).filter((n) => motion !== 'peace' || nation(game, n).war !== null)
  const [who, setWho] = useState(1)
  const [result, setResult] = useState<CouncilVote | null>(null)
  const n = list.includes(who) ? who : (list[0] ?? 1)
  if (result) {
    return (
      <>
        <h3>{MOTIONS[motion].name}{motion === 'port' ? '' : `: ${COUNTRIES[n].name}`}</h3>
        <ul className="council">
          {result.votes.map((v) => (
            <li key={v.name} className={v.yes ? 'yes' : 'no'}>
              <span>{v.name}</span>
              <b>{v.yes ? 'Yes' : 'No'}</b>
            </li>
          ))}
        </ul>
        <p className={`verdict ${result.passed ? 'plus' : 'minus'}`}>
          {result.yes} of {result.votes.length} said yes. {result.passed ? 'It passes.' : 'It fails.'}
        </p>
      </>
    )
  }
  const why = whyNoVote(game, motion, n)
  return (
    <>
      <p>Countries that respect you vote with you. You can ask for a vote every {WORLD.council.every} days.</p>
      <div className="picks">
        {(Object.keys(MOTIONS) as Motion[]).map((m) => (
          <button key={m} aria-pressed={m === motion} onClick={() => setMotion(m)}>
            <strong>{MOTIONS[m].name}</strong>
            <span>{MOTIONS[m].about}</span>
          </button>
        ))}
      </div>
      {motion !== 'port' && list.length > 0 && (
        <label>
          Which country
          <select value={n} onChange={(e) => setWho(Number(e.target.value))}>
            {list.map((k) => (
              <option key={k} value={k}>
                {COUNTRIES[k].name}
              </option>
            ))}
          </select>
        </label>
      )}
      {why && <p className="problem todo">{why}</p>}
      <button
        className="main"
        disabled={!!why}
        onClick={() => {
          const r = councilVote(useGame.getState().game, motion, n)
          if (!r) return
          act(() => r.game)
          setResult(r)
        }}
      >
        Ask for a vote
      </button>
    </>
  )
}

/** News from outside, or a war, above the map. */
export function WorldNote() {
  const game = useGame((s) => s.game)
  const room = useGame((s) => s.room)
  const { openRoom } = useGame.getState()
  const first = game.world.news[0]
  const enemy = [1, 2, 3, 4].find((n) => nation(game, n).war !== null)
  if (room || (!first && !enemy)) return null
  return (
    <div className={`letter${first ? ' urgent' : ''}`} role="status">
      {first ? (
        <p>
          <b>{tell(game, first).title}.</b>
          {game.world.news.length > 1 && ` ${game.world.news.length - 1} more.`}
        </p>
      ) : (
        <p>
          <b>War with {COUNTRIES[enemy!].name}.</b> You {Math.ceil(game.world.hp)}, they {Math.ceil(nation(game, enemy!).hp)} of 100.
        </p>
      )}
      <button onClick={() => openRoom('world')}>{first ? 'Decide' : 'Open'}</button>
    </div>
  )
}
