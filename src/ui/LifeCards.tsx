import { SCORE, SERVICE } from '../game/balance'
import { biggerCost, BUILDS, isService, numbers, SERVICES, sizeOf, type Service } from '../game/builds'
import { letterOf } from '../game/demands'
import { gain, type City } from '../game/game'
import { budgetDue, statePart } from '../game/gov'
import { net, PARTS, problems, soonFull, today, type CityState, type Part } from '../game/growth'
import { weatherAt } from '../game/weather'
import { people } from '../map/draw'
import { amount, Coin, perDay } from './bits'
import { useGame } from './store'

const PART_NAMES: Record<Part, string> = {
  jobs: 'Jobs',
  utilities: 'Power and water',
  living: 'Living conditions',
  transport: 'Transport',
  space: 'Free space',
  location: 'Location',
  weather: 'Weather',
}
const tone = (score: number) => (score >= 60 ? 'good' : score >= 40 ? 'middle' : 'low')

export const Bar = ({ score }: { score: number }) => (
  <span className={`track ${tone(score)}`} aria-hidden="true">
    <i style={{ transform: `scaleX(${score / 100})` }} />
  </span>
)

/** Score, growth and what holds the city back. */
export function CityLife({ city, onScore, onServices }: { city: City; onScore?: () => void; onServices?: () => void }) {
  const game = useGame((s) => s.game)
  const { states, changes } = today(game)
  const n = game.cities.indexOf(city)
  const [state, change] = [states[n], changes[n]]
  if (!state) return null
  const rate = ((net(change) * 30) / city.population) * 100
  const way = rate > 0.05 ? 'up' : rate < -0.05 ? 'down' : 'still'
  const worst = problems(city, state).slice(0, 2)
  const score = (
    <>
      <span className="row">
        <span>City score</span>
        <b>{Math.round(state.score)}</b>
      </span>
      <Bar score={state.score} />
    </>
  )
  return (
    <div className="life">
      {onScore ? (
        <button className="score" onClick={onScore} aria-label={`City score ${Math.round(state.score)}. Show what makes it`}>
          {score}
        </button>
      ) : (
        <div className="score">{score}</div>
      )}
      <p className={`rate ${way}`}>
        <svg viewBox="0 0 16 16" width="14" aria-hidden="true">
          <path d={way === 'up' ? 'M8 2l6 10H2z' : way === 'down' ? 'M8 14l6-10H2z' : 'M2 7h12v2.4H2z'} fill="currentColor" />
        </svg>
        {way === 'still' ? 'Not growing' : `${way === 'up' ? 'Growing' : 'Shrinking'} ${Math.abs(rate).toFixed(1)}% a month`}
      </p>
      <p className="moving">
        <span>
          <b className="plus">{people(change.come * 30)}</b> arrive a month
        </span>
        <span>
          <b className="minus">{people((change.go + change.abroad) * 30)}</b> leave
        </span>
      </p>
      {worst.length > 0 && (
        <ul className="problems" aria-label="Biggest problems">
          {worst.map((p) => (
            <li key={p.text}>
              {p.text}
              {p.service && onServices && (
                <button className="link" onClick={onServices} aria-label={`Fix: ${p.text}`}>
                  Fix
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The seven parts of the city score. */
export function ScoreParts({ city }: { city: City }) {
  const game = useGame((s) => s.game)
  const { states, changes } = today(game)
  const n = game.cities.indexOf(city)
  if (!states[n]) return null
  const { parts } = states[n]
  return (
    <>
      <ul className="parts">
        {PARTS.map((k) => (
          <li key={k}>
            <span className="row">
              <span>
                {PART_NAMES[k]} <small>{Math.round(SCORE.parts[k] * 100)}%</small>
              </span>
              <b>{Math.round(parts[k])}</b>
            </span>
            <Bar score={parts[k]} />
          </li>
        ))}
      </ul>
      <p className="hint">
        {parts.utilities < SCORE.badUtilities && `Without enough power and water the score cannot go above ${SCORE.limit}. `}
        Births and deaths: {perDay(Math.round(changes[n].born * 30))} people a month.
      </p>
    </>
  )
}

function serviceText(kind: Service, s: CityState, built: boolean) {
  if (kind === 'factory') {
    const free = s.workers - s.jobs
    return free > 1 ? `${people(free)} people have no work` : 'Everyone has work'
  }
  const small = s.has[kind] < s.needs[kind]
  if (!built) return small ? `Only wells and lamps, for ${people(s.has[kind])}`.replace('wells and lamps', kind === 'water' ? 'wells' : kind === 'power' ? 'small generators' : 'a little help') : 'Not needed yet'
  return `Enough for ${people(s.has[kind])}${small ? `, needs ${people(s.needs[kind])}` : soonFull(s).includes(kind) ? ', almost full' : ''}`
}

/** Build the services of a city, or make them bigger. */
export function CityServices({ city }: { city: City }) {
  const game = useGame((s) => s.game)
  const { order, enlarge } = useGame.getState()
  const state = today(game).states[game.cities.indexOf(city)]
  if (!state) return null
  return (
    <ul className="services">
      {SERVICES.map((kind) => {
        const built = city.placed.find((p) => p.kind === kind)
        const list = built ? biggerCost(built) : numbers(kind).cost
        const cost = list === null ? null : Math.round(list * statePart(game, kind))
        const next = built ? sizeOf(built) + 1 : 1
        const better = cost === null ? null : gain(game, city, kind, next)
        const low = state.met[kind] < 1
        return (
          <li key={kind}>
            <div>
              <span className="row">
                <strong>{BUILDS[kind].name}</strong>
                {built && (
                  <small>
                    size {sizeOf(built)} of {SERVICE.serves.length}
                  </small>
                )}
              </span>
              <span className={low ? 'minus' : ''}>{serviceText(kind, state, !!built)}</span>
              {better && (
                <span className="gain">
                  {built ? 'Bigger' : 'Build'}: {better.score >= 0.5 && `score +${Math.round(better.score)}, `}
                  {better.money < 0 ? `costs ${amount(-better.money)}${built ? ' more' : ''} a day` : `brings ${amount(better.money)}${built ? ' more' : ''} a day`}
                </span>
              )}
            </div>
            {cost === null ? (
              <span className="hint">Largest</span>
            ) : (
              <button disabled={cost > game.money} onClick={() => (built ? enlarge(city.id, kind) : order(city.id, kind))} aria-label={`${built ? 'Make bigger' : 'Build'}: ${BUILDS[kind].name}, ${cost}`}>
                {built ? 'Bigger' : 'Build'}
                <span className="price">
                  <Coin /> {amount(cost)}
                </span>
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export const otherThings = (city: City) => ({ ...city, placed: city.placed.filter((p) => !isService(p.kind)) })

/** A letter from the people, or budget day. */
export function LetterNote() {
  const game = useGame((s) => s.game)
  const room = useGame((s) => s.room)
  const { openRoom } = useGame.getState()
  const letters = game.gov.demands
  const due = budgetDue(game)
  if (room || (!letters.length && !due)) return null
  const first = letters.length ? letterOf(game, letters.at(-1)!) : null
  return (
    <div className="letter" role="status">
      <p>
        {first ? (
          <>
            <b>{first.who}:</b> {first.title}.{letters.length > 1 && ` ${letters.length - 1} more ${letters.length === 2 ? 'letter' : 'letters'}.`}
          </>
        ) : (
          <>
            <b>Budget day.</b> Share the money of this year.
          </>
        )}
      </p>
      <button onClick={() => openRoom(first ? 'all' : 'finance')}>{first ? 'Answer' : 'Open'}</button>
    </div>
  )
}

const NEWS = {
  drought: { name: 'Drought', what: 'Cities have less water.' },
  heat: { name: 'Heat wave', what: 'Cities need more power.' },
  rain: { name: 'Heavy rain', what: 'Rivers can flood the cities beside them.' },
}
const days = (n: number) => (n === 1 ? '1 day' : `${n} days`)

/** Bad weather, with a warning some days before. */
export function WeatherNote() {
  const day = useGame((s) => Math.floor(s.game.day))
  const seed = useGame((s) => s.game.seed)
  const none = useGame((s) => s.game.cities.length === 0)
  const { now, soon } = weatherAt(seed, day)
  if (none || (!now.length && !soon.length)) return null
  return (
    <div className="weather" role="status">
      {now.map((e) => (
        <p key={e.kind}>
          <b>{NEWS[e.kind].name}</b>, {days(e.to - day)} left. {NEWS[e.kind].what}
        </p>
      ))}
      {soon.map((e) => (
        <p key={e.kind}>
          <b>
            {NEWS[e.kind].name} in {days(e.from - day)}.
          </b>{' '}
          {NEWS[e.kind].what}
        </p>
      ))}
    </div>
  )
}
