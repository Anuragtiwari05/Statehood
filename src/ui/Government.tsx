import { useEffect, useRef, useState } from 'react'
import { GOV, LAWS } from '../game/balance'
import { BUILDS } from '../game/builds'
import { COUNTRIES } from '../game/countries'
import { answer, letterOf } from '../game/demands'
import { budgetLines, dateText, totalIncome, type Game } from '../game/game'
import {
  allRepairs, borrow, budgetDue, capitalOf, happiness, hasOffice, loanLimit, payBack, printAmount, printMoney, protesting, repairAll, setBudget, setGuard, setInterest, setStyle, setTax, withGov,
  type Budget, type LawId, type Style,
} from '../game/gov'
import { billName, billProblem, LAW_TEXT, objection, OPPOSITION, softTax, stateCities, support, unfair, vote, wanted, type Bill, type Result } from '../game/parliament'
import { amount, Close, Coin, perDay } from './bits'
import { Hall } from './Hall'
import { useGame, type Room } from './store'

type Office = Exclude<Room, 'all'>
const OFFICES: Office[] = ['parliament', 'office', 'bank', 'finance', 'revenue', 'court', 'defence']
const percent = (n: number) => `${(Math.round(n * 10) / 10).toFixed(n % 1 ? 1 : 0)}%`
/** A bill that another room wants to bring. */
let ready: Bill | null = null
const newBill = (more: Partial<Bill> & Pick<Bill, 'kind'>): Bill => ({ soft: false, promise: false, ...more })

const picture = (id: Office, style: Style) => `${import.meta.env.BASE_URL}thumbs/${id}${id === 'parliament' && style === 'british' ? '-british' : ''}.webp`

/** One line about each office, for the list. */
function status(game: Game, id: Office) {
  const { gov } = game
  switch (id) {
    case 'parliament':
      return `Your party has ${gov.seats} of ${GOV.seats} seats. ${gov.laws.length ? `${gov.laws.length} ${gov.laws.length === 1 ? 'law' : 'laws'} from you.` : 'No laws from you yet.'}`
    case 'office':
      return `${gov.promises.length} open ${gov.promises.length === 1 ? 'promise' : 'promises'}, and the history book.`
    case 'bank':
      return `Interest ${percent(gov.interest)}. Prices rise ${percent(gov.inflation)} a year.`
    case 'finance':
      return budgetDue(game) ? 'It is budget day.' : 'The budget of this year is done.'
    case 'revenue':
      return `Tax ${gov.tax}%. ${perDay(totalIncome(game))} a day in all.`
    case 'court':
      return gov.blocked.length ? `Stopped ${gov.blocked.length} unfair ${gov.blocked.length === 1 ? 'bill' : 'bills'}.` : 'No bill was stopped.'
    case 'defence':
      return `${amount(gov.soldiers)} soldiers${gov.guard ? ', some at the border' : ''}.`
  }
}

export function Government() {
  const room = useGame((s) => s.room)
  const style = useGame((s) => s.game.gov.style)
  const box = useRef<HTMLElement>(null)
  useEffect(() => box.current?.focus({ preventScroll: true }), [room])
  if (!room) return null
  const { openRoom } = useGame.getState()
  return (
    <div className="rooms" onClick={(e) => e.target === e.currentTarget && openRoom(null)}>
      <section ref={box} className="card room" role="dialog" aria-modal="true" aria-label={room === 'all' ? 'Government' : BUILDS[room].name} tabIndex={-1}>
        <Close onClick={() => openRoom(null)} />
        {room === 'all' ? (
          <h2>Government</h2>
        ) : (
          <header>
            <img src={picture(room, style)} alt="" width="96" height="64" />
            <h2>{BUILDS[room].name}</h2>
          </header>
        )}
        <div className="inner" key={room}>
          {room === 'all' ? <Offices /> : <Inside room={room} />}
        </div>
        {room !== 'all' && <button onClick={() => openRoom('all')}>All of the government</button>}
      </section>
    </div>
  )
}

function Inside({ room }: { room: Office }) {
  switch (room) {
    case 'parliament':
      return <Parliament />
    case 'office':
      return <PMOffice />
    case 'bank':
      return <Bank />
    case 'finance':
      return <Finance />
    case 'revenue':
      return <Revenue />
    case 'court':
      return <Court />
    case 'defence':
      return <Defence />
  }
}

