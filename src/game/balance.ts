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

/** Farms, mines and oil wells on the country map. They have four sizes. */
export const WORKS = {
  /** People that a farm feeds on normal land. For mines: people in factories that they give work to. */
  gives: [40_000, 100_000, 250_000, 600_000],
  cost: { farm: [400, 1_100, 3_000, 8_000], coal: [900, 2_400, 6_500, 18_000], iron: [900, 2_400, 6_500, 18_000], oil: [1_400, 3_600, 9_500, 26_000] },
  /** Running cost in one day for each of these people. */
  upkeep: { farm: 0.0007, coal: 0.0005, iron: 0.0005, oil: 0.0006 },
  /** Each person in a village grows food for this many people in a city. */
  villageFood: 0.35,
  /** Price of food for one person in one day, bought abroad and sold abroad. */
  buyFood: 0.005,
  sellFood: 0.0008,
  /** Money in one day for coal, iron and oil that your own factories do not need, for each of these people. */
  sellGoods: 0.001,
  /** Factories earn this share without own coal, iron and oil, and this much more with all of it. */
  poorGoods: 0.7,
  richGoods: 0.8,
  /** How good the land is for a farm, at least and at most. */
  land: [0.5, 1.4],
  /** Free land to leave around a farm or mine, and from a mine to its coal, iron or oil. */
  gap: 1.3,
  near: 1.6,
}

/** Buildings wear out. Repairs make them new again. */
export const WEAR = {
  /** Days until a new building is worn out. */
  days: 1080,
  /** Up to this share nobody feels it. A worn out building does this much of its work. */
  fine: 0.25,
  worst: 0.4,
  /** Repairing a worn out building costs this share of its price. */
  price: 0.35,
}

/** Running the country. */
export const GOV = {
  /** Percent of the income. Each percent above normal makes people this much less happy. */
  tax: { normal: 10, least: 4, most: 25, mood: 2.2, fair: 18 },
  /** Percent a year. business: change of all taxes for each percent. prices: change of inflation. homes: change of building speed. */
  interest: { normal: 6, least: 1, most: 14, business: 0.012, prices: 0.8, homes: 0.05 },
  /** Percent a year. It moves this share of the way in one day. Above the limit people protest. */
  inflation: { normal: 3, drift: 0.012, most: 60, limit: 10, mood: 1.6, costs: 0.012, food: 5 },
  /** Printing money brings the income of this many days, and pushes prices up for months. */
  print: { days: 45, least: 1000, prices: 7, fade: 0.993, mood: 7, moodDays: 120 },
  /** The country can borrow the income of this many days. The bank takes this much more than its own rate. */
  loan: { days: 120, least: 3000, extra: 3 },
  /** Share of the money earned that the yearly budget spends, and what each percent above or below a quarter changes. */
  budget: { share: 0.08, even: 25, base: 3, living: 0.2, transport: 0.2, tax: 0.004, mood: 3 },
  /** Schools make workers better. It takes this many days, and brings this much more tax. */
  skill: { days: 1080, tax: 0.15 },
  mood: { base: 52, score: 0.5, village: 48, drift: 0.04 },
  /** People protest below this happiness. Protests take transport points and work. */
  protest: { happy: 25, transport: 15, work: 0.08 },
  army: { start: 1000, leave: 25, days: 240, cost: 0.03, power: [40_000, 12_000, 9_000, 18_000], tension: [45, 15, 8, 30], drift: 0.02 },
  /** Members of parliament, and how many are in the player's party at the start. */
  seats: 100,
  own: 54,
  leastOwn: 30,
  vote: { own: 0.8, other: 0.1, happy: 0.006, popularOwn: 0.15, popularOther: 0.2, softOwn: 0.06, softOther: 0.16, promiseOwn: 0.03, promiseOther: 0.22 },
  /** A bill that was made softer does this share of its work. */
  soft: 0.6,
  failMood: 5,
  promiseDays: 180,
}

