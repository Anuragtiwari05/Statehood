import { WAR, WORLD } from './balance'
import { push, remember, totalMoney, withGov } from './gov'
import type { Game } from './game'
import { COUNTRIES } from './countries'
import { NEIGHBOUR_TOWNS } from './land'
import { atWar, countryName, free, nation, respect, tense, trust, withNation, withWorld, worth, type Army } from './nations'
import { clamp, hash } from './noise'
import { makePath, pointAt } from './path'

export type SiteKind = 'capital' | 'base' | 'airport' | 'port' | 'railway'
/** A place that an army can take. */
export interface Site {
  id: string
  owner: number
  kind: SiteKind
  name: string
  x: number
  z: number
  /** What is left of it, in percent. */
  hp: number
  /** It works again on this day. */
  until: number
}
const SITE_NAMES: Record<SiteKind, string> = { capital: 'Capital', base: 'Army base', airport: 'Airport', port: 'Port', railway: 'Railway' }
export const SITE_LOSS: Record<SiteKind, string> = { capital: 'the biggest loss of all', base: 'new units come slower', airport: 'no planes until it is repaired', port: 'less money', railway: 'less money, and armies walk slower' }

/** Places in the four other countries. Sangistan and Sabzwadi have no sea. */
const PLACES: [number, SiteKind, number, number][] = [
  [1, 'base', -3, -31], [1, 'airport', -26, -37], [1, 'railway', 1, -41],
  [2, 'base', 36, -13], [2, 'airport', 54, -15], [2, 'railway', 43, -14], [2, 'port', 33.5, 12.7],
  [3, 'base', -36, -7], [3, 'airport', -57, 9], [3, 'railway', -44, 12],
  [4, 'base', -12, 30], [4, 'airport', -27, 45], [4, 'railway', -4, 37], [4, 'port', 29, 41],
]

/** Everything that can be attacked. */
export function sitesOf(game: Pick<Game, 'cities' | 'railways' | 'world'>, owner: number): Site[] {
  const site = (id: string, kind: SiteKind, name: string, x: number, z: number): Site => ({ id, owner, kind, name, x, z, hp: game.world.hurt[id]?.hp ?? 100, until: game.world.hurt[id]?.until ?? 0 })
  if (owner) {
    const town = NEIGHBOUR_TOWNS.find((t) => t.country === owner && t.capital)!
    return [site(`${owner}:capital`, 'capital', town.name, town.x, town.z), ...PLACES.filter((p) => p[0] === owner).map(([, kind, x, z]) => site(`${owner}:${kind}`, kind, `${SITE_NAMES[kind]} of ${COUNTRIES[owner].name}`, x, z))]
  }
  const list: Site[] = []
  for (const c of game.cities) {
    if (c.capital) list.push(site(`0:${c.id}:capital`, 'capital', c.name, c.x, c.z))
    const kinds: [string, SiteKind, number, number][] = [['army', 'base', -0.5, 0.75], ['airport', 'airport', 0.8, -0.5], ['port', 'port', 0.6, 0.7]]
    for (const [built, kind, dx, dz] of kinds) if (c.placed.some((p) => p.kind === built)) list.push(site(`0:${c.id}:${kind}`, kind, `${SITE_NAMES[kind]} of ${c.name}`, c.x + dx * c.radius, c.z + dz * c.radius))
  }
  for (const r of game.railways) {
    const middle = r.points[Math.floor(r.points.length / 2)]
    list.push(site(`0:r${r.id}:railway`, 'railway', 'Railway', middle[0], middle[1] - 0.9))
  }
  if (game.world.port === 0) list.push(site('noor', 'port', WORLD.port.name, WORLD.port.x, WORLD.port.z))
  return list
}
export const siteAt = (game: Pick<Game, 'cities' | 'railways' | 'world'>, id: string) => [0, 1, 2, 3, 4].flatMap((n) => sitesOf(game, n)).find((s) => s.id === id)
export const enemies = (game: Pick<Game, 'world'>) => [1, 2, 3, 4].filter((n) => nation(game, n).war !== null)
/** Soldiers that are not in an army. They guard the country. */
export const reserves = (game: Game, owner = 0) => Math.max(0, (owner ? nation(game, owner).soldiers : game.gov.soldiers) - game.world.armies.filter((a) => a.owner === owner).reduce((sum, a) => sum + a.men, 0))
const changeMen = (game: Game, owner: number, men: number): Game => (owner ? withNation(game, owner, { soldiers: Math.max(0, nation(game, owner).soldiers + men) }) : withGov(game, { soldiers: Math.max(0, game.gov.soldiers + men) }))

