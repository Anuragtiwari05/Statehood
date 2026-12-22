import { create } from 'zustand'
import { TIME } from '../game/balance'

export interface FlyTo {
  x: number
  z: number
  distance: number
  /** Camera angle from straight down, in radians. */
  tilt: number
}

interface LookState {
  speed: (typeof TIME.speeds)[number]
  /** True when zoomed out to the country map. */
  countryView: boolean
  flight: FlyTo | null
  setSpeed: (speed: LookState['speed']) => void
  setCountryView: (on: boolean) => void
  fly: (to: FlyTo) => void
  land: () => void
}

export const CAPITAL_VIEW: FlyTo = { x: 8.5, z: 6, distance: 36, tilt: 0.93 }
export const COUNTRY_VIEW: FlyTo = { x: 0, z: 3, distance: 104, tilt: 0.5 }

export const useLook = create<LookState>((set) => ({
  speed: 1,
  countryView: false,
  flight: null,
  setSpeed: (speed) => set({ speed }),
  setCountryView: (countryView) => set({ countryView }),
  fly: (flight) => set({ flight }),
  land: () => set({ flight: null }),
}))