export interface LawNumbers {
  /** From -1, nobody likes it, to 1, everybody likes it. */
  popular: number
  /** The Supreme court blocks it. */
  unfair?: boolean
  /** Money in one day for each person in a city. */
  person?: number
  mood?: number
  living?: number
  transport?: number
  /** Shares: faster schools, more goods, more homes, more food, more tax, more soldiers. */
  skill?: number
  goods?: number
  homes?: number
  food?: number
  tax?: number
  army?: number
  /** Percent of inflation. */
  prices?: number
  /** Share off the price of new land for a city. */
  land?: number
}
export const LAWS = {
  meals: { popular: 0.5, person: 0.0012, living: 2, mood: 4, skill: 0.5 },
  hours: { popular: 0.5, tax: -0.05, mood: 6 },
  homes: { popular: 0.4, person: 0.0008, homes: 0.3, mood: 2 },
  buses: { popular: 0.3, person: 0.0012, transport: 8, mood: 1 },
  rivers: { popular: 0.2, goods: -0.15, living: 4, mood: 2 },
  farmers: { popular: 0.15, food: 0.2, prices: 1, mood: 2 },
  troops: { popular: -0.3, army: 0.5, mood: -2 },
  silence: { popular: -0.5, mood: -8, unfair: true },
  land: { popular: -0.6, land: 0.5, mood: -8, unfair: true },
} satisfies Record<string, LawNumbers>