/** Where new armies meet. */
const camp = (game: Game, owner: number) => {
  const all = sitesOf(game, owner)
  return all.find((s) => s.kind === 'base' && s.hp > 0) ?? all.find((s) => s.kind === 'capital')
}
export function whyNoArmy(game: Game) {
  const own = game.world.armies.filter((a) => a.owner === 0)
  if (own.length >= WAR.army.most) return `You have ${WAR.army.most} armies already.`
  if (reserves(game) < WAR.army.least) return `An army needs at least ${WAR.army.least} soldiers who are free.`
  return ''
}
export function raiseArmy(game: Game, owner = 0): Game | null {
  if (!owner && whyNoArmy(game)) return null
  const at = camp(game, owner)
  const spare = reserves(game, owner)
  if (!at || spare < WAR.army.least) return null
  // Somebody has to stay and guard the country.
  const men = Math.floor(Math.min(WAR.army.men * (owner === 1 ? 1.4 : 1), spare > WAR.army.men * 1.6 ? spare * 0.6 : spare * 0.75))
  const near = game.world.armies.filter((a) => a.owner === owner).length
  const angle = near * 2.1 + 0.6
  const army: Army = { id: game.nextId, owner, men, full: men, x: at.x + Math.cos(angle) * 2.4, z: at.z + Math.sin(angle) * 1.7, target: null }
  return { ...withWorld(game, { armies: [...game.world.armies, army] }), nextId: game.nextId + 1 }
}
export const sendArmy = (game: Game, id: number, target: string | null): Game => withWorld(game, { armies: game.world.armies.map((a) => (a.id === id ? { ...a, target } : a)) })
export const endArmy = (game: Game, id: number): Game => withWorld(game, { armies: game.world.armies.filter((a) => a.id !== id) })

/** Begin a war. They ask for it, or the player does. */
export function declare(game: Game, n: number, theirs = false): Game {
  const o = nation(game, n)
  if (o.war !== null || o.fallen !== null) return game
  let now = withNation(game, n, { war: Math.floor(game.day), deal: false, ally: false, loan: theirs ? null : o.loan })
  now = trust(tense(now, n, 60), n, -40, theirs ? 'We had to fight you.' : 'You started a war with us.')
  now = withWorld(now, { news: now.world.news.filter((e) => e.from !== n || e.kind === 'debt'), trip: now.world.trip?.to === n ? null : now.world.trip })
  if (!theirs) {
    // Nobody likes a country that attacks over nothing.
    const small = game.gov.tension[n - 1] < WORLD.danger
    now = respect(now, small ? -26 : -9)
    if (small) {
      for (const m of free(now)) {
        if (m === n) continue
        const had = nation(now, m).deal
        now = tense(trust(withNation(now, m, { deal: had && nation(now, m).trust > 74 }), m, -15, `You attacked ${COUNTRIES[n].name} over nothing.`), m, 8)
      }
      now = push(now, { what: 'mood', points: -7, until: game.day + 120 })
    }
  } else now = push(now, { what: 'mood', points: 5, until: game.day + 60 })
  // Both sides call their soldiers.
  if (!now.world.armies.some((a) => a.owner === 0)) now = raiseArmy(now) ?? now
  for (let k = 0; k < (n === 1 ? 3 : 2); k++) now = raiseArmy(now, n) ?? now
  return remember(now, theirs ? `${COUNTRIES[n].name} attacks you. It is war.` : `You began a war with ${COUNTRIES[n].name}.`, false)
}

