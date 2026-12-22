import { useState } from 'react'
import { GOV, POLITICS } from '../game/balance'
import { statesOf, withGov, type Style } from '../game/gov'
import { cleanName } from '../game/game'
import type { Rule } from '../game/nations'
import { changeRule, coalition, daysToVote, forecast, promiseFor, RULE_TEXT, speak } from '../game/politics'
import { Close, intoFocus } from './bits'
import { useGame } from './store'

const RULES = Object.keys(RULE_TEXT) as Rule[]

/** Elections: speeches before the vote, and the result after it. */
export function Vote() {
  const game = useGame((s) => s.game)
  const { openRoom, act } = useGame.getState()
  const { gov } = game
  const o = gov.outcome
  const title = gov.revolt !== null ? 'The people rose against you' : o ? 'The votes are counted' : 'Election'
  return (
    <div className="rooms" onClick={(e) => e.target === e.currentTarget && openRoom(null)}>
      <section className="card room" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={intoFocus}>
        <Close onClick={() => openRoom(null)} />
        <h2>{title}</h2>
        <div className="inner">
          {gov.revolt !== null ? (
            <>
              <p>People were angry for too long. They took the parliament without a fight, because your own soldiers opened the door.</p>
              <p>The country is a democracy again. A part of the money is gone, and your party has only {gov.seats} seats. People vote again in {Math.max(1, Math.ceil(gov.nextElection - game.day))} days.</p>
              <button
                className="main"
                onClick={() => {
                  act((g) => withGov(g, { revolt: null }))
                  openRoom(null)
                }}
              >
                Start again
              </button>
            </>
          ) : o ? (
            <Result />
          ) : (
            <Campaign />
          )}
        </div>
      </section>
    </div>
  )
}

const Seats = ({ list }: { list: { name: string; won: number; all: number }[] }) => (
  <ul className="bars">
    {list.map((s) => (
      <li key={s.name}>
        <span className="row">
          <span>{s.name}</span>
          <b>
            {s.won} of {s.all} seats
          </b>
        </span>
        <span className={`track ${s.won > s.all * 0.52 ? 'good' : s.won > s.all * 0.44 ? 'middle' : 'low'}`}>
          <i style={{ transform: `scaleX(${s.all ? s.won / s.all : 0})` }} />
        </span>
      </li>
    ))}
  </ul>
)

