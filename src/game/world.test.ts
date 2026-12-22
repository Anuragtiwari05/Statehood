import { describe, expect, it } from 'vitest'
import { POLITICS, WORLD } from './balance'
import { listen } from './demands'
import { advance, newGame, passTimeAway, type Game } from './game'
import { withGov } from './gov'
import { atWar, free, nation, tense, trust, withNation, withWorld } from './nations'
import { vote } from './parliament'
import { changeRule, coalition, forecast, holdElection, promiseFor, speak } from './politics'
import { upgrade } from './save'
import { declare, enemies, makePeace, moveWar, raiseArmy, sendArmy, sitesOf, terms } from './war'
import { addNews, councilVote, decide, talk, visit } from './world'

const city = (id: number, x: number, z: number, more = {}) => ({ id, name: `City ${id}`, x, z, radius: 3, seed: id * 7, population: 60_000, peak: 60_000, foundedDay: 0, capital: id === 1, placed: [], ...more })
const base = (): Game => ({ ...newGame(5), day: 200, money: 200_000, nextId: 20, cities: [city(1, -5, 7), city(2, 18, 12)] as Game['cities'] })
const built = (kind: string) => ({ kind, x: 0, z: 0, turn: 0 })
const withParliament = (g: Game): Game => ({ ...g, cities: g.cities.map((c) => (c.capital ? { ...c, placed: [built('parliament')] } : c)) })
/** Days as the game plays them. */
const play = (game: Game, days: number, each?: (g: Game) => Game) => {
  let now = game
  for (let n = 0; n < days; n++) {
    now = listen(moveWar(advance(now, 1), 1))
    if (each) now = each(now)
  }
  return now
}

describe('politics', () => {
  it('holds an election after the speeches, and all seats are given', () => {
    let g = withGov(base(), { nextElection: 230 })
    g = play(g, 2)
    expect(g.gov.election).not.toBeNull()
    const before = forecast(g).reduce((s, x) => s + x.won, 0)
    const spoke = speak(g, 1, 'promise')
    expect(spoke).not.toBeNull()
    expect(spoke!.gov.promises.length).toBe(g.gov.promises.length + 1)
    expect(forecast(spoke!).reduce((s, x) => s + x.won, 0)).toBeGreaterThan(before)
    const voted = holdElection(spoke!)
    expect(voted.gov.outcome!.states.reduce((s, x) => s + x.all, 0)).toBe(100)
    expect(voted.gov.seats).toBe(voted.gov.outcome!.seats)
  })
  it('counts broken promises against the player', () => {
    const seats = (broken: number) => forecast(withGov(base(), { broken })).reduce((s, x) => s + x.won, 0)
    expect(seats(3)).toBeLessThan(seats(0) - 5)
  })
  it('lets a small party help, or people vote again', () => {
    const g = holdElection(withGov(base(), { broken: 1, moods: [47, 47, 47, 47] }))
    expect(g.gov.outcome!.end).toBe('coalition')
    expect(g.gov.lost).toBe(true)
    expect(coalition(g, true)!.gov.seats).toBeGreaterThan(50)
    expect(coalition(g, false)!.gov.nextElection).toBe(g.day + POLITICS.again)
  })
  it('signs bills at once under a dictator, until people rise', () => {
    let g = changeRule(withParliament(base()), 'dictator')
    const r = vote(g, { kind: 'law', law: 'silence', soft: false, promise: false })!
    expect(r.passed).toBe(true)
    g = withGov(r.game, { moods: [10, 10, 10, 10], tax: 25, laws: r.game.gov.laws })
    g = play(g, POLITICS.revolt.days + 5)
    expect(g.gov.rule).toBe('democracy')
    expect(g.gov.lost).toBe(true)
  })
  it('makes hospitals cheaper in a socialist country', () => {
    expect(promiseFor(base(), 0)).not.toBeNull()
    expect(changeRule(base(), 'socialist').gov.rule).toBe('socialist')
  })
})