// Peace

export type Peace = 'stop' | 'money' | 'port' | 'land' | 'promise' | 'pay' | 'give'
/** Above 0 the player is winning. */
export const lead = (game: Game, n: number) => (100 - nation(game, n).hp) - (100 - game.world.hp)
/** What they would sign today, and what they sign if the player asks for more. */
export function terms(game: Game, n: number): { kind: Peace; better: Peace; offer: string; short: string } {
  const l = lead(game, n)
  const pay = worth(game, WAR.pay[n - 1]).toLocaleString('en')
  if (l > 45) return { kind: 'money', better: 'land', offer: `They pay ${pay}.`, short: `You get ${pay}.` }
  if (l > 20) return { kind: 'money', better: game.world.port === 0 ? 'money' : 'port', offer: `They pay ${pay}.`, short: `You get ${pay}.` }
  if (l > -12) return { kind: 'stop', better: 'money', offer: 'Everybody goes home, and nobody pays.', short: 'The war ends.' }
  if (game.world.port === 0 && n < 3) return { kind: 'give', better: 'stop', offer: `They want ${WORLD.port.name}.`, short: 'The war ends. The port is theirs.' }
  return { kind: 'pay', better: 'stop', offer: `You pay ${reparation(game).toLocaleString('en')}.`, short: 'The war ends. It costs you.' }
}
export const reparation = (game: Game) => Math.round((Math.max(0, game.money) * 0.2 + Math.max(0, totalMoney(game)) * 20) / 100) * 100
/** What the player can ask for. need: how far ahead one must be. */
export const DEALS: { kind: Peace; name: string; about: string; need: number }[] = [
  { kind: 'stop', name: 'Only peace', about: 'Everybody goes home.', need: -12 },
  { kind: 'promise', name: 'A promise', about: 'They never attack you again, and trade with you.', need: 8 },
  { kind: 'money', name: 'Money', about: 'They pay for the war.', need: 20 },
  { kind: 'port', name: WORLD.port.name, about: 'The port is yours.', need: 28 },
  { kind: 'land', name: 'All their land', about: 'Your flag over their capital.', need: 78 },
]
/** Ask for peace. They say yes when they are losing enough. */
export function askPeace(game: Game, n: number, kind: Peace): { game: Game; yes: boolean } {
  const deal = DEALS.find((d) => d.kind === kind)!
  const mood = (hash(Math.floor(game.day), n, kind.length) - 0.5) * 8
  if (lead(game, n) + mood >= deal.need) return { game: makePeace(game, n, kind), yes: true }
  return { game, yes: false }
}
export function makePeace(game: Game, n: number, kind: Peace): Game {
  if (nation(game, n).war === null) return game
  let now = withNation(game, n, { war: null, truce: Math.floor(game.day) + WORLD.truce * (kind === 'promise' ? 3 : 1) })
  now = withWorld(now, { armies: now.world.armies.filter((a) => a.owner !== n).map((a) => ({ ...a, target: atWar(now) ? a.target : null, busy: false })), news: now.world.news.filter((e) => e.from !== n || e.kind === 'debt') })
  now = { ...now, gov: { ...now.gov, tension: now.gov.tension.map((t, i) => (i === n - 1 ? 44 : t)) } }
  const land = COUNTRIES[n].name
  if (kind === 'land') return conquer(now, n)
  if (kind === 'money') now = { ...now, money: now.money + worth(game, WAR.pay[n - 1]) }
  if (kind === 'pay') now = { ...now, money: now.money - reparation(now) }
  if (kind === 'port') now = withWorld(now, { port: 0 })
  if (kind === 'give') now = withWorld(now, { port: n })
  if (kind === 'promise') now = trust(withNation(now, n, { deal: true }), n, 18, 'I gave you my word.')
  const good = kind !== 'pay' && kind !== 'give'
  now = push(now, { what: 'mood', points: good ? 8 : -6, until: game.day + 160 })
  const how = { stop: 'Nobody won.', money: `They pay ${worth(game, WAR.pay[n - 1]).toLocaleString('en')}.`, port: `${WORLD.port.name} is yours.`, promise: 'They promised never to attack again.', pay: 'You had to pay.', give: `${WORLD.port.name} is theirs.`, land: '' }[kind]
  return remember(now, `Peace with ${land}. ${how}`, good)
}