function Campaign() {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const { gov } = game
  const list = forecast(game)
  const seats = list.reduce((sum, s) => sum + s.won, 0)
  const e = gov.election
  if (!e) return <p>{gov.rule === 'dictator' ? 'There are no elections while you hold all the power.' : `The next election is in ${Math.max(1, Math.ceil(gov.nextElection - game.day))} days.`}</p>
  const left = POLITICS.speeches - e.speeches.length
  return (
    <>
      <p>
        People vote in {daysToVote(game)} days. You can give {left} more {left === 1 ? 'speech' : 'speeches'}. Every promise is written down, and a broken one costs you votes next time.
        {gov.broken > 0 && ` People remember ${gov.broken} broken ${gov.broken === 1 ? 'promise' : 'promises'}.`}
      </p>
      <div className="expect">
        <span className="row">
          <span>{seats >= POLITICS.win ? 'The papers think you will win' : seats >= POLITICS.coalition ? 'The papers think it will be very close' : 'The papers think you will lose'}</span>
          <b>about {seats} seats</b>
        </span>
        <span className={`track ${seats >= 55 ? 'good' : seats >= 45 ? 'middle' : 'low'}`}>
          <i style={{ transform: `scaleX(${seats / GOV.seats})` }} />
          <s />
        </span>
      </div>
      <ul className="speeches">
        {statesOf(gov).map((s, n) => {
          const promise = promiseFor(game, n)
          const done = e.speeches.filter((x) => x.state === n)
          return (
            <li key={s.name}>
              <Seats list={[list[n]]} />
              {done.map((d, k) => (
                <p key={k} className="fine">
                  {d.about === 'promise' ? `You promised: ${d.text}.` : 'You spoke about what you have done.'}
                </p>
              ))}
              <div className="picks">
                {!done.some((d) => d.about === 'promise') && (
                  <button disabled={!left || !promise} onClick={() => act((g) => speak(g, n, 'promise'))}>
                    <strong>Make a promise</strong>
                    <span>{promise ? `${promise.text} within ${GOV.promiseDays * 2} days.` : 'These people need nothing right now.'}</span>
                  </button>
                )}
                {!done.some((d) => d.about === 'record') && (
                  <button disabled={!left} onClick={() => act((g) => speak(g, n, 'record'))}>
                    <strong>Say what you have done</strong>
                    <span>{(gov.moods[n] ?? 50) >= 48 ? 'People are happy here. They will clap.' : 'People are unhappy here. They may laugh.'}</span>
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Result() {
  const game = useGame((s) => s.game)
  const { act, openRoom } = useGame.getState()
  const o = game.gov.outcome!
  const done = () => {
    act((g) => withGov(g, { outcome: null }))
    openRoom(null)
  }
  return (
    <>
      <div className="figure">
        <b className={o.end === 'won' ? 'plus' : 'minus'}>{o.seats}</b>
        <span>
          of {GOV.seats} seats for your party. You need {POLITICS.win}.
        </span>
      </div>
      <Seats list={o.states} />
      {o.end === 'won' && (
        <>
          <p className="verdict plus">You won. You govern for four more years.</p>
          <button className="main" onClick={done}>
            Back to work
          </button>
        </>
      )}
      {o.end === 'coalition' && (
        <>
          <p>Nobody won. A small party offers its {POLITICS.helpers} seats.{o.asks ? ` It wants one thing: ${o.asks.text.toLowerCase()} within ${GOV.promiseDays} days.` : ' It asks for nothing.'}</p>
          <div className="buttons">
            <button onClick={() => act((g) => coalition(g, false))}>Let people vote again</button>
            <button
              className="main"
              onClick={() => {
                act((g) => coalition(g, true))
                openRoom(null)
              }}
            >
              Govern together
            </button>
          </div>
        </>
      )}
      {o.end === 'lost' && (
        <>
          <p>You lost. Until people vote again in {Math.max(1, Math.ceil(game.gov.nextElection - game.day))} days, no bill of yours can pass. Make them happier until then.</p>
          <div className="buttons">
            <Seize />
            <button className="main" onClick={done}>
              Accept it
            </button>
          </div>
        </>
      )}
    </>
  )
}

/** Take the power without a vote. Asks twice. */
export function Seize({ text = 'Take the power anyway' }: { text?: string }) {
  const [asking, setAsking] = useState(false)
  const { act } = useGame.getState()
  if (!asking) return <button onClick={() => setAsking(true)}>{text}</button>
  return (
    <div className="sure">
      <p>No more elections and no more debates. People will be unhappy for a year, three neighbours will trust you less, and an angry country can throw you out.</p>
      <div className="buttons">
        <button onClick={() => setAsking(false)}>No</button>
        <button className="danger" onClick={() => act((g) => changeRule(g, 'dictator'))}>
          Take all the power
        </button>
      </div>
    </div>
  )
}

export function CountryName() {
  const name = useGame((s) => s.game.gov.name)
  const { act } = useGame.getState()
  const [text, setText] = useState(name)
  return (
    <form
      className="named"
      onSubmit={(e) => {
        e.preventDefault()
        act((g) => withGov(g, { name: cleanName(text) }))
      }}
    >
      <label>
        Name of the country
        <input value={text} maxLength={16} autoComplete="off" onChange={(e) => setText(e.target.value)} />
      </label>
      <button disabled={!cleanName(text) || cleanName(text) === name}>Use it</button>
    </form>
  )
}

/** Name of the country and the way it is ruled, for the office of the leader. */
export function HowYouRule({ onBill }: { onBill: () => void }) {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const { gov } = game
  const [asking, setAsking] = useState(false)
  return (
    <>
      <h3>Your country</h3>
      <CountryName />
      <h3>How you govern: {RULE_TEXT[gov.rule].name}</h3>
      <p>
        {RULE_TEXT[gov.rule].good} {RULE_TEXT[gov.rule].bad}
      </p>
      {gov.rule === 'dictator' ? (
        asking ? (
          <div className="sure">
            <p>People vote in {POLITICS.campaign} days. They will be very happy about it.</p>
            <div className="buttons">
              <button onClick={() => setAsking(false)}>Not now</button>
              <button className="main" onClick={() => act((g) => changeRule(g, 'democracy'))}>
                Give the power back
              </button>
            </div>
          </div>
        ) : (
          <>
            {gov.anger > 5 && <p className="problem">People are angry. After {POLITICS.revolt.days - gov.anger} more days like this they will rise.</p>}
            <button onClick={() => setAsking(true)}>Give the power back to the people</button>
          </>
        )
      ) : (
        <div className="picks">
          <button onClick={onBill}>
            <strong>{gov.rule === 'socialist' ? 'Back to the free market' : 'A socialist country'}</strong>
            <span>{gov.rule === 'socialist' ? `${RULE_TEXT.democracy.good}` : `${RULE_TEXT.socialist.good} ${RULE_TEXT.socialist.bad}`} The parliament votes about it.</span>
          </button>
          <Seize text="Rule without the parliament" />
        </div>
      )}
      {gov.rule !== 'dictator' && <p className="hint">{gov.election ? `Election in ${daysToVote(game)} days.` : `Next election in ${Math.max(1, Math.ceil(gov.nextElection - game.day))} days.`}</p>}
    </>
  )
}

const LOOKS: { id: Style; name: string }[] = [
  { id: 'indian', name: 'Indian' },
  { id: 'american', name: 'American' },
  { id: 'british', name: 'British' },
]

/** The first screen of a new country. */
export function NewCountry() {
  const [name, setName] = useState('')
  const [rule, setRule] = useState<Rule>('democracy')
  const [style, setStyle] = useState<Style>('indian')
  const { act } = useGame.getState()
  const clean = cleanName(name)
  return (
    <div className="shade">
      <form
        className="card start"
        role="dialog"
        aria-modal="true"
        aria-label="Your new country"
        onSubmit={(e) => {
          e.preventDefault()
          if (clean) act((g) => withGov(g, { name: clean, rule, style }))
        }}
      >
        <h2>The empire is gone. Build your country.</h2>
        <label>
          Name of your country
          <input value={name} maxLength={16} autoComplete="off" enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
        </label>
        <div>
          <h3>How do you want to govern?</h3>
          <div className="picks">
            {RULES.map((r) => (
              <button type="button" key={r} aria-pressed={r === rule} onClick={() => setRule(r)}>
                <strong>{RULE_TEXT[r].name}</strong>
                <span>
                  {RULE_TEXT[r].good} {RULE_TEXT[r].bad}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <h3>Your parliament</h3>
          <div className="groups" role="group" aria-label="Design of the parliament">
            {LOOKS.map((l) => (
              <button type="button" key={l.id} aria-pressed={l.id === style} onClick={() => setStyle(l.id)}>
                {l.name}
              </button>
            ))}
          </div>
        </div>
        <button className="main" disabled={!clean}>
          {clean ? `Start ${clean}` : 'Give it a name first'}
        </button>
      </form>
    </div>
  )
}

export function VoteNote() {
  const game = useGame((s) => s.game)
  const room = useGame((s) => s.room)
  const { gov } = game
  if (room || (!gov.election && !gov.outcome && gov.revolt === null)) return null
  const left = gov.election ? POLITICS.speeches - gov.election.speeches.length : 0
  return (
    <div className={`letter${gov.election ? '' : ' urgent'}`} role="status">
      <p>
        {gov.revolt !== null ? (
          <b>The people took the parliament.</b>
        ) : gov.outcome ? (
          <b>The votes are counted.</b>
        ) : (
          <>
            <b>Election in {daysToVote(game)} days.</b> {left ? `${left} ${left === 1 ? 'speech' : 'speeches'} left.` : ''}
          </>
        )}
      </p>
      <button onClick={() => useGame.getState().openRoom('vote')}>{gov.election ? 'Give speeches' : 'Open'}</button>
    </div>
  )
}
