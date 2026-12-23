import { expect, test } from 'vitest'
import { MINISTERS, RIVER } from './balance'
import { answer, letterOf, wishes } from './demands'
import { foundCity, newGame, type Game } from './game'
import { cityMoney, govDay, rulesOf, stateOfCity, statesOf, withGov } from './gov'
import { backing, dismiss, favour, giveGrant, grantCost, promiseTo, stanceOf, whyNoDismiss, type Minister } from './ministers'
import { nation, withNation, withWorld } from './nations'
import { support } from './parliament'
import { changeRule, holdElection } from './politics'
import { missing, onRiver, riverFarms, startDam } from './river'
import { upgrade } from './save'
import { buildWork, supply } from './works'
import { addNews, decide, talk, tell, whyNotTalk, worldDay } from './world'

const country = (): Game => {
  const game = foundCity({ ...newGame(), money: 1e6 }, { name: 'Delhi', x: -5.6, z: 6.3, radius: 3 })!
  return { ...game, day: 300, money: 1e6, cities: game.cities.map((c) => ({ ...c, population: 60_000 })) }
}
const set = (game: Game, more: Partial<Minister>) => withGov(game, { ministers: game.gov.ministers.map((m) => ({ ...m, ...more })) })
const days = (game: Game, n: number, rule: (g: Game) => Game) => Array.from({ length: n }).reduce<Game>((g) => rule({ ...g, day: g.day + 1 }), game)

test('every state has its own chief minister, also in old saves', () => {
  const game = country()
  expect(game.gov.ministers).toHaveLength(statesOf(game.gov).length)
  expect(new Set(game.gov.ministers.flatMap((m) => m.name.split(' '))).size).toBe(game.gov.ministers.length * 2)
  const { ministers, ...gov } = game.gov
  const { dam, shares, ...world } = game.world
  const old = upgrade({ ...game, gov: { ...gov, moods: [...gov.moods, 50], states: [{ name: 'New', x: 0, z: 0, city: 1 }] }, world } as unknown as Game)
  expect(old.gov.ministers).toHaveLength(5)
  expect(old.world.dam).toBeNull()
  expect(old.world.shares).toBe(0)
  expect(upgrade(old).gov.ministers).toEqual(old.gov.ministers)
})

test('chief ministers follow the mood of their state, and money helps', () => {
  const game = country()
  const calm = (mood: number) => days(withGov(game, { moods: game.gov.moods.map(() => mood) }), 200, (g) => withGov(govDay(g), { moods: game.gov.moods.map(() => mood) }))
  expect(calm(80).gov.ministers.every((m) => stanceOf(m) === 'friend')).toBe(true)
  expect(calm(25).gov.ministers.every((m) => stanceOf(m) === 'enemy')).toBe(true)
  const paid = giveGrant(game, 0)!
  expect(paid.money).toBe(game.money - grantCost(game, 0))
  expect(paid.gov.ministers[0].support).toBeGreaterThan(game.gov.ministers[0].support)
  expect(giveGrant(paid, 0)).toBeNull()
})

test('friends bring votes and money, enemies hold them back', () => {
  const [friends, enemies] = [set(country(), { support: 80 }), set(country(), { support: 10 })]
  expect(backing(friends.gov)).toBe(1)
  expect(backing(enemies.gov)).toBe(-1)
  const bill = { kind: 'law' as const, law: 'buses' as const, soft: false, promise: false }
  expect(support(friends, bill)).toBeGreaterThan(support(enemies, bill) + 4)
  const earned = (g: Game) => cityMoney(g.cities[0], 0, rulesOf(g)).earned
  expect(earned(friends) / earned(enemies)).toBeCloseTo((1 + MINISTERS.gives) / (1 - MINISTERS.holds), 2)
})

test('an election and a new way to rule change the chief ministers', () => {
  const game = country()
  const sad = holdElection(withGov(game, { moods: game.gov.moods.map(() => 5) }))
  expect(sad.gov.ministers.every((m) => !m.own)).toBe(true)
  const happy = holdElection(withGov(game, { moods: game.gov.moods.map(() => 95) }))
  expect(happy.gov.ministers.every((m) => m.own)).toBe(true)
  expect(changeRule(sad, 'dictator').gov.ministers.every((m) => m.own)).toBe(true)
})