/** The whole country falls, and the player's flag goes up. */
function conquer(game: Game, n: number): Game {
  let now = withNation(game, n, { war: null, fallen: Math.floor(game.day), calm: WAR.land.calm, free: false, deal: false, ally: false, sanction: null, loan: null, secret: null, soldiers: 0, hp: 100 })
  now = withWorld(now, { armies: now.world.armies.filter((a) => a.owner !== n), port: now.world.port === n ? 0 : now.world.port, news: now.world.news.filter((e) => e.from !== n) })
  for (const m of free(now)) now = tense(trust(now, m, -10, `You took all of ${COUNTRIES[n].name}.`), m, 14)
  return remember(push(respect(now, -10), { what: 'mood', points: 10, until: game.day + 200 }), `${COUNTRIES[n].name} fell. Your flag is over ${NEIGHBOUR_TOWNS.find((t) => t.country === n && t.capital)!.name}.`, true)
}

// Fighting

/** Planes hit a place that is not too far away. */
export function whyNoPlanes(game: Game, site: Site) {
  const base = sitesOf(game, 0).find((s) => s.kind === 'airport' && s.hp > 0 && Math.hypot(s.x - site.x, s.z - site.z) < WAR.planes.reach)
  if (!base) return sitesOf(game, 0).some((s) => s.kind === 'airport') ? 'It is too far away, or your airport is broken.' : 'You need an airport.'
  if (!game.cities.some((c) => c.placed.some((p) => p.kind === 'army'))) return 'You need an army base.'
  if (game.day < game.world.planes) return `The planes are ready in ${Math.ceil(game.world.planes - game.day)} days.`
  return game.money < worth(game, WAR.planes.cost) ? 'You do not have enough money.' : ''
}
export function sendPlanes(game: Game, site: Site): Game | null {
  if (whyNoPlanes(game, site)) return null
  const base = sitesOf(game, 0).find((s) => s.kind === 'airport' && s.hp > 0)!
  const strike = { id: game.nextId, from: { x: base.x, z: base.z }, to: { x: site.x, z: site.z }, owner: 0, start: game.day }
  return hit({ ...withWorld(game, { strikes: [...game.world.strikes, strike], planes: game.day + WAR.planes.days }, -worth(game, WAR.planes.cost)), nextId: game.nextId + 1 }, site, WAR.planes.damage)
}

