import { cityCapacity } from './area'
import { CITY, DEMANDS, GOV, MINISTERS, PEOPLE, SERVICE } from './balance'
import { BUILDS, serviceCost, SERVICES, sizeOf, type Service } from './builds'
import { expandCity, expandCost, checkExpand, makeBigger, orderService, type City, type Game } from './game'
import { cityRepairs, hasOffice, landPrice, push, remember, repairCity, statePart, stateOfCity, statesOf, withGov, wornShare } from './gov'
import { stateOf, today } from './growth'
import { favour, giveGrant, grantCost, stanceOf, whyNoGrant } from './ministers'
import { checkPromises } from './parliament'
import { politicsDay } from './politics'
import { warDay } from './war'
import { worldDay } from './world'

/** A letter to the player. Each one comes from something that is really wrong. */
export interface Demand {
  id: number
  kind: 'service' | 'train' | 'farmers' | 'state' | 'tax' | 'prices' | 'repair' | 'space' | 'minister'
  city?: number
  state?: number
  service?: Service
  day: number
}

export interface Letter {
  who: string
  title: string
  text: string
  yes: string
  no: string
  /** What a yes costs at once. */
  cost: number
  /** Why the player cannot say yes now. */
  why: string
}

const ASK: Record<Service, { title: string; text: string }> = {
  hospital: { title: 'Our hospitals are too few', text: 'Sick people wait outside on the street.' },
  school: { title: 'Our children need schools', text: 'There are not enough places in the classrooms.' },
  water: { title: 'We have no clean water', text: 'The taps are dry for half of the day.' },
  power: { title: 'The lights go out every night', text: 'There is not enough power for all of us.' },
  police: { title: 'Our streets are not safe', text: 'People are afraid to go out after dark.' },
  cleaning: { title: 'Our streets are dirty', text: 'Nobody takes the rubbish away.' },
  factory: { title: 'We have no work', text: 'Many of us look for a job every day and find nothing.' },
}

/** The size that a service needs, with a little room, and what it costs to get there. */
export function enough(game: Game, city: City, kind: Service) {
  const need = (kind === 'factory' ? city.population : stateOf(game, city).needs[kind]) * 1.3
  const built = city.placed.find((p) => p.kind === kind)
  const from = built ? sizeOf(built) : 0
  let [size, cost] = [from, 0]
  while (size < SERVICE.serves.length && (size === from || SERVICE.serves[size - 1] < need)) cost += serviceCost(kind, ++size)
  return { from, size, cost: Math.round(cost * statePart(game, kind)) }
}

