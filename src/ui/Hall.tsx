import { GOV } from '../game/balance'
import type { Style } from '../game/gov'

const ROWS = [13, 16, 20, 24, 27]
/** Places of the 100 seats: curved rows, or two sides that face each other. The first ones are the player's party. */
function seats(style: Style, own: number): [number, number][] {
  if (style === 'british') {
    const side = (count: number, up: boolean) => {
      const wide = Math.ceil(count / 5)
      return Array.from({ length: count }, (_, n): [number, number] => {
        const row = n % 5
        return [120 + (Math.floor(n / 5) - (wide - 1) / 2) * 13, up ? 50 - row * 10.5 : 82 + row * 10.5]
      })
    }
    return [...side(own, true), ...side(GOV.seats - own, false)]
  }
  return ROWS.flatMap((count, r) =>
    Array.from({ length: count }, (_, n) => {
      const a = Math.PI * (1 - (n + 0.5) / count)
      const far = 50 + r * 13.5
      return { a, at: [120 + Math.cos(a) * far, 118 - Math.sin(a) * far] as [number, number] }
    }),
  )
    .sort((a, b) => b.a - a.a)
    .map((s) => s.at)
}

/** The members of parliament. After a vote, full seats said yes and empty rings said no. */
export function Hall({ style, own, votes, shown = 0 }: { style: Style; own: number; votes?: boolean[]; shown?: number }) {
  const list = seats(style, own)
  const stone = style === 'indian' ? ['#efd9bd', '#c9825c'] : style === 'american' ? ['#eef0ee', '#a9b4b8'] : ['#dfe6d6', '#5f7f68']
  return (
    <div className="hall">
      <svg viewBox="0 0 240 132" role="img" aria-label={`${own} members of your party, ${GOV.seats - own} of the opposition`}>
        {style === 'british' ? (
          <>
            <rect x="36" y="2" width="168" height="128" rx="3" fill={stone[0]} />
            <path d="M36 57h168M36 75h168" stroke={stone[1]} strokeWidth="1.4" />
            <rect x="104" y="61" width="32" height="10" rx="1.5" fill="#8a5a34" />
            <rect x="45" y="60" width="9" height="12" rx="1.5" fill="#8a5a34" />
          </>
        ) : (
          <>
            <path d="M5 121a115 115 0 0 1 230 0v7H5z" fill={stone[0]} />
            {style === 'indian' && Array.from({ length: 15 }, (_, n) => (n / 14) * Math.PI).map((a) => <circle key={a} cx={120 + Math.cos(a) * 111.5} cy={119 - Math.sin(a) * 111.5} r="2.1" fill={stone[1]} />)}
            <path d="M8 121a112 112 0 0 1 224 0" fill="none" stroke={stone[1]} strokeWidth={style === 'indian' ? 0.8 : 2} transform={style === 'indian' ? 'translate(120 121) scale(0.965) translate(-120 -121)' : undefined} />
            <rect x="106" y="106" width="28" height="13" rx="2" fill="#8a5a34" />
          </>
        )}
        {list.map(([x, y], n) => {
          const color = n < own ? '#1f7f86' : '#c8573d'
          const said = votes && n < shown
          return <circle key={n} cx={x} cy={y} r={said && !votes[n] ? 3.7 : 4.3} fill={said && !votes[n] ? '#fdf9ee' : color} stroke={color} strokeWidth={said && !votes[n] ? 1.5 : 0} opacity={votes && !said ? 0.35 : 1} />
        })}
      </svg>
    </div>
  )
}