/** Damage to a place. At zero it falls, and its country loses health. */
function hit(game: Game, site: Site, points: number, by = 0): Game {
  if (site.hp <= 0) return game
  const hp = Math.max(0, site.hp - points)
  const until = Math.floor(game.day) + WAR.repair
  let now = withWorld(game, { hurt: { ...game.world.hurt, [site.id]: { hp, until } } })
  if (hp > 0) return now
  if (site.owner) return lose(remember(now, `Your army took this place: ${site.name}.`, true), site.owner, WAR.hp[site.kind], 0)
  now = remember(now, `${COUNTRIES[by].name} took this place: ${site.name}.`, false)
  const city = Number(site.id.split(':')[1])
  const mood = (points: number) => (now = push(now, { what: 'mood', points, until: game.day + 90 }))
  if (site.id === 'noor') now = withWorld(now, { port: by, hurt: { ...now.world.hurt, noor: { hp: 100, until: 0 } } })
  else if (site.kind === 'port') now = push(now, { what: 'work', points: 0.18, until, city })
  else if (site.kind === 'base') now = changeMen(now, 0, -reserves(now) * 0.15)
  else if (site.kind === 'railway') now = push(now, { what: 'roads', points: 12, until })
  else if (site.kind === 'capital') {
    now = { ...now, money: now.money - Math.max(0, now.money) * WAR.looted }
    mood(-12)
  }
  return lose(now, 0, WAR.hp[site.kind] * (site.kind === 'capital' ? 0.8 : 1), by)
}
function lose(game: Game, owner: number, points: number, by: number): Game {
  if (!owner) {
    const hp = Math.max(0, game.world.hp - points)
    return withWorld(game, { hp, ...(hp <= 0 && { lost: by }) })
  }
  const hp = Math.max(0, nation(game, owner).hp - points)
  const now = withNation(game, owner, { hp })
  return hp <= 0 && now.world.nations[owner - 1].war !== null ? conquer(now, owner) : now
}

/** Armies walk around the gulf, not through it. */
const GULF: [number, number] = [21.5, 4.5]
export function wayOf(a: { x: number; z: number }, b: { x: number; z: number }) {
  const south = (p: { x: number; z: number }) => p.z > 9 && p.x < 34
  const east = (p: { x: number; z: number }) => p.x > 25 && p.z > -30 && p.z < 34
  const around = (south(a) && east(b) && b.x > 31) || (south(b) && east(a) && a.x > 31)
  return around && Math.hypot(a.x - GULF[0], a.z - GULF[1]) > 2 ? { x: GULF[0], z: GULF[1] } : b
}
export function drawnWay(a: { x: number; z: number }, b: { x: number; z: number }): [number, number][] {
  const m = wayOf(a, b)
  const path = m === b ? makePath([[a.x, a.z], [(a.x + b.x) / 2 + (b.z - a.z) * 0.05, (a.z + b.z) / 2 - (b.x - a.x) * 0.05], [b.x, b.z]], false, 1) : makePath([[a.x, a.z], [m.x, m.z], [b.x, b.z]], false, 1)
  return Array.from({ length: 24 }, (_, i) => pointAt(path, (path.length * i) / 23)).map((p) => [p.x, p.z])
}
interface Spot {
  x: number
  z: number
}
/** An army can also go to a place on the map and wait there. */
const spotOf = (target: string): Spot => {
  const [x, z] = target.slice(3).split(':').map(Number)
  return { x, z }
}
const isSite = (aim: Site | Army | Spot): aim is Site => 'hp' in aim
const allied = (game: Game, a: number, b: number) => a === b || (a === 0 && b > 0 && nation(game, b).war === null) || (b === 0 && a > 0 && nation(game, a).war === null) || (a > 0 && b > 0 && (nation(game, a).war === null) === (nation(game, b).war === null))