export function letterOf(game: Game, d: Demand): Letter {
  const city = game.cities.find((c) => c.id === d.city)
  const name = city?.name ?? ''
  switch (d.kind) {
    case 'minister': {
      const n = d.state!
      const m = game.gov.ministers[n]
      const state = statesOf(game.gov)[n].name
      const cost = grantCost(game, n)
      const why = whyNoGrant(game, n)
      return { who: `${m.name}, chief minister of ${state}`, title: `${state} gets nothing from you`, text: stanceOf(m) === 'enemy' ? 'We send you our taxes, and you forget us. My people ask me why we still pay.' : 'Our roads and our offices need money. I would like to say something good about you.', yes: `Money for the state of ${state}.`, no: 'They speak against you, and some of the tax does not reach you.', cost, why: cost > game.money ? '' : why }
    }
    case 'service': {
      const kind = d.service!
      const { from, size, cost } = enough(game, city!, kind)
      const thing = BUILDS[kind].name.toLowerCase()
      const no = kind === 'hospital' ? 'More people die for some months.' : 'People there are angry for half a year.'
      return { who: `People of ${name}`, ...ASK[kind], yes: size === from ? 'It has its largest size already.' : from ? `Make the ${thing} bigger, to size ${size}.` : `Build a ${thing}${size > 1 ? ` of size ${size}` : ''}.`, no, cost, why: size === from ? 'It cannot get any bigger.' : '' }
    }
    case 'train':
      return { who: `People of ${name}`, title: 'Our town has no train', text: 'Other cities have the railway. We still walk.', yes: `You promise a railway to ${name} within ${GOV.promiseDays} days. You pay when you build it.`, no: `They vote for the opposition. You lose ${DEMANDS.lostSeats} seats.`, cost: 0, why: '' }
    case 'farmers':
      return { who: 'Farmers of all villages', title: 'We want higher prices for our food', text: 'Our young people leave for the city, because a farm brings too little money.', yes: 'Farmers are happy, but food costs more in the cities for some months.', no: `Farmers block the roads for ${DEMANDS.roads.days} days.`, cost: 0, why: '' }
    case 'state':
      return { who: `People of ${name}`, title: 'We want our own state', text: `${statesOf(game.gov)[stateOfCity(game.gov, city!)].name} is ruled from far away. We want to decide for ourselves.`, yes: 'You bring a bill to parliament. Other cities may ask for the same.', no: `Protests. Much of the work in ${name} stands still for ${DEMANDS.strike.days} days.`, cost: 0, why: hasOffice(game, 'parliament') ? '' : 'You need a parliament for this.' }
    case 'tax':
      return { who: 'Shop owners and workers', title: 'Taxes are too high', text: `We pay ${game.gov.tax}% now. Nothing is left at the end of the month.`, yes: `The tax goes down to ${game.gov.tax - 2}%.`, no: 'People everywhere are angry for half a year.', cost: 0, why: '' }
    case 'prices':
      return { who: 'Families in all cities', title: 'Everything gets more expensive', text: `Prices go up by ${Math.round(game.gov.inflation)}% a year. Bread costs more every month.`, yes: 'The bank raises its rate by 2%. Prices calm down, but growth is slower.', no: 'People everywhere are angry for half a year.', cost: 0, why: game.gov.interest >= GOV.interest.most ? 'The rate is as high as it can be.' : '' }
    case 'repair': {
      const cost = cityRepairs(city!)
      return { who: `People of ${name}`, title: 'Our buildings fall apart', text: 'Roofs leak and machines stop. Nobody has repaired anything for years.', yes: `Repair everything in ${name}.`, no: 'People there are angry, and the buildings work badly.', cost, why: '' }
    }
    case 'space': {
      const cost = expandCost(city!, landPrice(game)) ?? 0
      return { who: `People of ${name}`, title: 'We live too close together', text: 'Three families share one flat. There is no land left for homes.', yes: `New land for ${name}.`, no: 'People there are angry for half a year.', cost, why: checkExpand(game, city!.id).ok ? '' : 'There is no free land around this city.' }
    }
  }
}

const keyOf = (d: Pick<Demand, 'kind' | 'city' | 'service' | 'state'>) => `${d.kind}:${d.city ?? d.state ?? ''}:${d.service ?? ''}`

/** Is the reason for a letter still there? */
function real(game: Game, d: Demand) {
  const city = game.cities.find((c) => c.id === d.city)
  const { gov } = game
  switch (d.kind) {
    case 'service':
      return !!city && stateOf(game, city).met[d.service!] < 0.97
    case 'train':
      return !!city && !game.railways.some((r) => r.a === city.id || r.b === city.id)
    case 'state':
      return !!city && !gov.states.some((s) => s.city === city.id)
    case 'tax':
      return gov.tax > GOV.tax.normal
    case 'prices':
      return gov.inflation > 6
    case 'minister':
      return !!gov.ministers[d.state!] && gov.ministers[d.state!].support < MINISTERS.friend && (gov.ministers[d.state!].paid ?? -1) < d.day
    case 'repair':
      return !!city && wornShare(city) > 0.2
    case 'space':
      return !!city && city.population > cityCapacity(city.radius) * 0.95 && city.radius < CITY.maxRadius
    default:
      return true
  }
}

type Wish = Omit<Demand, 'id' | 'day'> & { points: number }

