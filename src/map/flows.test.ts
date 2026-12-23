import { expect, test } from 'vitest'
import { MAP } from '../game/balance'
import { COUNTRIES, regionAt } from '../game/countries'
import { foundCity, newGame } from '../game/game'
import { dayOf } from '../game/growth'
import { landHeight } from '../game/land'
import { flowsOf } from './flows'

test('lines of people start on dry land of the own country, and arrows follow the growth', () => {
  let game = { ...newGame(5), money: 1e6 }
  for (const [name, x, z] of [['A', -5.4, 7.7], ['B', 25.7, 21.3]] as const) game = foundCity(game, { name, x, z, radius: 3 }) ?? game
  expect(game.cities.length).toBeGreaterThan(0)
  const { lines, rates } = flowsOf(game)
  const { changes, moves } = dayOf(game)
  expect(moves.length).toBeGreaterThan(0)
  expect(lines.length).toBeGreaterThan(0)
  expect(lines.length).toBeLessThanOrEqual(MAP.flows * 3)
  for (const l of lines) for (const [x, z] of [l.from, l.to]) expect(landHeight(x, z) > 0 && regionAt(COUNTRIES, x, z) === 0).toBe(true)
  game.cities.forEach((c, n) => expect(Math.sign(rates.get(c.id)!)).toBe(Math.sign(changes[n].born + changes[n].come - changes[n].go - changes[n].abroad)))
})