/** Let the armies walk and fight for a part of a day. */
export function moveWar(game: Game, days: number): Game {
  const w = game.world
  if (days <= 0 || (!w.armies.length && !w.strikes.length)) return game
  let now = w.strikes.length ? withWorld(game, { strikes: w.strikes.filter((s) => game.day - s.start < 1.6) }) : game
  const all = [0, 1, 2, 3, 4].flatMap((n) => sitesOf(now, n))
  let armies = now.world.armies.map((a) => ({ ...a, busy: false }))
  const lost = new Map<number, number>()
  const fell = (owner: number, men: number) => lost.set(owner, (lost.get(owner) ?? 0) + men)
  const hits: [Site, number, number][] = []
  const broken: Army[] = []
  for (const a of armies) {
    const foe = armies.filter((b) => b !== a && !allied(now, a.owner, b.owner) && Math.hypot(a.x - b.x, a.z - b.z) < WAR.near).sort((p, q) => p.men - q.men)[0]
    if (foe) {
      a.busy = foe.busy = true
      const own = all.some((s) => s.owner === a.owner && Math.hypot(s.x - a.x, s.z - a.z) < 6) ? WAR.home : 1
      const men = Math.min(foe.men, a.men * WAR.fight * own * days)
      foe.men -= men
      fell(foe.owner, men)
    }
  }
  for (const a of armies) {
    if (a.busy) continue
    const aim: Site | Army | Spot | undefined = a.target?.startsWith('at:') ? spotOf(a.target) : a.target ? (all.find((s) => s.id === a.target) ?? armies.find((b) => `army:${b.id}` === a.target)) : undefined
    if (!aim) {
      a.target = null
      // At home an army gets new soldiers.
      const spare = a.men < a.full && (a.owner === 0 || all.some((s) => s.owner === a.owner && Math.hypot(s.x - a.x, s.z - a.z) < 5)) ? reserves(now, a.owner) : 0
      a.men = Math.min(a.full, a.men + Math.min(spare, a.full * WAR.army.heal * days))
      continue
    }
    const far = Math.hypot(aim.x - a.x, aim.z - a.z)
    const reach = isSite(aim) ? 1.1 : 'men' in aim ? WAR.near * 0.7 : 0.1
    if (far > reach) {
      const to = wayOf(a, aim)
      const d = Math.hypot(to.x - a.x, to.z - a.z) || 1
      const rail = all.some((s) => s.owner === a.owner && s.kind === 'railway' && s.hp > 0) ? WAR.rail : 1
      const step = Math.min(d, WAR.speed * rail * days)
      a.x += ((to.x - a.x) / d) * step
      a.z += ((to.z - a.z) / d) * step
    } else if (isSite(aim) && !allied(now, a.owner, aim.owner)) {
      if (aim.hp <= 0) {
        a.target = null
        continue
      }
      a.busy = true
      const guards = Math.max(150, reserves(now, aim.owner) * WAR.guards[aim.kind]) * WAR.home
      const q = a.men / guards
      hits.push([aim, clamp(WAR.siege * q, 0.6, 34) * days, a.owner])
      const men = Math.min(a.men, guards * WAR.fight * 0.55 * days)
      a.men -= men
      fell(a.owner, men)
      fell(aim.owner, Math.min(guards * 0.05, a.men * 0.012) * days)
    } else a.target = null
  }
  armies = armies.filter((a) => {
    if (a.men > a.full * WAR.broken && a.men > 60) return true
    broken.push(a)
    return false
  })
  now = withWorld(now, { armies })
  for (const [owner, men] of lost) now = changeMen(now, owner, -men)
  for (const b of broken) {
    now = lose(now, b.owner, WAR.hp.army, enemies(now)[0] ?? 1)
    now = remember(now, b.owner ? `You beat an army of ${countryName(now, b.owner)}.` : 'One of your armies was beaten.', b.owner > 0 && !allied(now, 0, b.owner))
  }
  for (const [site, points, by] of hits) {
    const fresh = siteAt(now, site.id)
    if (fresh && (site.owner === 0 || nation(now, site.owner).war !== null)) now = hit(now, fresh, points, by)
  }
  return now
}

