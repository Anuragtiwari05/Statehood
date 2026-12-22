import { useEffect, useRef, useState } from 'react'
import { TIME } from '../game/balance'
import { clockText } from '../game/clock'
import { env } from '../world/env'
import { CAPITAL_VIEW, COUNTRY_VIEW, useLook } from './store'

/** Real frames per second, for the phone check. */
function useFps() {
  const [fps, setFps] = useState(0)
  useEffect(() => {
    let frames = 0
    let since = performance.now()
    let id = requestAnimationFrame(function tick(now) {
      frames++
      if (now - since >= 1000) {
        setFps(Math.round((frames * 1000) / (now - since)))
        frames = 0
        since = now
      }
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [])
  return fps
}

function DaySlider() {
  const slider = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(clockText(env.timeOfDay))
  useEffect(() => {
    const id = setInterval(() => {
      setText(clockText(env.timeOfDay))
      if (slider.current && document.activeElement !== slider.current) slider.current.value = String(env.timeOfDay)
    }, 150)
    return () => clearInterval(id)
  }, [])
  return (
    <label className="day">
      <output>{text}</output>
      <input
        ref={slider}
        type="range"
        min={0}
        max={0.999}
        step={0.001}
        defaultValue={env.timeOfDay}
        aria-label="Time of day"
        onChange={(e) => {
          env.timeOfDay = Number(e.target.value)
        }}
        onPointerUp={(e) => e.currentTarget.blur()}
      />
    </label>
  )
}

export function Hud() {
  const { speed, setSpeed, countryView, fly } = useLook()
  const fps = useFps()
  return (
    <div className="hud">
      <header>
        <h1>Statehood</h1>
        <span className="fps" title="Frames per second">{fps} fps</span>
      </header>
      <footer>
        <div className="group" role="group" aria-label="View">
          <button aria-pressed={!countryView} onClick={() => fly(CAPITAL_VIEW)}>Capital</button>
          <button aria-pressed={countryView} onClick={() => fly(COUNTRY_VIEW)}>Country</button>
        </div>
        <DaySlider />
        <div className="group" role="group" aria-label="Speed">
          {TIME.speeds.map((s) => (
            <button key={s} aria-pressed={speed === s} aria-label={s === 0 ? 'Pause' : `Speed ${s}`} onClick={() => setSpeed(s)}>
              {s === 0 ? (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M3 1.5h2.6v11H3zM8.4 1.5H11v11H8.4z" fill="currentColor" />
                </svg>
              ) : (
                `${s}x`
              )}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}