/** What people ask for. */
export const DEMANDS = {
  most: 3,
  /** Days between two letters, days until a letter counts as refused, and days until the same people ask again. */
  every: 30,
  /** Days before the same city asks for another service. */
  city: 60,
  wait: 90,
  again: 240,
  /** People ask for a service when less than this share of the need is met. */
  met: 0.85,
  yes: 9,
  no: -10,
  moodDays: 180,
  /** After a no. */
  sick: { living: 10, days: 120 },
  roads: { transport: 25, days: 20 },
  strike: { work: 0.2, days: 60 },
  prices: { points: 1.5, days: 240 },
  lostSeats: 2,
  trainPeople: 8000,
  statePeople: 50_000,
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

/** Localities: the parts of a city, each with its own score. */
export const LOCAL = {
  /** What a building near by does to the score, and how far in metres. */
  effects: {
    station: { score: 14, reach: 650, text: 'The station is near.' },
    hospital: { score: 7, reach: 650, text: 'The hospital is near.' },
    school: { score: 6, reach: 600, text: 'The school is near.' },
    police: { score: 4, reach: 600, text: 'The police are near.' },
    parliament: { score: 5, reach: 500, text: 'Parliament is near.' },
    power: { score: -14, reach: 450, text: 'Smoke of the power station.' },
    factory: { score: -11, reach: 400, text: 'The factory is loud.' },
    cleaning: { score: -7, reach: 300, text: 'Smell of the cleaning depot.' },
    army: { score: -5, reach: 400, text: 'The army base is loud.' },
    airport: { score: -9, reach: 850, text: 'Planes are loud.' },
  } as Record<string, { score: number; reach: number; text: string }>,
  park: 5,
  water: 5,
  waterReach: 260,
  middle: 8,
  edge: 5,
  /** From this many people on, a hospital that is far away counts. */
  farFrom: 5000,
  /** New houses come nearer to these. Share of the distance. */
  draws: { station: 0.4, hospital: 0.18, school: 0.18 } as Record<string, number>,
  drawsReach: 750,
  /** Building sites show what a city with this share of more people would have. */
  steps: [0.012, 0.026, 0.045],
  /** The most building sites that are shown at one time. */
  sites: { low: 5, medium: 9, high: 12 },
  /** No more than this share of the houses stands empty. */
  mostEmpty: 0.6,
}

/** What the country map shows. */
export const MAP = {
  /** The most lines of moving people at one time. */
  flows: 10,
  /** People a month, so that a line is drawn. */
  fewestMoving: 5,
}

/** Bridges. No two of them may look the same. */
export const BRIDGE = {
  /** So many designs to pick from. */
  designs: 3,
  /** So many of the seven features must be different from every other bridge. */
  different: 3,
  /** So many seeds are tried for a new design. */
  tries: 4000,
  /** Letters in a name. */
  name: 26,
  /** Lengths in metres that suit each type. */
  types: {
    beam: { best: [0, 110] },
    arch: { best: [40, 165] },
    truss: { best: [60, 175] },
    cable: { best: [110, 400] },
    susp: { best: [140, 900] },
  },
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

/** Each size of an army base: how many soldiers it trains, its price and what it costs in a day. */
export const ARMY_BASE = {
  soldiers: [6000, 10_000, 15_000, 22_000],
  cost: [1200, 1500, 2500, 4000],
  upkeep: [6, 11, 17, 25],
  safety: [5, 6, 7, 8],
}

export const BUILD = {
  power: service('power'),
  water: service('water'),
  hospital: service('hospital'),
  school: service('school'),
  police: service('police'),
  cleaning: service('cleaning'),
  factory: service('factory'),
  army: { cost: ARMY_BASE.cost[0], upkeep: ARMY_BASE.upkeep[0], jobs: 1500, safety: ARMY_BASE.safety[0] },
  rail: { cost: 80, perMetre: 0.1, upkeep: 1 },
  // Their other levels stand under STATION and AIRPORT.
  station: { cost: 100, upkeep: 1, jobs: 200, transport: 15 },
  airport: { cost: 800, upkeep: 7, perPerson: 0.0025, jobs: 1500, transport: 9 },
  port: { cost: 900, upkeep: 8, income: 40, perPerson: 0.001, jobs: 3000, transport: 4 },
  rail_bridge: { cost: 200, perMetre: 3, upkeep: 2 },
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

/** Trains that the player sends over the lines. */
export const TIMETABLE = {
  /** Hours between two trains that the player can choose, and what a new line starts with. */
  every: [1, 2, 3, 6, 12],
  normal: 2,
  /** Share of the passengers = few + each x trains in one day, and never more than most. */
  few: 0.7,
  each: 0.025,
  most: 1.25,
  /** Share of people who travel through a city when they do not have to change trains, and what they pay for each line. */
  through: 0.5,
  throughTicket: 0.8,
  /** Price of one train on one map unit. */
  run: 0.04,
  /** Most cities on one route, and most ways to choose from. */
  stops: 6,
  ways: 4,
}

/** What each level of a station has. Each platform is for one railway line. draw: how many more passengers come. beyond: metres of ground on the other side of the tracks. */
export const STATION = {
  levels: [
    { platforms: 2, cost: 100, days: 0, draw: 1, upkeep: 1, transport: 15, jobs: 200, beyond: 22 },
    { platforms: 3, cost: 300, days: 20, draw: 1.1, upkeep: 3, transport: 18, jobs: 350, beyond: 31 },
    { platforms: 4, cost: 700, days: 40, draw: 1.22, upkeep: 8, transport: 22, jobs: 700, beyond: 41 },
    { platforms: 6, cost: 1500, days: 60, draw: 1.4, upkeep: 18, transport: 27, jobs: 1400, beyond: 60 },
  ],
}

/** What each level of an airport has. behind and right: metres of ground for the second runway and the second terminal. */
export const AIRPORT = {
  levels: [
    { gates: 2, cost: 800, days: 0, flights: 8, perPerson: 0.0025, income: 0, upkeep: 7, transport: 9, jobs: 1500, behind: 0, right: 0 },
    { gates: 4, cost: 1500, days: 30, flights: 18, perPerson: 0.0035, income: 0, upkeep: 12, transport: 12, jobs: 2500, behind: 0, right: 0 },
    { gates: 8, cost: 3000, days: 60, flights: 40, perPerson: 0.005, income: 0, upkeep: 26, transport: 16, jobs: 4500, behind: 62, right: 0 },
    { gates: 12, cost: 6000, days: 90, flights: 72, perPerson: 0.007, income: 60, upkeep: 52, transport: 20, jobs: 8000, behind: 62, right: 165 },
  ],
  /** What one passenger leaves in the city. */
  ticket: 0.4,
}

export const UPGRADE = {
  /** A station or airport earns this much less while people build there. */
  less: 0.3,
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
  /** Inside a station: minutes between two trains at one platform, metres of track that can be seen, and minutes in one second. */
  apart: 64,
  sight: 240,
  clock: 1,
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

/** The three ways to rule. services: price of hospitals and schools. army: price of soldiers. */
export const RULES = {
  democracy: { mood: 4, tax: 0.05, goods: 0, services: 1, army: 1 },
  socialist: { mood: 2, tax: 0, goods: -0.15, services: 0.7, army: 1 },
  dictator: { mood: -9, tax: -0.03, goods: 0.05, services: 1, army: 0.55 },
}
export const POLITICS = {
  /** Days between two elections, days of speeches before one, and days until people vote again after a lost one. */
  every: 1440,
  campaign: 30,
  again: 90,
  speeches: 5,
  /** Share of the votes in a state: at a happiness of 50, for each point more, and what a speech and a broken promise change. */
  share: 0.5,
  mood: 0.009,
  speech: 0.05,
  promise: 0.075,
  record: 0.0025,
  broken: 0.035,
  least: 0.15,
  most: 0.85,
  win: 51,
  coalition: 40,
  helpers: 14,
  /** Below this happiness anger grows under a dictator. After this many days people take the parliament. */
  revolt: { happy: 34, days: 60, money: 0.2, seats: 34 },
  seize: { mood: -16, days: 360, trust: 14 },
}

/** Chief ministers of the states. */
export const MINISTERS = {
  start: { own: 64, other: 44 },
  /** Support from which they help, and below which they fight the player. */
  friend: 60,
  enemy: 40,
  /** Support follows the happiness of the state above or below this one. */
  mood: 50,
  follows: 1,
  party: 12,
  broken: 4,
  /** Share of the way in one day, and how fast favours are forgotten. */
  drift: 0.02,
  forget: 0.994,
  mostFavour: 32,
  /** Share of the tax and goods that a friend gives more, and an enemy holds back. */
  gives: 0.03,
  holds: 0.05,
  /** When all of them agree, this share of the members changes sides. */
  votes: { own: 0.05, other: 0.1 },
  grant: { least: 1000, person: 0.2, again: 90, favour: 18, mood: 4, days: 150 },
  promise: 7,
  kept: 14,
  notKept: -18,
  /** Sending one home. The court allows it only below this happiness. */
  dismiss: { after: 180, court: 45, mood: 9, days: 180, others: 7 },
  /** They write a letter below this support. */
  letter: { below: 42, no: -12, mood: -4 },
}

/** The river that comes from Sangistan and goes on to Zarkhez. */
export const RIVER = {
  name: 'Darya-e-Sitara',
  dam: { days: 150, takes: 0.6, small: 0.25, from: 240 },
  /** Farms up to this far from the river live from it. A dry river takes this share of their food. */
  reach: 6,
  hurts: 0.7,
  /** Share of their food that farms lose when the player lets more water through to Zarkhez. */
  shared: 0.15,
  /** Price for one year of water. A leader who trusts the player this much asks for nothing. */
  price: 4000,
  free: 62,
  days: 360,
}

/** In the order of COUNTRIES, without the player's. */
export const WORLD = {
  trust: [30, 55, 60, 50],
  /** Prices of this section are for a country with this many people in its cities. They grow with it. */
  people: 30_000,
  /** How much money each country moves, compared with the others. */
  rich: [0.6, 1.4, 0.7, 1],
  /** The bigger army of each neighbour grows by this share in a year. */
  growth: 0.02,
  trade: { person: 0.0021, most: 900, trust: 34, up: 6 },
  loan: { days: 360, share: 40, least: 4000, trust: 48, more: 1.1 },
  ally: { trust: 68, tension: 30 },
  gift: 4000,
  help: 5000,
  /** Days before the same talk works again with one leader. */
  again: 20,
  visit: { days: 8, cost: 2500, trust: 13, tension: -9 },
  /** Tension goes to a level of its own: these are its parts. */
  tension: { trust: 0.45, trade: -8, ally: -22, sanction: 14, port: 14, war: 95, guard: 16 },
  /** War is only likely above this tension. */
  danger: 80,
  guards: 1500,
  events: { every: 40, wait: 25, most: 2, weak: 4 },
  council: { every: 150, yes: 0.5 },
  /** Money in one day from the disputed port. */
  port: { x: 24.2, z: 7.6, name: 'Bandar-e-Noor', money: 260, price: 45_000 },
  respect: 55,
  truce: 540,
}

export const WAR = {
  /** Map units in one day. */
  speed: 1.7,
  rail: 1.35,
  /** Share of the other army that falls in one day of fighting. */
  fight: 0.07,
  near: 1.5,
  /** An army runs away below this share of its full size. */
  broken: 0.16,
  /** On own ground soldiers fight better. */
  home: 1.25,
  army: { men: 6000, most: 4, least: 400, heal: 0.03 },
  /** Damage of a full army to a guarded place in one day, in percent. */
  siege: 8,
  guards: { capital: 0.4, base: 0.12, airport: 0.09, port: 0.09, railway: 0.05 },
  /** What a country loses when one of these falls. */
  hp: { capital: 58, base: 12, airport: 10, port: 11, railway: 8, army: 7 },
  repair: 60,
  heal: { peace: 0.14, war: 0.03 },
  planes: { cost: 900, days: 9, damage: 26, reach: 62 },
  looted: 0.18,
  /** Money that a beaten country can pay. */
  pay: [18_000, 46_000, 16_000, 30_000],
  land: { calm: 24, tax: 0.011, rebel: 8, help: { cost: 6000, calm: 16 }, home: 0.6 },
}