/** The other side thinks once a day. */
export function warDay(game: Game): Game {
  let now = game
  const w = now.world
  // Broken places are repaired.
  const over = Object.entries(w.hurt).filter(([, h]) => h.until <= now.day && h.hp < 100)
  if (over.length) now = withWorld(now, { hurt: Object.fromEntries(Object.entries(w.hurt).filter(([, h]) => h.until > now.day)) })
  if (now.world.hp < 100) now = withWorld(now, { hp: Math.min(100, now.world.hp + (atWar(now) ? WAR.heal.war : WAR.heal.peace)) })
  for (const n of enemies(now)) {
    const since = now.day - nation(now, n).war!
    const mine = sitesOf(now, 0).filter((s) => s.hp > 0)
    const own = now.world.armies.filter((a) => a.owner === n)
    if (own.length < (n === 1 ? 3 : 2) && Math.floor(now.day) % 25 === 0 && reserves(now, n) > WAR.army.men) now = raiseArmy(now, n) ?? now
    own.forEach((a, k) => {
      if (a.busy) return
      const home = camp(now, n)!
      // Tired armies go home, and one stays to guard the capital.
      if (a.men < a.full * 0.45) return void (now = sendArmy(now, a.id, home.id))
      const foe = now.world.armies.filter((b) => b.owner === 0 && Math.hypot(b.x - a.x, b.z - a.z) < 7 && b.men < a.men * 1.15).sort((p, q) => p.men - q.men)[0]
      if (foe) return void (now = sendArmy(now, a.id, `army:${foe.id}`))
      const threat = now.world.armies.find((b) => b.owner === 0 && Math.hypot(b.x - home.x, b.z - home.z) < 14)
      if (threat && k === 0) return void (now = sendArmy(now, a.id, `army:${threat.id}`))
      if (since < 6 + k * 14 || a.target?.startsWith('0:') || !mine.length) return
      // Near places first. The capital is the last and hardest one.
      const next = mine.map((s) => ({ s, far: Math.hypot(s.x - a.x, s.z - a.z) + (s.kind === 'capital' ? 22 : 0) + hash(a.id, s.x, s.z) * 6 })).sort((p, q) => p.far - q.far)[0].s
      now = sendArmy(now, a.id, next.id)
    })
    // Their planes.
    const airport = sitesOf(now, n).find((s) => s.kind === 'airport' && s.hp > 0)
    if (airport && since > 20 && hash(Math.floor(now.day), n * 17, 5) < 0.05) {
      const target = mine.filter((s) => s.kind !== 'capital' && Math.hypot(s.x - airport.x, s.z - airport.z) < WAR.planes.reach)[Math.floor(hash(Math.floor(now.day), n, 6) * 3)]
      if (target) now = { ...hit(withWorld(now, { strikes: [...now.world.strikes, { id: now.nextId, from: { x: airport.x, z: airport.z }, to: { x: target.x, z: target.z }, owner: n, start: now.day }] }), target, WAR.planes.damage * 0.7, n), nextId: now.nextId + 1 }
    }
    // They ask for peace when it goes badly, or when nothing happens for a long time.
    const tired = nation(now, n).hp < 42 || since > 200 || lead(now, n) < -40
    if (tired && !now.world.news.some((e) => e.kind === 'peace') && now.day - (now.gov.asked[`news:peace:${n}`] ?? -999) > 40) {
      now = withGov(now, { asked: { ...now.gov.asked, [`news:peace:${n}`]: Math.floor(now.day) } })
      now = { ...withWorld(now, { news: [...now.world.news, { kind: 'peace', from: n, id: now.nextId, day: Math.floor(now.day) }] }), nextId: now.nextId + 1 }
    }
  }
  // A friend who said yes sends an army.
  for (const n of free(now)) {
    if ((nation(now, n).talked.join ?? -999) < 0 || nation(now, n).war !== null) continue
    const own = now.world.armies.filter((a) => a.owner === n)
    if (!atWar(now)) {
      now = withWorld(withNation(now, n, { talked: { ...nation(now, n).talked, join: -999 } }), { armies: now.world.armies.filter((a) => a.owner !== n) })
      continue
    }
    if (!own.length && now.day - nation(now, n).talked.join < 3) now = raiseArmy(now, n) ?? now
    const foe = now.world.armies.filter((a) => nation(now, Math.max(1, a.owner)).war !== null && a.owner > 0)[0]
    const aim = foe ? `army:${foe.id}` : sitesOf(now, enemies(now)[0]).find((s) => s.hp > 0 && s.kind !== 'capital')?.id
    for (const a of own) if (!a.busy && aim) now = sendArmy(now, a.id, aim)
  }
  return now
}