function Offices() {
  const game = useGame((s) => s.game)
  const inside = useGame((s) => s.inside)
  const { openRoom, enter } = useGame.getState()
  const capital = capitalOf(game)
  const missing = OFFICES.some((id) => !hasOffice(game, id))
  const happy = Math.round(happiness(game))
  return (
    <>
      <p className={protesting(game) ? 'problem' : ''}>
        {protesting(game) ? `People protest in the streets. ${game.gov.inflation > GOV.inflation.limit ? 'Prices rise too fast.' : 'They are too unhappy.'}` : `Happiness of the country: ${happy} of 100.`}
      </p>
      {game.gov.demands.length > 0 && (
        <>
          <h3>Letters</h3>
          <Letters />
        </>
      )}
      <h3>Buildings</h3>
      <ul className="offices">
        {OFFICES.map((id) => {
          const built = hasOffice(game, id)
          return (
            <li key={id} className={built ? '' : 'missing'}>
              <img src={picture(id, game.gov.style)} alt="" width="72" height="48" loading="lazy" />
              <span>
                <strong>{BUILDS[id].name}</strong>
                <span>{built ? status(game, id) : 'Not built yet.'}</span>
              </span>
              {built && <button onClick={() => openRoom(id)}>Go inside</button>}
            </li>
          )
        })}
      </ul>
      {missing && capital && (
        <p className="hint">
          You build these inside your capital, {capital.name}.{' '}
          {inside === null && (
            <button
              className="link"
              onClick={() => {
                openRoom(null)
                enter(capital.id)
              }}
            >
              Go there
            </button>
          )}
        </p>
      )}
    </>
  )
}