test('sending a chief minister home makes people angry, and the court can stop it', () => {
  const game = country()
  expect(dismiss({ ...game, day: 20 }, 1)).toBeNull()
  const next = dismiss(game, 1)!
  expect(next.gov.ministers[1].name).not.toBe(game.gov.ministers[1].name)
  expect(next.gov.ministers[1].own).toBe(true)
  expect(next.gov.pushes.some((p) => p.state === 1 && p.points < 0)).toBe(true)
  const court = { ...game, cities: game.cities.map((c) => ({ ...c, placed: [...c.placed, { kind: 'court' as const, x: 0, z: 0, turn: 0 }] })) } as Game
  expect(whyNoDismiss(court, 1)).toMatch('Supreme court')
})

test('an unhappy chief minister writes a letter, and a promise is written down', () => {
  const game = set(country(), { support: 30 })
  const state = stateOfCity(game.gov, game.cities[0])
  const wish = wishes(game).find((w) => w.kind === 'minister')!
  expect(wish.state).toBe(state)
  const { points, ...letter } = wish
  const open = withGov(game, { demands: [{ ...letter, id: 7, day: 300 }] })
  expect(letterOf(open, open.gov.demands[0]).who).toContain(game.gov.ministers[state].name)
  const [yes, no] = [answer(open, 7, true)!, answer(open, 7, false)!]
  expect(yes.money).toBeLessThan(open.money)
  expect(yes.gov.ministers[state].support).toBeGreaterThan(30)
  expect(no.gov.ministers[state].support).toBeLessThan(30)
  expect(yes.gov.demands.length + no.gov.demands.length).toBe(0)
  expect(promiseTo(game, state)!.gov.promises).toHaveLength(1)
  expect(favour(game, 99, 5)).toBe(game)
})

test('a dam in Sangistan takes water from the farms on the river, until a deal opens it', () => {
  let game = buildWork(country(), 'farm', -7, 1)!
  game = buildWork(game, 'farm', 16, 2)!
  expect(riverFarms(game)).toHaveLength(1)
  expect(onRiver(game.works[1])).toBe(0)
  const full = supply(game).farms
  const dam = { ...startDam(game, RIVER.dam.takes) }
  expect(supply(dam).farms).toBe(full)
  const ready = worldDay({ ...dam, day: 300 + RIVER.dam.days })
  expect(ready.world.dam!.told).toBe(true)
  expect(missing(ready)).toBe(RIVER.dam.takes)
  expect(supply(ready).farms).toBeLessThan(full * 0.85)
  expect(whyNotTalk(game, 1, 'water')).not.toBe('')
  const deal = talk(ready, 1, 'water')!.game
  expect(deal.money).toBeLessThan(ready.money)
  expect(supply(deal).farms).toBe(full)
  expect(missing({ ...deal, day: deal.day + RIVER.days + 1 })).toBe(RIVER.dam.takes)
  // In a war the deal is worth nothing, and a fallen country has no gates to close.
  expect(missing(withNation(deal, 1, { war: 400 }))).toBe(RIVER.dam.takes)
  expect(missing(withNation(ready, 1, { fallen: 400 }))).toBe(0)
})

test('the stories about the river have three answers each', () => {
  const game = addNews(country(), { kind: 'dam', from: 1 })
  const id = game.world.news[0].id
  expect(tell(game, game.world.news[0]).choices).toHaveLength(3)
  expect(decide(game, id, 0)!.world.dam!.deal).toBeGreaterThan(300 + RIVER.dam.days)
  expect(decide(game, id, 2)!.world.dam!.takes).toBe(RIVER.dam.takes)
  expect(decide(withGov(game, { soldiers: 200_000 }), id, 1)!.world.dam!.takes).toBe(RIVER.dam.small)
  const water = addNews(buildWork(country(), 'farm', -7, 1)!, { kind: 'water', from: 4 })
  const share = decide(water, water.world.news[0].id, 0)!
  expect(nation(share, 4).trust).toBeGreaterThan(nation(water, 4).trust)
  expect(supply(share).farms).toBeCloseTo(supply(water).farms * (1 - RIVER.shared * onRiver(water.works[0])), 5)
  expect(decide(water, water.world.news[0].id, 1)!.money).toBeGreaterThan(water.money)
  expect(supply(withWorld(share, { shares: 0 })).farms).toBe(supply(water).farms)
})