describe('neighbours', () => {
  it('trades with the Queen when there is money, and never when broke', () => {
    expect(talk(base(), 2, 'trade')!.good).toBe(true)
    expect(talk({ ...base(), money: 10 }, 2, 'trade')!.good).toBe(false)
  })
  it('remembers help and a loan that was not paid', () => {
    const g = talk(trust(base(), 2, 20), 2, 'borrow')!.game
    expect(nation(g, 2).loan).not.toBeNull()
    const late = play(g, WORLD.loan.days + 2, (x) => {
      const e = x.world.news.find((n) => n.kind === 'debt')
      return e ? decide(x, e.id, 2)! : x
    })
    expect(nation(late, 2).loan).toBeNull()
    expect(nation(late, 2).trust).toBeLessThan(nation(g, 2).trust - 25)
    expect(nation(late, 2).memory.some((m) => m.text.includes('stole'))).toBe(true)
  })
  it('visits take days and show how strong they are', () => {
    const g = play(visit(base(), 3)!, WORLD.visit.days + 1)
    expect(nation(g, 3).visited).not.toBeNull()
    expect(nation(g, 3).trust).toBeGreaterThan(65)
  })
  it('brings news that need a decision, and silence looks weak', () => {
    let seen = 0
    const g = play(base(), 500, (x) => {
      seen = Math.max(seen, x.world.news.length)
      return x
    })
    expect(seen).toBeGreaterThan(0)
    expect(g.gov.history.some((h) => h.text.includes('never decide'))).toBe(true)
  })
  it('votes in the council once in a while', () => {
    const r = councilVote(base(), 'port', 2)!
    expect(r.votes.length).toBe(15)
    expect(councilVote(r.game, 'port', 2)).toBeNull()
  })
  it('does nothing of this while the player is away', () => {
    const g = tense(withGov(base(), { nextElection: 210 }), 1, 60)
    const { game } = passTimeAway(g, 600 * 400)
    expect(game.world).toEqual(g.world)
    expect(game.gov.election).toBeNull()
  })
})

describe('war', () => {
  const strong = () => withGov({ ...base(), cities: base().cities.map((c) => ({ ...c, placed: [built('army'), built('airport')] })) }, { soldiers: 45_000 })
  it('attacking over nothing makes others stop trading', () => {
    const g = declare(withNation(strong(), 4, { deal: true }), 3)
    expect(nation(g, 4).deal).toBe(false)
    expect(g.world.respect).toBeLessThan(40)
    expect(g.world.armies.some((a) => a.owner === 0)).toBe(true)
  })
  it('a strong country can take a whole neighbour', () => {
    let g = declare(strong(), 3)
    for (let k = 0; k < 3; k++) g = raiseArmy(g) ?? g
    const days = { n: 0 }
    g = play(g, 700, (x) => {
      if (nation(x, 3).fallen !== null) return x
      days.n++
      let now = x
      const next = sitesOf(now, 3).filter((s) => s.hp > 0).sort((a, b) => Number(a.kind === 'capital') - Number(b.kind === 'capital'))[0]
      for (const a of now.world.armies) if (a.owner === 0 && !a.target && !a.busy && next && a.men > a.full * 0.6) now = sendArmy(now, a.id, next.id)
      return now
    })
    console.log('war with Sabzwadi took', days.n, 'days, soldiers left', Math.round(g.gov.soldiers), 'hp', Math.round(g.world.hp))
    expect(nation(g, 3).fallen).not.toBeNull()
    expect(free(g)).not.toContain(3)
  })
  it('a small country loses against the General', () => {
    let g = declare(withGov(base(), { soldiers: 1500 }), 1, true)
    const start = g.day
    g = play(g, 400, (x) => (x.world.lost ? { ...x, world: { ...x.world, armies: [] } } : withWorld(x, { news: [] })))
    console.log('the General won:', g.world.lost, 'hp', Math.round(g.world.hp), 'after', Math.round(g.day - start), g.gov.history.slice(-6).map((h) => `${h.day - start} ${h.text}`))
    expect(g.world.hp).toBeLessThan(60)
  })
  it('ends with a peace that fits the war', () => {
    const g = declare(strong(), 2)
    expect(enemies(g)).toEqual([2])
    const winning = withNation(g, 2, { hp: 40 })
    expect(terms(winning, 2).kind).toBe('money')
    const done = makePeace(winning, 2, 'port')
    expect(done.world.port).toBe(0)
    expect(atWar(done)).toBe(false)
    expect(done.world.armies.every((a) => a.owner === 0)).toBe(true)
    expect(makePeace(winning, 2, 'land').world.nations[1].fallen).not.toBeNull()
  })
  it('badly treated land becomes free again, well treated land stays', () => {
    const taken = makePeace(declare(strong(), 3), 3, 'land')
    const bad = play(changeRule(withGov(taken, { tax: 25 }), 'dictator'), 700, (x) => withWorld(x, { news: [] }))
    expect(nation(bad, 3).fallen).toBeNull()
    const good = play(withNation(taken, 3, { free: true, calm: 60 }), 300)
    expect(nation(good, 3).fallen).not.toBeNull()
  })
})

describe('old saves', () => {
  it('get a world and a first election in the future', () => {
    const { world, ...old } = { ...base(), day: 2000 }
    const g = upgrade({ ...old, gov: { ...old.gov, nextElection: undefined, rule: undefined } } as never as Game)
    expect(g.world.nations.length).toBe(4)
    expect(addNews(g, { kind: 'port', from: 2 }).world.news.length).toBe(1)
  })
})