/** What people ask for right now. */
function Letters() {
  const game = useGame((s) => s.game)
  const { act, openRoom } = useGame.getState()
  if (!game.gov.demands.length) return <p className="hint">No open letters. People write when something is really wrong.</p>
  return (
    <ul className="letters">
      {game.gov.demands.map((d) => {
        const l = letterOf(game, d)
        const poor = l.cost > game.money ? `You need ${amount(l.cost - game.money)} more money.` : ''
        const why = l.why || poor
        return (
          <li key={d.id}>
            <small>{l.who}</small>
            <h4>{l.title}</h4>
            <p>{l.text}</p>
            <dl>
              <div>
                <dt>Yes</dt>
                <dd>{l.yes}</dd>
              </div>
              <div>
                <dt>No</dt>
                <dd>{l.no}</dd>
              </div>
            </dl>
            {why && <p className="problem">{why}</p>}
            <div className="buttons">
              <button onClick={() => act((g) => answer(g, d.id, false))}>Say no</button>
              <button
                className="main"
                disabled={!!why}
                onClick={() => {
                  if (!act((g) => answer(g, d.id, true)) || d.kind !== 'state') return
                  ready = newBill({ kind: 'state', city: d.city, name: '' })
                  openRoom('parliament')
                }}
              >
                Say yes
                {l.cost > 0 && (
                  <>
                    {' '}
                    for <Coin /> {amount(l.cost)}
                  </>
                )}
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function PMOffice() {
  const game = useGame((s) => s.game)
  const { promises, history } = game.gov
  return (
    <>
      <h3>Letters</h3>
      <Letters />
      <h3>Your promises</h3>
      {promises.length ? (
        <ul className="lines">
          {promises.map((p) => {
            const left = Math.max(0, Math.ceil(p.by - game.day))
            return (
              <li key={p.text}>
                <span>{p.text}</span>
                <b className={left < 40 ? 'minus' : ''}>{left} days left</b>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="hint">You have promised nothing.</p>
      )}
      <h3>History book</h3>
      <ol className="history">
        {[...history].reverse().map((h, n) => (
          <li key={history.length - n} className={h.good === undefined ? '' : h.good ? 'good' : 'bad'}>
            <small>{dateText(h.day)}</small>
            <span>{h.text}</span>
          </li>
        ))}
      </ol>
    </>
  )
}

// Parliament

const STYLES: { id: Style; name: string; about: string }[] = [
  { id: 'indian', name: 'Indian', about: 'A round hall with rows of sandstone pillars. Outside, the building keeps its dome for now.' },
  { id: 'american', name: 'American', about: 'White stone, a dome and wide steps. Curved rows inside.' },
  { id: 'british', name: 'British', about: 'Gothic stone and a tall clock tower. Two sides face each other inside.' },
]

function Parliament() {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const [bill, setBill] = useState<Bill | null>(() => {
    const b = ready
    ready = null
    return b
  })
  const [result, setResult] = useState<Result | null>(null)
  const { gov } = game
  if (result && bill) return <Count result={result} name={billName(game, bill)} onDone={() => (setResult(null), setBill(null))} />
  if (bill) {
    return (
      <Debate
        bill={bill}
        onChange={setBill}
        onBack={() => setBill(null)}
        onVote={() => {
          const r = vote(useGame.getState().game, bill)
          if (!r) return
          act(() => r.game)
          setResult(r)
        }}
      />
    )
  }
  const style = STYLES.find((s) => s.id === gov.style)!
  const free = stateCities(game)
  const wish = free.find((c) => c.id === gov.wish)
  return (
    <>
      <Hall style={gov.style} own={gov.seats} />
      <Seats own={gov.seats} />
      <h3>Bring a bill</h3>
      <ul className="bills">
        {wish && (
          <li className="now">
            <span>
              <strong>A state of its own for {wish.name}</strong>
              <span>You promised a vote about this.</span>
            </span>
            <button className="main" onClick={() => setBill(newBill({ kind: 'state', city: wish.id, name: '' }))}>
              Debate
            </button>
          </li>
        )}
        <li>
          <span>
            <strong>Change the tax</strong>
            <span>People pay {gov.tax}% now.</span>
          </span>
          <button onClick={() => setBill(newBill({ kind: 'tax', tax: Math.min(GOV.tax.most, gov.tax + 2) }))}>Debate</button>
        </li>
        {(Object.keys(LAWS) as LawId[]).map((id) => {
          const law = gov.laws.find((l) => l.id === id)
          return (
            <li key={id}>
              <span>
                <strong>
                  {LAW_TEXT[id].name}
                  {law && <em>{law.soft ? 'In force, softer' : 'In force'}</em>}
                </strong>
                <span>{LAW_TEXT[id].about}</span>
              </span>
              <button onClick={() => setBill(newBill({ kind: law ? 'end' : 'law', law: id }))}>{law ? 'End it' : 'Debate'}</button>
            </li>
          )
        })}
        {!wish && free.length > 0 && (
          <li>
            <span>
              <strong>A new state</strong>
              <span>One of your cities becomes the capital of its own state.</span>
            </span>
            <button onClick={() => setBill(newBill({ kind: 'state', city: free[0].id, name: '' }))}>Debate</button>
          </li>
        )}
      </ul>
      <h3>How your parliament looks</h3>
      <div className="groups" role="group" aria-label="Design of the parliament">
        {STYLES.map((s) => (
          <button key={s.id} aria-pressed={s.id === gov.style} onClick={() => act((g) => setStyle(g, s.id))}>
            {s.name}
          </button>
        ))}
      </div>
      <p className="hint">{style.about} It changes only the look.</p>
    </>
  )
}

const Seats = ({ own }: { own: number }) => (
  <p className="seats">
    <span className="own">Your party {own}</span>
    <span className="other">Opposition {GOV.seats - own}</span>
  </p>
)

function Debate({ bill, onChange, onBack, onVote }: { bill: Bill; onChange: (b: Bill) => void; onBack: () => void; onVote: () => void }) {
  const game = useGame((s) => s.game)
  const yes = support(game, bill)
  const problem = billProblem(game, bill)
  const wish = wanted(game)
  const canSoften = bill.kind === 'law' || bill.kind === 'tax'
  const stopped = hasOffice(game, 'court') && unfair(game, bill)
  const change = (more: Partial<Bill>) => onChange({ ...bill, ...more })
  return (
    <>
      <h3>{bill.kind === 'state' ? 'A new state' : billName(game, bill)}</h3>
      {bill.kind === 'law' && <p>{LAW_TEXT[bill.law!].about}</p>}
      {bill.kind === 'tax' && (
        <label>
          <span className="row">
            <span>Tax now {game.gov.tax}%, new tax</span> <b>{softTax(game, bill)}%</b>
          </span>
          <input type="range" min={GOV.tax.least} max={GOV.tax.most} step={1} value={bill.tax} onChange={(e) => change({ tax: Number(e.target.value) })} />
        </label>
      )}
      {bill.kind === 'state' && (
        <>
          <label>
            Capital of the new state
            <select value={bill.city} onChange={(e) => change({ city: Number(e.target.value) })}>
              {stateCities(game).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Name of the state
            <input value={bill.name} maxLength={18} autoComplete="off" onChange={(e) => change({ name: e.target.value })} />
          </label>
        </>
      )}
      <blockquote>
        <p>{objection(game, bill)}</p>
        <footer>{OPPOSITION}, leader of the opposition</footer>
      </blockquote>
      <div className="offers">
        {canSoften && (
          <button aria-pressed={bill.soft} onClick={() => change({ soft: !bill.soft })}>
            <strong>Change the bill</strong>
            <span>{bill.kind === 'tax' ? 'A smaller step, which more members like.' : `Softer: ${Math.round(GOV.soft * 100)}% of its effect, and more members like it.`}</span>
          </button>
        )}
        {wish && (
          <button aria-pressed={bill.promise} onClick={() => change({ promise: !bill.promise })}>
            <strong>Promise something</strong>
            <span>
              {wish.text} within {GOV.promiseDays} days.
            </span>
          </button>
        )}
      </div>
      <div className="expect">
        <span className="row">
          <span>{yes > GOV.seats / 2 ? 'This will probably pass' : 'This will probably fail'}</span>
          <b>about {yes} say yes</b>
        </span>
        <span className={`track ${yes > 55 ? 'good' : yes > 47 ? 'middle' : 'low'}`}>
          <i style={{ transform: `scaleX(${yes / 100})` }} />
          <s />
        </span>
        <small>You need {GOV.seats / 2 + 1} of {GOV.seats} votes. A lost vote makes people doubt you.</small>
      </div>
      {stopped && <p className="problem">The Supreme court will stop this. {stopped}</p>}
      {problem && <p className="problem todo">{problem}</p>}
      <div className="buttons">
        <button onClick={onBack}>Back</button>
        <button className="main" disabled={!!problem} onClick={onVote}>
          Push the vote
        </button>
      </div>
    </>
  )
}

/** The members vote one after the other. */
function Count({ result, name, onDone }: { result: Result; name: string; onDone: () => void }) {
  const style = useGame((s) => s.game.gov.style)
  const [own] = useState(() => useGame.getState().game.gov.seats)
  const [shown, setShown] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? GOV.seats : 0))
  useEffect(() => {
    if (shown >= GOV.seats) return
    const t = setTimeout(() => setShown(shown + 2), 60)
    return () => clearTimeout(t)
  }, [shown])
  const done = shown >= GOV.seats
  const yes = result.votes.slice(0, shown).filter(Boolean).length
  return (
    <>
      <h3>{name}</h3>
      <Hall style={style} own={own} votes={result.votes} shown={shown} />
      <p className="tally" aria-live="off">
        <span>
          Yes <b>{yes}</b>
        </span>
        <span>
          No <b>{shown - yes}</b>
        </span>
      </p>
      <div role="status">
        {done && (
          <p className={result.passed && !result.blocked ? 'verdict plus' : 'verdict minus'}>
            {!result.passed ? 'The bill fails.' : result.blocked ? `The bill passes, but the Supreme court stops it. ${result.blocked}` : 'The bill passes. It is law from today.'}
          </p>
        )}
      </div>
      {done ? (
        <button className="main" onClick={onDone}>
          Back to the hall
        </button>
      ) : (
        <button onClick={() => setShown(GOV.seats)}>Show the result</button>
      )}
    </>
  )
}

// Money

function Bank() {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const { gov, money } = game
  const income = Math.max(0, totalIncome(game))
  const [asking, setAsking] = useState(false)
  const free = Math.max(0, loanLimit(income) - gov.loan)
  const step = Math.max(500, Math.round(loanLimit(income) / 4 / 100) * 100)
  const sum = Math.min(step, free)
  const back = Math.min(step, gov.loan, Math.floor(money))
  return (
    <>
      <div className="figure">
        <b className={gov.inflation > GOV.inflation.limit ? 'minus' : ''}>{percent(gov.inflation)}</b>
        <span>
          Prices rise this much in a year.{' '}
          {gov.inflation > GOV.inflation.limit ? 'People protest because of it.' : `Above ${GOV.inflation.limit}% people start to protest.`}
        </span>
      </div>
      <h3>Interest rate</h3>
      <label>
        <span className="row">
          <span>Banks pay</span> <b>{percent(gov.interest)} a year</b>
        </span>
        <input type="range" min={GOV.interest.least} max={GOV.interest.most} step={0.5} value={gov.interest} onChange={(e) => act((g) => setInterest(g, Number(e.target.value)))} />
        <span className="row hint">
          <span>Faster growth, prices rise</span>
          <span>Steady prices, slower growth</span>
        </span>
      </label>
      <h3>Loan</h3>
      <p>{gov.loan ? `You owe ${amount(gov.loan)}. It costs ${percent(gov.interest + GOV.loan.extra)} a year.` : `You owe nothing. A loan costs ${percent(gov.interest + GOV.loan.extra)} a year.`}</p>
      <div className="buttons">
        <button disabled={sum < 100} onClick={() => act((g) => borrow(g, sum, income))}>
          Borrow {amount(sum)}
        </button>
        <button disabled={back <= 0} onClick={() => act((g) => payBack(g, back))}>
          Pay back {amount(Math.max(0, back))}
        </button>
      </div>
      <h3>Print money</h3>
      <p>
        Brings {amount(printAmount(income))} at once. Then prices rise for months and people are less happy.
        {gov.printed > 1 && ' The last printed money still pushes prices up.'}
      </p>
      {asking ? (
        <div className="buttons">
          <button onClick={() => setAsking(false)}>Do not print</button>
          <button
            className="danger"
            onClick={() => {
              act((g) => printMoney(g, income))
              setAsking(false)
            }}
          >
            Print {amount(printAmount(income))}
          </button>
        </div>
      ) : (
        <button onClick={() => setAsking(true)}>Print money</button>
      )}
    </>
  )
}

function Revenue() {
  const game = useGame((s) => s.game)
  const { act, openRoom } = useGame.getState()
  const { tax } = game.gov
  const lines = budgetLines(game)
  const vote = hasOffice(game, 'parliament')
  const table = (title: string, list: typeof lines) => (
    <>
      <h3>{title}</h3>
      <ul className="lines">
        {list.map((l) => (
          <li key={l.id}>
            <span>{l.name}</span>
            <b className={l.amount < 0 ? 'minus' : 'plus'}>{perDay(l.amount)}</b>
          </li>
        ))}
      </ul>
    </>
  )
  return (
    <>
      <div className="figure">
        <b>{tax}%</b>
        <span>Tax that people pay. Less tax makes them happier. More tax brings money{vote ? ', but Parliament has to vote for it' : ''}.</span>
      </div>
      <div className="buttons">
        <button disabled={tax <= GOV.tax.least} onClick={() => act((g) => setTax(g, tax - 1))}>
          Lower to {tax - 1}%
        </button>
        <button
          disabled={tax >= GOV.tax.most}
          onClick={() => {
            if (!vote) return act((g) => setTax(g, tax + 1))
            ready = newBill({ kind: 'tax', tax: tax + 1 })
            openRoom('parliament')
          }}
        >
          {vote ? 'Ask for more tax' : `Raise to ${tax + 1}%`}
        </button>
      </div>
      {table('Money in, each day', lines.filter((l) => l.amount > 0))}
      {table('Money out, each day', lines.filter((l) => l.amount < 0))}
      <p className="total row">
        <span>Together</span>
        <b>{perDay(totalIncome(game))} a day</b>
      </p>
    </>
  )
}

const SHARES: { id: keyof Budget; name: string; about: string }[] = [
  { id: 'health', name: 'Health', about: 'better living conditions' },
  { id: 'education', name: 'Education', about: 'better workers, more tax' },
  { id: 'railways', name: 'Railways and roads', about: 'better transport' },
  { id: 'army', name: 'Army', about: 'more soldiers' },
]

function Finance() {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const { gov } = game
  const [draft, setDraft] = useState<Budget>(gov.budget ?? { health: 25, education: 25, railways: 25, army: 25 })
  const due = budgetDue(game)
  const left = 100 - SHARES.reduce((s, k) => s + draft[k.id], 0)
  const earned = budgetLines(game).reduce((s, l) => s + Math.max(0, l.amount), 0)
  const cost = allRepairs(game)
  return (
    <>
      <h3>{due ? 'Budget day' : 'The budget of this year'}</h3>
      <p>
        {due
          ? `Share ${Math.round(GOV.budget.share * 100)}% of what the country earns, about ${amount(earned * GOV.budget.share)} a day. A quarter for each is normal.${gov.budget ? '' : ' Without a budget nothing is spent.'}`
          : `Next budget day in ${360 - (Math.floor(game.day) % 360)} days.`}
      </p>
      <ul className="shares">
        {SHARES.map((s) => (
          <li key={s.id}>
            <span>
              <strong>{s.name}</strong>
              <span>{s.about}</span>
            </span>
            {due && (
              <button aria-label={`Less for ${s.name}`} disabled={draft[s.id] <= 0} onClick={() => setDraft({ ...draft, [s.id]: draft[s.id] - 5 })}>
                −
              </button>
            )}
            <b>{draft[s.id]}%</b>
            {due && (
              <button aria-label={`More for ${s.name}`} disabled={left <= 0} onClick={() => setDraft({ ...draft, [s.id]: draft[s.id] + 5 })}>
                +
              </button>
            )}
          </li>
        ))}
      </ul>
      {due && (
        <>
          <p className="hint">{left ? `${left}% left to share.` : 'Everything is shared. Take from one to give to another.'}</p>
          <button className="main" disabled={left !== 0} onClick={() => act((g) => setBudget(g, draft))}>
            Decide this budget
          </button>
        </>
      )}
      <h3>Repairs</h3>
      <p>Buildings wear out in about three years. Worn ones do less work and earn less.</p>
      <div className="buttons">
        <button disabled={!cost || cost > game.money} onClick={() => act(repairAll)}>
          {cost ? (
            <span className="price">
              Repair everything for <Coin /> {amount(cost)}
            </span>
          ) : (
            'Nothing to repair'
          )}
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={gov.repairs} onChange={(e) => act((g) => withGov(g, { repairs: e.target.checked }))} />
        Repair everything each month by itself
      </label>
    </>
  )
}

// Court and army

function Court() {
  const { gov } = useGame((s) => s.game)
  const list = (Object.keys(LAWS) as LawId[]).map((id) => ({ id, bad: 'unfair' in LAWS[id] }))
  return (
    <>
      <p>The judges read every bill that passes. They stop the unfair ones.</p>
      <h3>Unfair</h3>
      <ul className="lines">
        {list.filter((l) => l.bad).map((l) => (
          <li key={l.id}>
            <span>{LAW_TEXT[l.id].name}</span>
          </li>
        ))}
        <li>
          <span>More than {GOV.tax.fair}% tax</span>
        </li>
      </ul>
      <h3>Bills that they stopped</h3>
      {gov.blocked.length ? (
        <ol className="history">
          {[...gov.blocked].reverse().map((b, n) => (
            <li key={n} className="bad">
              <small>{dateText(b.day)}</small>
              <span>{b.text}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="hint">None so far.</p>
      )}
    </>
  )
}

const mood = (t: number) => (t < 25 ? 'calm' : t < 45 ? 'watchful' : t < 65 ? 'angry' : 'close to war')

function Defence() {
  const game = useGame((s) => s.game)
  const { act } = useGame.getState()
  const { gov } = game
  const armies = [gov.soldiers, ...GOV.army.power]
  const most = Math.max(...armies)
  const base = game.cities.some((c) => c.placed.some((p) => p.kind === 'army'))
  return (
    <>
      <h3>Soldiers</h3>
      <ul className="bars">
        {armies.map((n, k) => (
          <li key={k}>
            <span className="row">
              <span>{k ? COUNTRIES[k].name : 'Your army'}</span>
              <b>{amount(n)}</b>
            </span>
            <span className="track">
              <i style={{ transform: `scaleX(${n / most})`, background: k ? '#9a8f7c' : undefined }} />
            </span>
          </li>
        ))}
      </ul>
      <p className="hint">{base ? 'Your army bases train more soldiers, up to their limit.' : 'Build an army base in one of your cities to train more soldiers. It is under Services.'}</p>
      <h3>At the borders</h3>
      <ul className="bars">
        {gov.tension.map((t, k) => (
          <li key={k}>
            <span className="row">
              <span>
                {COUNTRIES[k + 1].name} <small>{COUNTRIES[k + 1].leader}</small>
              </span>
              <b>{mood(t)}</b>
            </span>
            <span className={`track ${t < 25 ? 'good' : t < 45 ? 'middle' : 'low'}`}>
              <i style={{ transform: `scaleX(${t / 100})` }} />
            </span>
          </li>
        ))}
      </ul>
      <label className="check">
        <input type="checkbox" checked={gov.guard} onChange={(e) => act((g) => setGuard(g, e.target.checked))} />
        Send soldiers to the border with {COUNTRIES[1].name}
      </label>
      <p className="hint">Soldiers at the border make {COUNTRIES[1].leader} angrier. Wars and attack plans come later in the game.</p>
    </>
  )
}
