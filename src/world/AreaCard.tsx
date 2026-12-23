import { Bar } from '../ui/LifeCards'
import { Close } from '../ui/bits'
import type { Area } from './world'

const some = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`)

/** One part of the city: its score, why it is so, and what happens there. */
export function AreaCard({ area, onClose }: { area: Area; onClose: () => void }) {
  return (
    <section className="card inside area" aria-label={area.name}>
      <Close onClick={onClose} />
      <h2>{area.name}</h2>
      <div className="score">
        <span className="row">
          <span>Score of this part</span>
          <b>{area.score}</b>
        </span>
        <Bar score={area.score} />
      </div>
      {area.good.length + area.bad.length > 0 && (
        <ul className="why">
          {area.good.slice(0, 3).map((t) => (
            <li key={t} className="plus">
              {t}
            </li>
          ))}
          {area.bad.slice(0, 3).map((t) => (
            <li key={t} className="minus">
              {t}
            </li>
          ))}
        </ul>
      )}
      <p>
        {area.empty > 0 ? <b className="minus">{some(area.empty, 'empty house', 'empty houses')} of {area.houses}. </b> : `${some(area.houses, 'building', 'buildings')}. `}
        {area.sites > 0 && `${some(area.sites, 'more is', 'more are')} being built now.`}
      </p>
      <p className="hint">{area.empty > 0 ? 'The worst parts of a city empty first.' : 'New houses come first near a station, a hospital or a school.'}</p>
    </section>
  )
}
