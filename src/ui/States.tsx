import { useState } from 'react'
import { statesOf } from '../game/gov'
import { backing, dismiss, giveGrant, grantCost, heldBack, peopleIn, promiseTo, says, seatsFrom, stanceOf, STANCES, whyNoDismiss, whyNoGrant, whyNoPromise, type Minister } from '../game/ministers'
import { promiseFor } from '../game/politics'
import { MINISTERS } from '../game/balance'
import { people } from '../map/draw'
import { amount, Close, Coin, intoFocus } from './bits'
import { MinisterFace } from './faces'
import type { Mood } from './leaders'
import { useGame } from './store'
import { Meter } from './World'

const moodOf = (m: Minister): Mood => ({ friend: 'happy' as const, waits: 'calm' as const, enemy: 'angry' as const })[stanceOf(m)]
const TONE = { friend: 'plus', waits: '', enemy: 'minus' }

/** All states with their chief ministers, or one of them on the phone. */
export function States() {
  const game = useGame((s) => s.game)
  const { openRoom } = useGame.getState()
  const [open, setOpen] = useState<number | null>(null)
  const { gov } = game
  const states = statesOf(gov)
  const title = open === null ? 'States' : gov.ministers[open].name
  const votes = seatsFrom(gov)
  const all = backing(gov)
  return (
    <div className="rooms" onClick={(e) => e.target === e.currentTarget && openRoom(null)}>
      <section className="card room" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={intoFocus}>
        <Close onClick={() => openRoom(null)} />
        <h2>{title}</h2>
        <div className="inner" key={open}>
          {open === null ? (
            <>
              <p>
                {all > 0.3 ? 'Most chief ministers support you.' : all < -0.3 ? 'Most chief ministers are against you.' : 'The chief ministers do not agree about you.'}
                {gov.rule !== 'dictator' && votes !== 0 && ` In parliament this ${votes > 0 ? 'brings' : 'costs'} you about ${Math.abs(votes)} ${Math.abs(votes) === 1 ? 'vote' : 'votes'}.`}
              </p>
              <ul className="nations">
                {states.map((s, n) => {
                  const m = gov.ministers[n]
                  return (
                    <li key={s.name}>
                      <MinisterFace face={m.face} name={m.name} mood={moodOf(m)} />
                      <div>
                        <strong>{s.name}</strong>
                        <small>
                          {m.name} <span className={TONE[stanceOf(m)]}>{STANCES[stanceOf(m)]}</span>
                        </small>
                        <Meter name="Happiness" value={gov.moods[n] ?? 50} />
                      </div>
                      <button onClick={() => setOpen(n)}>Talk</button>
                    </li>
                  )
                })}
              </ul>
              <p className="hint">A chief minister who supports you brings votes and {Math.round(MINISTERS.gives * 100)}% more money from the state. One who is against you holds back {Math.round(MINISTERS.holds * 100)}%.</p>
              <button onClick={() => openRoom('all')}>All of the government</button>
            </>
          ) : (
            <>
              <OneState n={open} />
              <button onClick={() => setOpen(null)}>Back to the states</button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

function OneState({ n }: { n: number }) {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const [answer, setAnswer] = useState('')
  const [sure, setSure] = useState(false)
  const m = game.gov.ministers[n]
  const state = statesOf(game.gov)[n]
  const promise = promiseFor(game, n)
  const [noMoney, noPromise, noDismiss] = [whyNoGrant(game, n), whyNoPromise(game, n), whyNoDismiss(game, n)]
  const held = heldBack(m)
  return (
    <>
      <div className="call">
        <MinisterFace face={m.face} name={m.name} mood={answer ? 'happy' : moodOf(m)} />
        <blockquote role="status">
          <p>{answer || says(game, n)}</p>
          <footer>
            Chief minister of {state.name}, {m.own ? 'from your party' : 'from the opposition'}
          </footer>
        </blockquote>
      </div>
      <div className="two">
        <Meter name="Supports you" value={m.support} text={`${Math.round(m.support)}, ${STANCES[stanceOf(m)]}`} />
        <Meter name={`Happiness in ${state.name}`} value={game.gov.moods[n] ?? 50} />
      </div>
      <p>
        {people(peopleIn(game, n))} people live in {state.name}. {held > 0 ? `${Math.round(held * 100)}% of the money from here does not reach you.` : held < 0 ? `The state gives you ${Math.round(-held * 100)}% more money than it must.` : 'The state gives you what it must.'}
      </p>
      <h3>What you can do</h3>
      <div className="picks">
        <button disabled={!!noMoney} onClick={() => act((g) => giveGrant(g, n)) && setAnswer('This helps us a lot. I will tell people who sent it.')}>
          <strong>
            Give money to the state
            <span className="price">
              <Coin /> {amount(grantCost(game, n))}
            </span>
          </strong>
          <span>{noMoney || 'Support and happiness go up.'}</span>
        </button>
        <button disabled={!!noPromise} onClick={() => act((g) => promiseTo(g, n)) && setAnswer('Good. I write it down. Do not make me wait.')}>
          <strong>Make a promise</strong>
          <span>{promise ? `${promise.text}. Support goes up now, and more when you keep it.` : noPromise}</span>
        </button>
        <button disabled={!!noDismiss || sure} onClick={() => setSure(true)}>
          <strong>Send {m.name.split(' ')[0]} home</strong>
          <span>{noDismiss || (game.gov.rule === 'dictator' ? 'You choose somebody else.' : 'Somebody from your party takes over. Many people will be angry.')}</span>
        </button>
      </div>
      {sure && (
        <div className="sure">
          <p>
            Send {m.name} home? {game.gov.rule === 'dictator' ? '' : `People in ${state.name} did not vote for this. Their happiness falls for half a year, and other states trust you less.`}
          </p>
          <div className="buttons">
            <button onClick={() => setSure(false)}>No</button>
            <button
              className="main"
              onClick={() => {
                act((g) => dismiss(g, n))
                setSure(false)
                setAnswer('Thank you for your trust. I am on your side.')
              }}
            >
              Yes, send them home
            </button>
          </div>
        </div>
      )}
    </>
  )
}
