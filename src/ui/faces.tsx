import type { Mood } from './leaders'

const LINE = '#2a3a43'
const SKIN = ['#c98d66', '#b97c56', '#d8a57e', '#a86f4c']
const SHADE = ['#a86f4c', '#97623f', '#bd8460', '#8a5839']
const CLOTH = ['#2f6f6b', '#7a3b52', '#8a5a1f', '#31507f', '#56693a', '#6b4a7d']
const SHAWL = ['#c8573d', '#3f8a68', '#d39a2c', '#4d7fb0', '#b5527e', '#e9dcc0']
const BACK = ['#cfe0dc', '#e8d6b8', '#d8d0e2', '#c9dbe8']

/** A chief minister, drawn by hand. The number decides face, clothes and colours. */
export function MinisterFace({ face, name, mood = 'calm' }: { face: number; name: string; mood?: Mood }) {
  const skin = SKIN[(face * 3) % 4]
  const shade = SHADE[(face * 3) % 4]
  const cloth = CLOTH[(face * 5 + 1) % 6]
  const shawl = SHAWL[(face * 7 + 2) % 6]
  const woman = face < 6
  const brow = mood === 'angry' ? 3.2 : mood === 'happy' ? -1.4 : 0
  const mouth = mood === 'happy' ? 'M53 78q7 6 14 0' : mood === 'angry' ? 'M53 81q7-4.5 14 0' : 'M53 79q7 2 14 0'
  const hair = face % 3 === 0 ? '#8b8580' : '#2b2325'
  return (
    <svg className="portrait" viewBox="0 0 120 120" role="img" aria-label={name}>
      <path d="M0 0h120v120H0z" fill={BACK[face % 4]} />
      <path d="M12 120c3-20 18-27 48-27s45 7 48 27z" fill={cloth} stroke={LINE} strokeWidth="2" />
      {woman ? (
        <>
          <path d="M60 12c-25 0-37 17-35 41 1 20 4 35-3 52 11-2 17-8 19-16h38c2 8 8 14 19 16-7-17-4-32-3-52 2-24-10-41-35-41z" fill={shawl} stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M50 78h20v17l-10 9-10-9z" fill={shade} />
        </>
      ) : (
        <>
          <path d="M46 93l14 13 14-13 3 27H43z" fill="#f4efe2" stroke={LINE} strokeWidth="1.5" />
          <path d="M50 78h20v18l-10 8-10-8z" fill={shade} />
          <path d="M37 60c-5-2-6 9 1 12M83 60c5-2 6 9-1 12" fill={skin} stroke={LINE} strokeWidth="1.7" />
        </>
      )}
      <path d="M38 55c0-16 8-25 22-25s22 9 22 25c0 15-8 33-22 33S38 70 38 55z" fill={skin} stroke={LINE} strokeWidth="1.9" />
      {woman ? (
        <>
          <path d="M60 29c-13 0-22 11-22 28 3-10 10-18 22-22 12 4 19 12 22 22 0-17-9-28-22-28z" fill={hair} stroke={LINE} strokeWidth="1.4" />
          <path d="M34 58c1-15 10-28 26-28s25 13 26 28" fill="none" stroke={face % 2 ? '#f0cf6a' : 'rgba(255,255,255,0.65)'} strokeWidth="2" />
          <path d="M44 57.5q6-4 12 0M64 57.5q6-4 12 0" fill="none" stroke={LINE} strokeWidth="1.9" />
        </>
      ) : face % 3 === 1 ? (
        <>
          <path d="M34 47c-4-17 9-29 26-29s31 11 26 29c-7-8-14-11-25-12-12 1-20 4-27 12z" fill={shawl} stroke={LINE} strokeWidth="2" />
          <path d="M34 47c9-13 29-22 50-14M37 34c12-9 28-13 44-4M35 40c14-10 32-14 50-3" fill="none" stroke={LINE} strokeWidth="1.3" opacity="0.6" />
          <path d="M84 40c9 1 12 9 10 19-5-4-8-9-9-15z" fill={shawl} stroke={LINE} strokeWidth="1.6" />
        </>
      ) : face % 3 === 2 ? (
        <>
          <path d="M37 46c-1-5-1-9 1-13h44c2 4 2 8 1 13-14-5-32-5-46 0z" fill={hair} stroke={LINE} strokeWidth="1.4" />
          <path d="M36 37c1-10 9-19 25-20 15 0 23 9 24 19-15-4-34-4-49 1z" fill={cloth} stroke={LINE} strokeWidth="1.9" />
        </>
      ) : (
        <path d="M37 56c-5-19 5-33 24-33 18 0 27 14 22 33-2-8-5-12-8-15-9 2-20 1-29-3-4 4-7 9-9 18z" fill={hair} stroke={LINE} strokeWidth="1.7" />
      )}
      {!woman && face % 2 === 0 && <path d="M38 64c1 17 9 28 22 28s21-11 22-28c-3 6-6 8-10 8-4-3-20-3-24 0-4 0-7-2-10-8z" fill={hair} stroke={LINE} strokeWidth="1.5" />}
      {[-1, 1].map((k) => (
        <g key={k} transform={`translate(${60 + k * 9.6} 58.5)`}>
          <ellipse rx="4.5" ry={mood === 'happy' ? 2.5 : 3} fill="#fffaf0" stroke={LINE} strokeWidth="1.1" />
          <circle cx="0.4" r="2.1" fill="#3a2a1c" />
          <circle cx="1.1" cy="-0.7" r="0.7" fill="#fff" />
        </g>
      ))}
      <path d={`M44.5 ${50.5 - brow * 0.4}q6 ${-3 + brow * 0.3} 11.5 ${brow}M75.5 ${50.5 - brow * 0.4}q-6 ${-3 + brow * 0.3} -11.5 ${brow}`} fill="none" stroke={face % 3 === 0 && !woman ? '#77716b' : '#2b2325'} strokeWidth={woman ? 2 : 3} strokeLinecap="round" />
      <path d="M60 60c1 4 3 7 2 9-1 1.3-4 1.3-5 0" fill="none" stroke={shade} strokeWidth="1.6" strokeLinecap="round" />
      <path d={mouth} fill="none" stroke={woman ? '#a5323f' : '#8a4336'} strokeWidth={woman ? 3.2 : 2.5} strokeLinecap="round" />
      {!woman && face % 4 !== 0 && <path d="M60 73c-4-2.5-10-1.5-15 3 6 1 11 .6 15-1 4 1.6 9 2 15 1-5-4.5-11-5.5-15-3z" fill={hair} stroke={LINE} strokeWidth="1" />}
      {(face === 1 || face === 4 || face === 8 || face === 11) && (
        <g fill="none" stroke="#5a4326" strokeWidth="1.8">
          <circle cx="50.4" cy="58.5" r="8" />
          <circle cx="69.6" cy="58.5" r="8" />
          <path d="M58.4 57.5q1.6-1.4 3.2 0" />
        </g>
      )}
      {woman && face % 2 === 1 && <path d="M57.5 41.5l2.5-3 2.5 3-2.5 4z" fill="#3f9a6a" stroke="#f0cf6a" strokeWidth="1.2" />}
    </svg>
  )
}
