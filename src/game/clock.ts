import { TIME } from './balance'
import { smoothstep } from './noise'

/** Move the time of day on. 0 is midnight, 0.5 is noon. */
export function stepTimeOfDay(time: number, seconds: number, speed: number) {
  return (time + (seconds * speed) / TIME.lightCycleSeconds) % 1
}

/** Height of the sun, from -1 (midnight) to 1 (noon). */
export const sunHeight = (time: number) => Math.sin((time - 0.25) * Math.PI * 2)

/** 0 in daylight, 1 at night, smooth at dusk and dawn. */
export const nightAmount = (time: number) => smoothstep(0.16, -0.12, sunHeight(time))

export function clockText(time: number) {
  const minutes = Math.floor(time * 24 * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