/** Everything that people could write about today, with how bad it is. */
export function wishes(game: Game): Wish[] {
  const { gov, cities } = game
  const list: Wish[] = []
  const { states } = today(game)
  // One city does not ask for many services at once.
  const busy = (id: number) => gov.demands.some((d) => d.kind === 'service' && d.city === id) || SERVICES.some((k) => game.day - (gov.asked[keyOf({ kind: 'service', city: id, service: k })] ?? -9999) < DEMANDS.city)
  cities.forEach((c, n) => {
    const s = states[n]
    for (const kind of Object.keys(s.met) as Service[]) {
      if (busy(c.id)) break
      if (s.met[kind] < DEMANDS.met && enough(game, c, kind).cost > 0) list.push({ kind: 'service', city: c.id, service: kind, points: (1 - s.met[kind]) * 40 * (kind === 'factory' ? 0.8 : 1) })
    }
    const joined = game.railways.some((r) => r.a === c.id || r.b === c.id)
    if (!joined && cities.length > 1 && c.population > DEMANDS.trainPeople && !gov.promises.some((p) => p.kind === 'train' && p.city === c.id)) list.push({ kind: 'train', city: c.id, points: 9 })
    if (wornShare(c) > 0.5) list.push({ kind: 'repair', city: c.id, points: wornShare(c) * 22 })
    if (c.population > cityCapacity(c.radius) * 1.05 && c.radius < CITY.maxRadius && checkExpand(game, c.id).ok) list.push({ kind: 'space', city: c.id, points: 8 })
    const state = stateOfCity(gov, c)
    const others = cities.filter((o) => o !== c && stateOfCity(gov, o) === state && o.population > c.population)
    const far = Math.min(...cities.filter((o) => o.capital).map((o) => Math.hypot(o.x - c.x, o.z - c.z)))
    if (!c.capital && gov.wish === null && c.population > DEMANDS.statePeople && !gov.states.some((o) => o.city === c.id) && (others.length || (far > 9 && gov.moods[state] < 62))) list.push({ kind: 'state', city: c.id, points: 7 })
  })
  // Only from states where the player has a city.
  gov.ministers.forEach((m, n) => {
    if (m.support < MINISTERS.letter.below && !whyNoGrant({ ...game, money: Infinity }, n) && cities.some((c) => stateOfCity(gov, c) === n)) list.push({ kind: 'minister', state: n, points: 5 + (MINISTERS.letter.below - m.support) * 0.2 })
  })
  if (gov.tax >= GOV.tax.normal + 2) list.push({ kind: 'tax', points: (gov.tax - GOV.tax.normal) * 3 })
  if (gov.inflation > GOV.inflation.limit - 2) list.push({ kind: 'prices', points: gov.inflation * 1.4 })
  if (game.villages < PEOPLE.villages * 0.9 && cities.length) list.push({ kind: 'farmers', points: 6 + (1 - game.villages / PEOPLE.villages) * 8 })
  const wait = game.gov.states.length ? DEMANDS.again * 0.6 : DEMANDS.again
  return list
    .filter((w) => !gov.demands.some((d) => keyOf(d) === keyOf(w)) && game.day - (gov.asked[keyOf(w)] ?? -9999) > (w.kind === 'state' ? wait * 1.5 : wait))
    .sort((a, b) => b.points - a.points)
}

const drop = (game: Game, d: Demand): Game => withGov(game, { demands: game.gov.demands.filter((o) => o.id !== d.id), asked: { ...game.gov.asked, [keyOf(d)]: Math.floor(game.day) } })
const feel = (game: Game, d: Demand, points: number): Game => {
  const city = game.cities.find((c) => c.id === d.city)
  return push(game, { what: 'mood', points, until: game.day + DEMANDS.moodDays, state: city ? stateOfCity(game.gov, city) : d.state })
}

