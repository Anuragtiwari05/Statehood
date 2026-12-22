/** Every tunable number of the game lives here. */

export const TIME = {
  /** Real seconds for one game day while playing at 1x. */
  secondsPerDay: 5,
  /** Real seconds for one game day while the game is closed. */
  secondsPerDayAway: 600,
  daysPerYear: 360,
  speeds: [0, 1, 2, 3] as const,
}

export const MONEY = {
  start: 2000,
  /** Tax from one person in one day. */
  taxPerPerson: 0.02,
}

export const CITY = {
  /** Size of the area, in map units. One map unit is kmPerUnit wide. */
  minRadius: 0.8,
  maxRadius: 3,
  startRadius: 1.5,
  costBase: 300,
  costPerKm2: 14,
  upkeepBase: 4,
  upkeepPerKm2: 0.22,
  startPopulation: 1200,
  /** People that fit in one square kilometre before the player must expand. */
  peoplePerKm2: 4500,
  /** Normal growth in one month of 30 days. */
  monthlyGrowth: 0.004,
  /** Extra daily growth of a young city, while settlers arrive. */
  settlersPerDay: 0.032,
  /** Above this population the stream of settlers thins out. */
  settlersFade: 9000,
  /** Empty land to leave between two cities, in map units. */
  gap: 0.6,
  /** Largest share of the area that may be water or mountain. */
  maxWater: 0.4,
  maxMountain: 0.2,
  mountainHeight: 2.7,
}

/** Smallest population of each level. */
export const LEVELS = [
  { name: 'Village', from: 0 },
  { name: 'Town', from: 10_000 },
  { name: 'City', from: 100_000 },
  { name: 'Metro', from: 1_000_000 },
] as const

export const LAND = {
  seed: 7,
  /** The map covers -halfSize to +halfSize on both axes. */
  halfSize: 88,
  kmPerUnit: 2,
  plainHeight: 0.7,
}
