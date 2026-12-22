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
  /** One press of "Expand" adds this much to the radius, and new land costs this much more. */
  expandStep: 0.25,
  expandPrice: 1.5,
  /** Empty land to leave between two cities, in map units. */
  gap: 0.6,
  /** Largest share of the area that may be water or mountain. */
  maxWater: 0.4,
  maxMountain: 0.2,
  mountainHeight: 2.7,
}

/** The city score, from 0 to 100, decides if people come or go. */
export const SCORE = {
  /** Shares of the parts. Together they make 1. */
  parts: { jobs: 0.25, utilities: 0.2, living: 0.2, transport: 0.15, space: 0.1, location: 0.05, weather: 0.05 },
  /** With utilities below this, the score cannot go above the limit. */
  badUtilities: 30,
  limit: 40,
  /** Utilities are mostly as good as the weaker one of power and water. */
  weakerShare: 0.8,
  /** A shortage hurts more than its size: points = 100 x met ^ short. */
  short: 1.6,
  /** Share of the people who want to work, and how many of them find work in shops and offices without help. */
  workers: 0.5,
  shopJobs: 0.55,
  /** With this share of the workers in work, jobs give no points at all. */
  noJobs: 0.3,
  /** Roads are good in a small town. Traffic takes this many points in the largest cities. */
  roads: 56,
  traffic: 40,
  trafficFrom: 20_000,
  trafficTo: 1_000_000,
  railLink: 10,
  mostRailLinks: 2,
  mostBridges: 3,
  /** Space starts to fall when this share of the area is used, and is gone at the second number. */
  spaceFrom: 0.3,
  spaceTo: 1.4,
  /** Living conditions lose this many points on the way from a full area to the tallest possible city. */
  crowded: 60,
  location: { base: 42, river: 20, coast: 20, forest: 9, hills: 9, border: 45, borderNear: 5, borderFar: 17 },
}

export const PEOPLE = {
  /** All people of a new country live in villages. */
  villages: 2_400_000,
  /** Score of village life. It gets better when many have left, because there is more land for each. */
  villageScore: 30,
  villageBetter: 26,
  /** Births and deaths in one month: (living conditions - even) / 60 x births. */
  even: 40,
  births: 0.005,
  /** People move when another place is at least this much better. */
  gap: 10,
  /** Share that leaves in one month for each point above the gap, and the most that can leave. */
  leave: 0.0005,
  mostLeave: 0.02,
  /** A rail link makes moving this much faster. */
  rail: 1.5,
  /** When every city is below this score, people leave the country: this share in one month for each point. */
  hopeless: 35,
  abroad: 0.001,
  /** New homes in one day: a few, and a share of the city. */
  homes: 40,
  homesShare: 0.006,
  /** The last ones never leave a city. */
  fewest: 300,
}

/** What the player builds once in a city and makes bigger when the city needs more. */
export const SERVICE = {
  /** People that each size can look after. */
  serves: [10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 640_000, 1_280_000],
  cost: [300, 800, 2_200, 6_000, 17_000, 48_000, 135_000, 380_000],
  /** Running cost in one day for each person that it can look after. */
  upkeep: 0.001,
  /** Prices of the kinds, compared with each other. */
  price: { power: 1.2, water: 1, hospital: 1.1, school: 0.9, police: 0.7, cleaning: 0.6, factory: 1.3 },
  /** Wells, lamps with oil and one doctor are enough for this many people. */
  small: { power: 3000, water: 3000, hospital: 2500, school: 2500, police: 2500, cleaning: 2500 },
  /** Money from the goods of a factory in one day, for each person that it can give work. */
  goods: 0.002,
  /** Old saves get services for this many times their people. */
  gift: 1.15,
}

/** Seasons are 90 days: spring, summer, autumn, winter. */
export const WEATHER = {
  seasonDays: 90,
  /** Days between the warning and the bad weather. */
  warning: 10,
  /** Chance in one year, first and last possible day of the year to start, shortest and longest time. */
  drought: { chance: 0.35, from: 95, to: 160, days: [45, 80] },
  heat: { chance: 0.6, from: 92, to: 150, days: [18, 32] },
  rain: { chance: 0.5, from: 182, to: 245, days: [10, 18] },
  /** Water that is left in a drought, away from rivers and beside one. */
  droughtWater: [0.6, 0.78],
  /** Extra power for fans in the heat, and in a normal summer or winter. */
  heatPower: 1.3,
  seasonPower: 1.08,
  /** Points that a flood takes from a city beside a river. */
  floodTransport: 35,
  floodLiving: 15,
  /** Comfort in spring, summer, autumn, winter. */
  plain: [85, 62, 82, 70],
  coast: [84, 78, 80, 78],
  hills: [80, 84, 76, 48],
  /** Points that bad weather takes from comfort. */
  bad: 40,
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
  /** People who find work there. */
  jobs?: number
  /** Points for the transport and for the safety of the city. */
  transport?: number
  safety?: number
  /** Share of extra tax in this city. */
  tax?: number
}

const service = (kind: keyof typeof SERVICE.price): BuildNumbers => ({ cost: Math.round((SERVICE.cost[0] * SERVICE.price[kind]) / 10) * 10, upkeep: 0 })

export const BUILD = {
  power: service('power'),
  water: service('water'),
  hospital: service('hospital'),
  school: service('school'),
  police: service('police'),
  cleaning: service('cleaning'),
  factory: service('factory'),
  rail: { cost: 80, perMetre: 0.1, upkeep: 1 },
  station: { cost: 100, upkeep: 1, jobs: 200, transport: 15 },
  airport: { cost: 1500, upkeep: 12, perPerson: 0.0035, jobs: 2500, transport: 12 },
  port: { cost: 900, upkeep: 8, income: 40, perPerson: 0.001, jobs: 3000, transport: 4 },
  bridge_beam: { cost: 60, perMetre: 1.6, upkeep: 1, transport: 3 },
  bridge_arch: { cost: 80, perMetre: 2.2, upkeep: 1, income: 3, transport: 3 },
  bridge_truss: { cost: 80, perMetre: 2, upkeep: 1.5, income: 2, transport: 3 },
  bridge_cable: { cost: 150, perMetre: 3.4, upkeep: 2, income: 9, transport: 3 },
  bridge_susp: { cost: 180, perMetre: 3.8, upkeep: 2.5, income: 11, transport: 3 },
  parliament: { cost: 800, upkeep: 5, jobs: 1500 },
  office: { cost: 400, upkeep: 3, jobs: 800 },
  bank: { cost: 600, upkeep: 4, jobs: 1200 },
  finance: { cost: 450, upkeep: 3, jobs: 900 },
  revenue: { cost: 350, upkeep: 3, tax: 0.05, jobs: 600 },
  court: { cost: 500, upkeep: 3, safety: 10, jobs: 300 },
  defence: { cost: 600, upkeep: 5, safety: 10, jobs: 1200 },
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
