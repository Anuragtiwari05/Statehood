import { Html } from '@react-three/drei'
import { COUNTRIES } from '../game/countries'
import { CITY, TOWNS } from '../game/terrain'
import { useLook } from '../ui/store'
import { COUNTRY_COLORS } from './palette'

/** Names on the country map. Tap a country to look at it. */
export function Labels() {
  const show = useLook((s) => s.countryView)
  const fly = useLook((s) => s.fly)
  if (!show) return null
  return (
    <>
      {COUNTRIES.map((c, i) => (
        <Html key={c.id} position={[c.label[0], 2, c.label[1]]} center zIndexRange={[20, 10]}>
          <button
            className="country"
            style={{ '--country': COUNTRY_COLORS[i] } as React.CSSProperties}
            onClick={() => fly({ x: c.x, z: c.z, distance: 84, tilt: 0.55 })}
          >
            <b>{c.name}</b>
            <span>{c.leader}</span>
          </button>
        </Html>
      ))}
      <Html position={[CITY.x, 1, CITY.z]} center zIndexRange={[9, 5]}>
        <span className="town capital">Capital</span>
      </Html>
      {TOWNS.map((t) => (
        <Html key={t.name} position={[t.x, 1, t.z]} center zIndexRange={[9, 1]}>
          <span className={t.capital ? 'town capital' : 'town'}>{t.name}</span>
        </Html>
      ))}
    </>
  )
}
