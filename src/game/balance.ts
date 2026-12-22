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
  /** People that fit in one square kilometre in normal buildings. */
  peoplePerKm2: 4500,
  /** Above that, buildings get taller, up to this many times as many people. */
  tallest: 3,
  /** Growth in a full city, compared with one that has free land. */
  fullGrowth: 0.3,
  /** One press of "Expand" adds this much to the radius, and new land costs this much more. */
  expandStep: 0.25,
  expandPrice: 1.5,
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

/** The 3D city. Distances are in metres. */
export const CITY_VIEW = {
  /** Cities are drawn smaller than on the map, so that a walk through one stays short. */
  metresPerUnit: 300,
  /** Middle of one road to the middle of the next. */
  blockLong: 122,
  blockShort: 86,
  mainRoad: 9,
  smallRoad: 4.5,
  sidewalk: 3.5,
  /** Quarter blocks with buildings when a city is founded, and how fast that number follows the population. */
  firstQuarters: 12,
  spread: 0.68,
  parks: 0.1,
  cars: 12,
  maxCars: 170,
  /** Seconds from one midnight to the next. */
  dayLength: 240,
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

/** What the player builds inside a city. */
export interface BuildNumbers {
  cost: number
  /** Added to the cost for each metre of a bridge or railway line. */
  perMetre?: number
  /** Running cost in one day. */
  upkeep: number
  /** Money in one day, the same in every city. */
  income?: number
  /** Money in one day for each person in the city. */
  perPerson?: number
  /** Share by which the city grows faster. */
  growth?: number
  /** Share of extra tax in this city. */
  tax?: number
}

export const BUILD = {
  rail: { cost: 80, perMetre: 0.1, upkeep: 1 },
  station: { cost: 100, upkeep: 1, growth: 0.05 },
  airport: { cost: 1500, upkeep: 12, perPerson: 0.0035, growth: 0.1 },
  port: { cost: 900, upkeep: 8, income: 40, perPerson: 0.001, growth: 0.05 },
  bridge_beam: { cost: 60, perMetre: 1.6, upkeep: 1, growth: 0.04 },
  bridge_arch: { cost: 80, perMetre: 2.2, upkeep: 1, income: 3, growth: 0.04 },
  bridge_truss: { cost: 80, perMetre: 2, upkeep: 1.5, income: 2, growth: 0.04 },
  bridge_cable: { cost: 150, perMetre: 3.4, upkeep: 2, income: 9, growth: 0.04 },
  bridge_susp: { cost: 180, perMetre: 3.8, upkeep: 2.5, income: 11, growth: 0.04 },
  parliament: { cost: 800, upkeep: 5, growth: 0.06 },
  office: { cost: 400, upkeep: 3, growth: 0.04 },
  bank: { cost: 600, upkeep: 4, growth: 0.05 },
  finance: { cost: 450, upkeep: 3, growth: 0.03 },
  revenue: { cost: 350, upkeep: 3, tax: 0.05 },
  court: { cost: 500, upkeep: 3, growth: 0.03 },
  defence: { cost: 600, upkeep: 5, growth: 0.03 },
} satisfies Record<string, BuildNumbers>

/** Railways on the country map. Lengths are in map units. */
export const RAILWAY = {
  /** Price of one map unit on each kind of ground, and its running cost in one day. */
  cost: { plain: 30, forest: 40, hill: 80, mountain: 200, bridge: 160 },
  upkeep: { plain: 1, forest: 1, hill: 1, mountain: 3, bridge: 1.5 },
  hillHeight: 1.35,
  riverHalf: 0.36,
  /** Going right through another city is possible, but not wanted. */
  throughCity: 60,
  /** Passengers in one day = this x square root of (people x people) / (1 + length / farAway). */
  passengers: 0.05,
  farAway: 20,
  ticket: 0.25,
  /** Money in one day for joining a factory to a port. */
  freight: 60,
  refund: 0.5,
}

/** Trains in the 3D city. Metres and seconds. */
export const TRAINS = {
  speed: 24,
  brake: 0.95,
  start: 0.75,
  /** How long a train stands at the platform. */
  wait: 13,
  /** Seconds between two trains in one direction: with many passengers, and with few. */
  every: [65, 150],
  sooner: 14,
  /** Coaches behind the engine: at least, at most. */
  coaches: [3, 6],
  /** Each doubling of the passengers in one day above this brings one more coach. */
  fewPassengers: 60,
  /** The first train stops this long after the player comes in. */
  firstStop: 11,
  /** Cars stop this long before a train. */
  warning: 6,
}

export const PLACING = {
  /** For each building that has to make room. */
  perMovedBuilding: 5,
  /** Price of one metre of a bridge for a small road, compared with a main road. */
  narrowBridge: 0.6,
  /** Share of the price that comes back when something is taken away. */
  refund: 0.5,
  /** Largest difference in height on the ground of a building, and of an airport. */
  steepest: 7,
  steepestAirport: 15,
}