/** Say yes or no to a letter. Null when a yes is not possible. */
export function answer(game: Game, id: number, yes: boolean): Game | null {
  const d = game.gov.demands.find((o) => o.id === id)
  if (!d) return null
  const letter = letterOf(game, d)
  const city = game.cities.find((c) => c.id === d.city)
  const said = `${letter.who}: "${letter.title}."`
  if (!yes && d.kind === 'minister') return remember(favour(push(drop(game, d), { what: 'mood', points: MINISTERS.letter.mood, until: game.day + DEMANDS.moodDays, state: d.state }), d.state!, MINISTERS.letter.no), `${said} You said no.`, false)
  if (!yes) {
    let now = remember(feel(drop(game, d), d, d.kind === 'farmers' ? DEMANDS.no / 2 : DEMANDS.no), `${said} You said no.`, false)
    if (d.kind === 'service' && d.service === 'hospital') now = push(now, { what: 'living', points: -DEMANDS.sick.living, until: game.day + DEMANDS.sick.days, city: d.city })
    if (d.kind === 'farmers') now = push(now, { what: 'roads', points: DEMANDS.roads.transport, until: game.day + DEMANDS.roads.days })
    if (d.kind === 'state') now = push(now, { what: 'work', points: DEMANDS.strike.work, until: game.day + DEMANDS.strike.days, city: d.city })
    if (d.kind === 'train') now = withGov(now, { seats: Math.max(GOV.leastOwn, now.gov.seats - DEMANDS.lostSeats) })
    return now
  }
  if (letter.why || letter.cost > game.money) return null
  let now: Game | null = game
  if (d.kind === 'minister') return drop(giveGrant(game, d.state!) ?? game, d)
  if (d.kind === 'service') {
    const { from, size } = enough(game, city!, d.service!)
    for (let n = from; n < size && now; n++) now = n ? makeBigger(now, d.city!, d.service!) : orderService(now, d.city!, d.service!)
  } else if (d.kind === 'repair') now = repairCity(game, d.city!)
  else if (d.kind === 'space') now = expandCity(game, d.city!)
  else if (d.kind === 'tax') now = withGov(game, { tax: Math.max(GOV.tax.least, game.gov.tax - 2) })
  else if (d.kind === 'prices') now = withGov(game, { interest: Math.min(GOV.interest.most, game.gov.interest + 2) })
  else if (d.kind === 'farmers') now = push(game, { what: 'prices', points: DEMANDS.prices.points, until: game.day + DEMANDS.prices.days })
  else if (d.kind === 'train') now = withGov(game, { promises: [...game.gov.promises, { kind: 'train', city: d.city, text: `Bring the railway to ${city!.name}`, since: Math.floor(game.day), by: Math.floor(game.day) + GOV.promiseDays }] })
  else if (d.kind === 'state') now = withGov(game, { wish: d.city!, promises: [...game.gov.promises, { kind: 'state', city: d.city, text: `A state of their own for ${city!.name}`, since: Math.floor(game.day), by: Math.floor(game.day) + GOV.promiseDays }] })
  if (!now) return null
  return remember(feel(drop(now, d), d, d.kind === 'train' || d.kind === 'state' ? DEMANDS.yes / 2 : DEMANDS.yes), `${said} You said yes.`, true)
}

/** Letters come and go once a day, only while the player is here. */
export function listen(game: Game): Game {
  if (!game.cities.length) return game
  // Elections, neighbours and wars only move while somebody plays.
  let now = warDay(worldDay(politicsDay(checkPromises(game))))
  if (now.gov.wish !== null && !now.gov.promises.some((p) => p.kind === 'state' && p.city === now.gov.wish)) now = withGov(now, { wish: null })
  for (const d of now.gov.demands) {
    if (!real(now, d)) {
      const { who, title } = letterOf(now, d)
      now = remember(push(withGov(now, { demands: now.gov.demands.filter((o) => o !== d) }), { what: 'mood', points: DEMANDS.yes / 2, until: now.day + DEMANDS.moodDays }), `${who}: "${title}." It is solved.`, true)
    } else if (now.day - d.day > DEMANDS.wait) now = answer(now, d.id, false) ?? now
  }
  const quiet = now.gov.laws.some((l) => l.id === 'silence') ? 2 : 1
  if (now.gov.demands.length >= DEMANDS.most || now.day - now.gov.lastLetter < DEMANDS.every * quiet) return now
  // Not the same kind of letter twice in a row, when there is something else to say.
  const list = wishes(now)
  const next = list.find((w) => !now.gov.demands.some((d) => d.kind === w.kind && d.service === w.service)) ?? list[0]
  if (!next) return now
  const { points, ...wish } = next
  return { ...withGov(now, { demands: [...now.gov.demands, { ...wish, id: now.nextId, day: Math.floor(now.day) }], lastLetter: Math.floor(now.day) }), nextId: now.nextId + 1 }
}
