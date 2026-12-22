import { FLAGS } from '../map/flags'

export const FlagOf = ({ n }: { n: number }) => (
  <svg className="flag" viewBox="-1 -1 32 22" aria-hidden="true">
    {FLAGS[n].map((p, k) => (
      <path key={k} d={p.d} fill={p.fill} />
    ))}
    <path d="M0 0h30v20H0z" fill="none" stroke="#2a3a43" strokeWidth="1.5" />
  </svg>
)

export type Mood = 'calm' | 'happy' | 'angry'
const LINE = '#2a3a43'

/** The four leaders, drawn by hand. Eyebrows and mouth show what they think. */
export function Portrait({ n, mood = 'calm' }: { n: number; mood?: Mood }) {
  const brow = mood === 'angry' ? 3.4 : mood === 'happy' ? -1.4 : 0
  const Eyes = ({ x = 9.5, y, color }: { x?: number; y: number; color: string }) => (
    <g>
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${60 + s * x} ${y})`}>
          <ellipse rx="4.6" ry={mood === 'happy' ? 2.5 : 3.1} fill="#fffaf0" stroke={LINE} strokeWidth="1.1" />
          <circle cx="0.4" r="2.1" fill={color} />
          <circle cx="1.1" cy="-0.7" r="0.7" fill="#fff" />
        </g>
      ))}
    </g>
  )
  const Brows = ({ y, color, width = 2.6, x = 9.5 }: { y: number; color: string; width?: number; x?: number }) => (
    <path d={`M${60 - x - 6} ${y - brow * 0.4}q6 ${-3 + brow * 0.3} 11.5 ${brow}M${60 + x + 6} ${y - brow * 0.4}q-6 ${-3 + brow * 0.3} -11.5 ${brow}`} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
  )
  const mouth = (y: number, w = 7) => (mood === 'happy' ? `M${60 - w} ${y - 1}q${w} ${w * 0.8} ${w * 2} 0` : mood === 'angry' ? `M${60 - w} ${y + 2}q${w} ${-w * 0.6} ${w * 2} 0` : `M${60 - w} ${y}q${w} 1.6 ${w * 2} 0`)
  switch (n) {
    case 1:
      return (
        <svg className="portrait" viewBox="0 0 120 120" role="img" aria-label="General Varko">
          <path d="M0 0h120v120H0z" fill="#d8b9a2" />
          <path d="M0 78L26 46l16 19 17-25 24 32 14-16 23 26v38H0z" fill="#b9907a" />
          <path d="M14 120c2-22 16-29 46-29s44 7 46 29z" fill="#5a6243" stroke={LINE} strokeWidth="2" />
          <path d="M44 92l16 13 16-13-3 28H47z" fill="#6c754f" stroke={LINE} strokeWidth="1.6" />
          <path d="M57 104h6l-1 16h-4z" fill="#2b2523" />
          <path d="M15 101l22-9 3 7-24 9zM105 101l-22-9-3 7 24 9z" fill="#d6a63c" stroke={LINE} strokeWidth="1.4" />
          {[0, 1, 2].map((k) => (
            <g key={k} transform={`translate(${80 + k * 8} 107)`}>
              <path d="M-2.5 0h5v5h-5z" fill={['#a8322a', '#3c7fb5', '#d6a63c'][k]} />
              <circle cy="8" r="3" fill="#e9c25c" stroke={LINE} strokeWidth="0.8" />
            </g>
          ))}
          <path d="M48 78h24v16l-12 10-12-10z" fill="#b97d57" />
          <path d="M36 52c0-16 9-22 24-22s24 6 24 22c0 9-1 19-6 26-4 6-11 11-18 11s-14-5-18-11c-5-7-6-17-6-26z" fill="#c98d66" stroke={LINE} strokeWidth="2" />
          <path d="M36 58c-5-2-6 9 1 12M84 58c5-2 6 9-1 12" fill="#c98d66" stroke={LINE} strokeWidth="1.8" />
          <path d="M73 47l5 17" stroke="#9a5a3f" strokeWidth="1.8" strokeLinecap="round" />
          <Eyes y={57} color="#3a2a1c" />
          <Brows y={51} color="#3b332c" width={4.2} />
          <path d="M60 58c1 5 4 9 3 11-1 1.6-5 1.6-6 0" fill="none" stroke={LINE} strokeWidth="1.5" strokeLinecap="round" />
          <path d={mouth(80, 6)} fill="none" stroke={LINE} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M60 72c-5-3-14-1-20 6 7 1 15 1 20-2 5 3 13 3 20 2-6-7-15-9-20-6z" fill="#4a4038" stroke={LINE} strokeWidth="1.2" />
          <path d="M30 40c-3-15 8-26 30-26s33 11 30 26c-9-5-51-5-60 0z" fill="#5a6243" stroke={LINE} strokeWidth="2" />
          <path d="M31 36c14-5 44-5 58 0l-1 6c-13-5-43-5-56 0z" fill="#a8322a" stroke={LINE} strokeWidth="1.4" />
          <path d="M33 43c12-5 42-5 54 0-5 5-49 5-54 0z" fill="#231f1d" stroke={LINE} strokeWidth="1.6" />
          <path d="M60 17l2 4.5 5 .5-3.7 3.3 1 4.9-4.3-2.5-4.3 2.5 1-4.9L53 22l5-.5z" fill="#e9c25c" stroke={LINE} strokeWidth="1" />
        </svg>
      )
    case 2:
      return (
        <svg className="portrait" viewBox="0 0 120 120" role="img" aria-label="Queen Ilsa">
          <path d="M0 0h120v120H0z" fill="#cdb7dc" />
          <path d="M0 92q30-12 60 0t60 0v28H0z" fill="#8fb6cf" />
          <path d="M30 100c-10-26-6-66 30-66s40 40 30 66z" fill="#7c3f24" stroke={LINE} strokeWidth="2" />
          <path d="M12 120c3-18 18-25 48-25s45 7 48 25z" fill="#6d4792" stroke={LINE} strokeWidth="2" />
          <path d="M38 97c4 10 13 16 22 16s18-6 22-16l-9-4H47z" fill="#e8b995" stroke={LINE} strokeWidth="1.5" />
          <path d="M38 98c5 11 13 17 22 17s17-6 22-17" fill="none" stroke="#e8c25a" strokeWidth="3.5" />
          <circle cx="60" cy="115" r="4.2" fill="#3f9a6a" stroke="#e8c25a" strokeWidth="2" />
          <path d="M50 78h20v17l-10 6-10-6z" fill="#dba680" />
          <path d="M38 56c0-15 8-23 22-23s22 8 22 23c0 14-8 32-22 32S38 70 38 56z" fill="#edc29f" stroke={LINE} strokeWidth="1.9" />
          <path d="M38 60c-2-20 8-28 22-28-6 6-14 12-22 28zM82 60c2-20-8-28-22-28 6 6 14 12 22 28z" fill="#8d4a2b" stroke={LINE} strokeWidth="1.5" />
          <Eyes y={59} color="#3f7a5a" x={9} />
          <path d="M44.5 56.5q6-4 11 0M64.5 56.5q6-4 11 0" fill="none" stroke={LINE} strokeWidth="2" />
          <Brows y={51} color="#6b3a20" width={2} x={9} />
          <path d="M60 61c1 4 3 7 2 8.5-1 1.2-3.5 1.2-4.5.3" fill="none" stroke="#a8694a" strokeWidth="1.5" strokeLinecap="round" />
          <path d={mouth(77, 6)} fill="none" stroke="#b03a48" strokeWidth="3.6" strokeLinecap="round" />
          <circle cx="47" cy="69" r="4" fill="#e59a86" opacity="0.45" />
          <circle cx="73" cy="69" r="4" fill="#e59a86" opacity="0.45" />
          <path d="M36 72v7M84 72v7" stroke="#e8c25a" strokeWidth="2.2" />
          <circle cx="36" cy="81" r="3" fill="#f4ecd8" stroke={LINE} strokeWidth="1" />
          <circle cx="84" cy="81" r="3" fill="#f4ecd8" stroke={LINE} strokeWidth="1" />
          <path d="M36 36l-4-19 13 9 6-15 9 13 9-13 6 15 13-9-4 19c-12-5-36-5-48 0z" fill="#ecc557" stroke={LINE} strokeWidth="1.9" strokeLinejoin="round" />
          <circle cx="60" cy="29" r="3" fill="#b03a48" />
          <circle cx="47" cy="31" r="2" fill="#3f9a6a" />
          <circle cx="73" cy="31" r="2" fill="#3f9a6a" />
        </svg>
      )
    case 3:
      return (
        <svg className="portrait" viewBox="0 0 120 120" role="img" aria-label="President Tomas">
          <path d="M0 0h120v120H0z" fill="#c4dbe8" />
          <path d="M0 84c20-14 36-14 60-4s42 6 60-4v44H0z" fill="#9cc08a" />
          <path d="M14 120c2-20 16-27 46-27s44 7 46 27z" fill="#5b4a3a" stroke={LINE} strokeWidth="2" />
          <path d="M44 93l16 12 16-12 3 27H41z" fill="#f4efe2" stroke={LINE} strokeWidth="1.5" />
          <path d="M44 94l12 12-8 8-9-17zM76 94l-12 12 8 8 9-17z" fill="#6d5a47" stroke={LINE} strokeWidth="1.4" />
          <path d="M57 106h6l3 14H54z" fill="#3f8a4a" stroke={LINE} strokeWidth="1.2" />
          <path d="M50 78h20v18l-10 8-10-8z" fill="#c69a78" />
          <path d="M37 54c0-17 9-26 23-26s23 9 23 26c0 16-7 34-23 34S37 70 37 54z" fill="#dcb08c" stroke={LINE} strokeWidth="1.9" />
          <path d="M37 60c-5-2-6 9 1 12M83 60c5-2 6 9-1 12" fill="#dcb08c" stroke={LINE} strokeWidth="1.7" />
          <path d="M37 58c-7-22 5-36 23-36s31 13 23 36c-2-9-5-15-9-18-8 3-21 3-28 0-4 3-7 9-9 18z" fill="#d9d5cb" stroke={LINE} strokeWidth="1.8" />
          <path d="M38 64c1 18 9 30 22 30s21-12 22-30c-3 6-6 9-10 9-4-3-20-3-24 0-4 0-7-3-10-9z" fill="#e4e0d6" stroke={LINE} strokeWidth="1.7" />
          <path d={mouth(80, 6)} fill="none" stroke="#9c5140" strokeWidth="2.6" strokeLinecap="round" />
          <Eyes y={58} color="#5a4326" x={10} />
          <Brows y={48.5} color="#b8b3a7" width={3.2} x={10} />
          <path d="M60 59c1 5 4 8 3 10-1 1.5-5 1.5-6 0" fill="none" stroke={LINE} strokeWidth="1.4" strokeLinecap="round" />
          <g fill="none" stroke="#7a5a2c" strokeWidth="1.9">
            <circle cx="50" cy="58" r="8.2" />
            <circle cx="70" cy="58" r="8.2" />
            <path d="M58.2 57q1.8-1.5 3.6 0M42 56l-5-1.5M78 56l5-1.5" />
          </g>
        </svg>
      )
    default:
      return (
        <svg className="portrait" viewBox="0 0 120 120" role="img" aria-label="Madam Zeyra">
          <path d="M0 0h120v120H0z" fill="#a9d3c1" />
          <path d="M14 10h26v90H14zM80 10h26v90H80z" fill="#8fc0ab" />
          <path d="M14 10h26v90H14z" fill="none" stroke="#7bae98" strokeWidth="2" />
          <path d="M12 120c3-19 18-26 48-26s45 7 48 26z" fill="#12463a" stroke={LINE} strokeWidth="2" />
          <path d="M46 94l14 20 14-20z" fill="#f0cf6a" stroke={LINE} strokeWidth="1.4" />
          <path d="M50 78h20v17l-10 12-10-12z" fill="#a86f4c" />
          <path d="M39 55c0-16 8-24 21-24s21 8 21 24c0 14-7 33-21 33S39 69 39 55z" fill="#bd8460" stroke={LINE} strokeWidth="1.9" />
          <path d="M60 30c-9 1-19 11-21 29-2-3-3-7-2-12 1-11 11-19 23-19s22 8 23 19c1 5 0 9-2 12-2-18-12-28-21-29z" fill="#231d1f" stroke={LINE} strokeWidth="1.4" />
          <path d="M58 13c-24 0-36 16-34 40 1 20 5 36 0 53 9-3 15-8 17-15-5-10-7-22-6-34 1-14 10-25 25-26 15 1 24 12 25 26 1 12-1 24-6 34 2 7 8 12 17 15-5-17-1-33 0-53 2-24-14-40-38-40z" fill="#c8573d" stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M35 57c1-14 10-25 25-26 15 1 24 12 25 26" fill="none" stroke="#f0cf6a" strokeWidth="2.2" />
          <Eyes y={58.5} color="#2b1d14" x={9.5} />
          <path d="M43 57.5q7-5 12.5.5M77 57.5q-7-5-12.5.5M43 57.5l-3-2M77 57.5l3-2" fill="none" stroke={LINE} strokeWidth="2.3" strokeLinecap="round" />
          <Brows y={49.5} color="#231d1f" width={2.3} />
          <path d="M60 60c1 4 3 7 2 8.5-1 1.2-3.5 1.2-4.5.3" fill="none" stroke="#7d4a30" strokeWidth="1.5" strokeLinecap="round" />
          <path d={mood === 'calm' ? 'M53.5 77.5q7 2 13-2.5' : mouth(77, 6)} fill="none" stroke="#9c2f3c" strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="70" cy="72" r="1" fill={LINE} />
          <path d="M57 32l3-4 3 4-3 5z" fill="#3f9a6a" stroke="#f0cf6a" strokeWidth="1.3" />
        </svg>
      )
  }
}
