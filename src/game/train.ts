import { TRAIN } from './balance'

export interface TrainState {
  /** Distance of the engine along the line. */
  s: number
  speed: number
  /** Seconds left at the platform. */
  waiting: number
}

const ahead = (from: number, to: number, length: number) => (((to - from) % length) + length) % length

/** Move a train round a closed line, braking for each station. */
export function stepTrain(train: TrainState, seconds: number, stops: number[], length: number): TrainState {
  let { s, speed, waiting } = train
  let left = Math.min(seconds, 60)
  while (left > 1e-9) {
    const dt = Math.min(left, 1 / 30)
    left -= dt
    if (waiting > 0) {
      waiting = Math.max(0, waiting - dt)
      continue
    }
    let gap = Infinity
    let stop = s
    for (const candidate of stops) {
      const d = ahead(s, candidate, length)
      if (d > 0.01 && d < length - 0.01 && d < gap) {
        gap = d
        stop = candidate
      }
    }
    const brakingSpeed = Math.sqrt(2 * TRAIN.acceleration * gap) + 0.04
    speed = Math.min(speed + TRAIN.acceleration * dt, TRAIN.maxSpeed, brakingSpeed)
    if (speed * dt >= gap - 0.01) {
      s = stop
      speed = 0
      waiting = TRAIN.stationStopSeconds
    } else {
      s = (s + speed * dt) % length
    }
  }
  return { s, speed, waiting }
}
