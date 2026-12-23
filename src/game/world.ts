import { GOV, RIVER, WAR, WORLD } from './balance'
import { COUNTRIES } from './countries'
import type { Game } from './game'
import { push, remember, totalMoney, withGov } from './gov'
import { atWar, countryName, free, knownArmy, leaderOf, nation, respect, strength, tense, tradeWith, trust, withNation, withWorld, worth, type News } from './nations'
import { clamp, hash } from './noise'
import { missing, riverFarms, startDam } from './river'
import { declare, makePeace, terms } from './war'

export type Topic = 'trade' | 'borrow' | 'repay' | 'ally' | 'warn' | 'sorry' | 'help' | 'stop' | 'sanction' | 'port' | 'peace' | 'water'
/** What a leader says back. */
export interface Answer {
  game: Game
  text: string
  good: boolean
}

const day = (game: Game) => Math.floor(game.day)
const said = (game: Game, n: number, what: string): Game => withNation(game, n, { talked: { ...nation(game, n).talked, [what]: day(game) } })
/** Money that a leader would lend. */
export const loanSum = (game: Game, n: number) => Math.round((Math.max(WORLD.loan.least, totalMoney(game) * WORLD.loan.share) * WORLD.rich[n - 1]) / 500) * 500
export const waterPrice = (game: Game) => (nation(game, 1).trust >= RIVER.free ? 0 : worth(game, RIVER.price))
export const portPrice = (game: Game) => worth(game, (nation(game, 2).trust > 70 ? 0.7 : 1) * WORLD.port.price)
/** Why a topic is not possible now, or an empty text. */
export function whyNotTalk(game: Game, n: number, t: Topic) {
  const o = nation(game, n)
  if (o.fallen !== null) return 'You rule this country now.'
  if (t === 'peace') return o.war === null ? 'There is no war.' : ''
  if (o.war !== null) return 'You are at war. They only talk about peace.'
  if (t === 'trade' && o.deal) return 'You trade with them already.'
  if (t === 'trade' && o.sanction) return 'The borders are closed for goods.'
  if (t === 'stop' && !o.deal) return 'There is no trade to stop.'
  if (t === 'borrow' && o.loan) return 'Pay back the old loan first.'
  if (t === 'repay' && !o.loan) return 'You owe them nothing.'
  if (t === 'repay' && o.loan!.sum > game.money) return 'You do not have enough money.'
  if (t === 'ally' && o.ally) return 'You are friends already.'
  if (t === 'help' && game.money < worth(game, WORLD.help)) return 'You do not have enough money.'
  if (t === 'water' && (n !== 1 || !game.world.dam)) return 'They have no dam on your river.'
  if (t === 'water' && game.world.dam!.deal > Math.max(game.day, game.world.dam!.done) + 60) return 'He lets the water through already.'
  if (t === 'water' && game.money < waterPrice(game)) return 'You do not have enough money.'
  if (t === 'port' && (n !== 2 || game.world.port === 0)) return 'They cannot help you with that.'
  if (t === 'port' && game.money < portPrice(game)) return 'You do not have enough money.'
  if (game.day - (o.talked[t] ?? -999) < WORLD.again && !['repay', 'help', 'stop', 'sanction'].includes(t)) return 'You talked about this a few days ago.'
  return ''
}

/** Each leader says things in their own way. */
const SAYS: Record<number, { yes: string; no: string; warned: string; laughs: string; sorry: string; thanks: string; bye: string }> = {
  1: { yes: 'Good. A strong man keeps his word. I will watch you.', no: 'Why should I? You have nothing that I want.', warned: 'Hm. So you do have teeth. I will move my men back, for now.', laughs: 'You warn ME? My cooks have more rifles than your army.', sorry: 'Only weak people say sorry. But I heard you.', thanks: 'I did not ask for it. I will take it.', bye: 'Then sell your things to somebody else.' },
  2: { yes: 'Wonderful, my dear. Gold likes to travel. My ships leave tonight.', no: 'Oh, my dear. First show me that your country is worth the risk.', warned: 'There is no need for such words. We will be careful.', laughs: 'How rude. My bankers will hear about this.', sorry: 'Forgiven, my dear. Business is business.', thanks: 'How kind. I never forget a generous friend.', bye: 'What a pity. My merchants will find another door.' },
  3: { yes: 'Yes, my friend. Let us do this honestly, and it will last.', no: 'I am sorry. I must first be able to trust you.', warned: 'I understand. Nobody here wants to fight you.', laughs: 'I expected better from you. This makes me sad.', sorry: 'It takes courage to say that. Thank you.', thanks: 'My people will tell their children about this.', bye: 'I am sorry to hear it. The door stays open.' },
  4: { yes: 'Of course. For you, always. We are such good friends, are we not?', no: 'I would love to, truly. But my ministers, you know how they are.', warned: 'A misunderstanding, surely. It will not happen again.', laughs: 'Such big words. I will write them down.', sorry: 'Do not worry about it. I have forgotten it already.', thanks: 'You are too good to us. I will remember this.', bye: 'As you wish. We will manage very well.' },
}
export const greeting = (game: Game, n: number) => {
  const o = nation(game, n)
  if (o.war !== null) return ['', 'Speak fast. My guns are loud today.', 'You burn my harbours and then you call me?', 'Why? I trusted you. Why?', 'How brave of you to call.'][n]
  const last = o.memory.at(-1)
  if (last && !last.good && o.trust < 45) return `I have not forgotten. ${last.text}`
  if (o.trust > 70) return ['', 'You are one of the few I respect. Talk.', 'My dear friend! I was just thinking of you.', 'It is always good to hear your voice.', 'My favourite neighbour! What can I do for you?'][n]
  return ['', 'You have one minute.', 'Good day. I hope this is about business.', 'Hello, my friend. How are your people?', 'What a lovely surprise. Do go on.'][n]
}

/** Call a leader and speak about one thing. */
export function talk(game: Game, n: number, t: Topic): Answer | null {
  if (whyNotTalk(game, n, t)) return null
  const o = nation(game, n)
  const S = SAYS[n]
  const tension = game.gov.tension[n - 1]
  const power = strength(game, n)
  const now = said(game, n, t)
  const no = (text = S.no, next = now): Answer => ({ game: next, text, good: false })
  switch (t) {
    case 'trade': {
      // Queen Ilsa trades with everybody who has money. The General wants to see an army.
      const like = o.trust + (n === 2 ? (game.money > 5000 ? 14 : -20) : 0) + (n === 1 ? Math.min(10, power * 12) : 0) - tension * 0.18
      if (like < WORLD.trade.trust) return no()
      return { game: remember(tense(trust(withNation(now, n, { deal: true }), n, WORLD.trade.up, 'We signed a trade deal.'), n, -6), `Trade deal with ${COUNTRIES[n].name}.`, true), text: `${S.yes} It brings you ${Math.round(tradeWith(game, n)).toLocaleString('en')} a day.`, good: true }
    }
    case 'stop':
      return { game: remember(trust(withNation(now, n, { deal: false }), n, -12, 'You stopped our trade.'), `You stopped the trade with ${COUNTRIES[n].name}.`, false), text: S.bye, good: false }
    case 'borrow': {
      if (o.trust < WORLD.loan.trust || (n === 1 && power < 0.4)) return no(n === 2 && game.money < 2000 ? 'You have nothing left, my dear. I do not lend to empty pockets.' : S.no)
      const sum = loanSum(game, n)
      return { game: remember(withNation({ ...now, money: now.money + sum }, n, { loan: { sum: Math.round(sum * WORLD.loan.more), by: day(game) + WORLD.loan.days } }), `You borrowed ${sum.toLocaleString('en')} from ${COUNTRIES[n].name}.`), text: `${S.yes} I want ${Math.round(sum * WORLD.loan.more).toLocaleString('en')} back in one year.`, good: true }
    }
    case 'repay': {
      const { sum, by } = o.loan!
      return { game: remember(trust(withNation({ ...now, money: now.money - sum }, n, { loan: null }), n, game.day <= by ? 10 : 3, 'You paid back every coin.'), `You paid back the loan of ${COUNTRIES[n].name}.`, true), text: S.thanks, good: true }
    }
    case 'ally': {
      if (o.trust < WORLD.ally.trust || tension > WORLD.ally.tension || (n === 1 && power < 0.6)) return no(n === 1 && power < 0.6 ? 'I do not stand beside somebody who cannot fight.' : S.no)
      let next = tense(trust(withNation(now, n, { ally: true }), n, 8, 'We stand together.'), n, -15)
      for (const m of free(game)) if (m !== n && !nation(game, m).ally) next = tense(next, m, m === 1 || n === 1 ? 9 : 3)
      return { game: remember(next, `${COUNTRIES[n].name} is your ally now.`, true), text: `${S.yes} If somebody attacks you, we come.`, good: true }
    }
    case 'warn': {
      const works = power > (n === 1 ? 0.55 : 0.7) || (n === 3 && o.trust > 40)
      if (works) return { game: trust(tense(now, n, -14), n, n === 1 ? 4 : -3, 'You warned me, and I listened.'), text: S.warned, good: true }
      return { game: remember(trust(tense(now, n, 8), n, -8, 'You warned me with empty words.'), `${leaderOf(n)} laughed at your warning.`, false), text: S.laughs, good: false }
    }
    case 'sorry':
      return { game: trust(tense(now, n, -9), n, n === 1 ? -3 : 7, n === 1 ? 'You said sorry like a weak man.' : 'You said sorry to me.'), text: S.sorry, good: n !== 1 }
    case 'help':
      return { game: respect(trust(tense({ ...now, money: now.money - worth(game, WORLD.help) }, n, -5), n, 9, 'You sent us help.'), 3), text: S.thanks, good: true }
    case 'sanction': {
      const on = o.sanction !== 'us'
      const next = withNation(now, n, { sanction: on ? 'us' : null, deal: on ? false : o.deal })
      if (!on) return { game: remember(tense(trust(next, n, 4), n, -6), `You opened the border for the goods of ${COUNTRIES[n].name} again.`, true), text: S.yes, good: true }
      return { game: remember(tense(trust(next, n, -18, 'You closed the border for our goods.'), n, 12), `You closed the border for the goods of ${COUNTRIES[n].name}.`), text: 'You will be sorry for this.', good: false }
    }
    case 'port': {
      if (o.trust < 62) return no('The port? My father died for that port. You ask too much, my dear.')
      return { game: givePort(trust({ ...now, money: now.money - portPrice(game) }, 2, 4, 'You bought the port like an honest merchant.'), 0, 'The Queen sold you her right to the port.'), text: 'My dear, you are a better merchant than I am. The port is yours.', good: true }
    }
    case 'water': {
      const dam = game.world.dam!
      const deal = Math.max(dam.deal, dam.done, day(game)) + RIVER.days
      return { game: remember(withWorld(now, { dam: { ...dam, deal } }, -waterPrice(game)), `The gates of the dam on ${RIVER.name} stay open for you.`, true), text: `${S.yes} The water comes for one more year.`, good: true }
    }
    case 'peace':
      return null
  }
}

/** The disputed port gets another flag. */
export function givePort(game: Game, to: number | null, why: string): Game {
  let now = withWorld(game, { port: to })
  if (to === 0) {
    now = push(now, { what: 'mood', points: 6, until: game.day + 200 })
    for (const n of [1, 2]) if (nation(game, n).fallen === null) now = tense(now, n, 10)
  } else if (game.world.port === 0) now = push(now, { what: 'mood', points: -8, until: game.day + 200 })
  return remember(now, `${WORLD.port.name} ${to === null ? 'is kept by the world council' : `belongs to ${countryName(game, to)}`}. ${why}`, to === 0)
}

// Visits

export function visit(game: Game, n: number): Game | null {
  if (game.world.trip || nation(game, n).war !== null || nation(game, n).fallen !== null || game.money < worth(game, WORLD.visit.cost)) return null
  return withWorld(game, { trip: { to: n, until: day(game) + WORLD.visit.days } }, -worth(game, WORLD.visit.cost))
}
function comeHome(game: Game): Game {
  const n = game.world.trip!.to
  let now = withWorld(game, { trip: null })
  const secret = nation(now, n).secret
  now = tense(trust(withNation(now, n, { visited: day(game) }), n, WORLD.visit.trust, 'You came to see me yourself.'), n, WORLD.visit.tension)
  now = respect(now, 2)
  now = remember(now, `You visited ${COUNTRIES[n].name}. ${leaderOf(n)} has ${knownArmy(now, n).toLocaleString('en')} soldiers.`, true)
  // Doors are not always closed during a visit.
  return secret !== null && n === 4 ? addNews(now, { kind: 'secret', from: 4, with: secret }) : now
}

// The world council

/** Small countries far away that only vote. */
export const FAR = ['Mirwah', 'Dilabad', 'Khushpur', 'Bagh-e-Shah', 'Tarakot', 'Roshnabad', 'Lalazar', 'Gulkot', 'Surkhab', 'Neelum']
export type Motion = 'punish' | 'help' | 'peace' | 'port'
export interface CouncilVote {
  game: Game
  votes: { name: string; yes: boolean }[]
  yes: number
  passed: boolean
}
export const MOTIONS: Record<Motion, { name: string; about: string }> = {
  punish: { name: 'Punish a country', about: 'Everybody stops trading with it. Its army gets smaller.' },
  help: { name: 'Support a country', about: 'The council sends it help. It will thank you.' },
  peace: { name: 'Stop the war', about: 'Both sides must stop shooting.' },
  port: { name: `${WORLD.port.name} is ours`, about: 'The council gives the port to you.' },
}
export function whyNoVote(game: Game, m: Motion, n: number) {
  const next = game.world.council + WORLD.council.every
  if (game.day < next) return `The council meets again in ${Math.ceil(next - game.day)} days.`
  if (m === 'port') return game.world.port === 0 ? 'The port is yours already.' : ''
  if (nation(game, n).fallen !== null) return 'You rule this country now.'
  if (m === 'peace' && nation(game, n).war === null) return 'You are not at war with them.'
  return ''
}
export function councilVote(game: Game, m: Motion, n: number): CouncilVote | null {
  if (whyNoVote(game, m, n)) return null
  const w = game.world
  const bad = m === 'punish' ? (w.nations[n - 1].war !== null && w.respect > 45 ? 0.2 : n === 1 ? 0.06 : n === 3 ? -0.2 : 0) : m === 'help' ? 0.12 : m === 'peace' ? 0.18 : -0.08
  const chance = 0.5 + (w.respect - 50) * 0.011 + bad
  const votes = [
    { name: countryName(game, 0), yes: true },
    ...free(game).map((k) => {
      const o = nation(game, k)
      const own = k === n && m !== 'port'
      const yes = own ? m !== 'punish' : m === 'port' && k < 3 ? o.trust > 74 : o.trust + (m === 'help' ? 12 : 0) > 52 || o.ally
      return { name: COUNTRIES[k].name, yes }
    }),
    ...FAR.map((name, i) => ({ name, yes: hash(i * 7 + 1, day(game), n * 13 + m.length) < chance })),
  ]
  const yes = votes.filter((v) => v.yes).length
  const passed = yes > votes.length * WORLD.council.yes
  let now = withWorld(game, { council: day(game) })
  if (!passed) return { game: remember(respect(now, -3), `The world council said no: ${MOTIONS[m].name}.`, false), votes, yes, passed }
  if (m === 'port') now = givePort(now, 0, 'The world council voted for you.')
  else if (m === 'peace') now = makePeace(now, n, 'stop')
  else if (m === 'punish') {
    const o = nation(now, n)
    now = remember(tense(trust(withNation(now, n, { sanction: 'us', deal: false, soldiers: o.soldiers * 0.85, hp: o.war !== null ? Math.max(1, o.hp - 10) : o.hp }), n, -20, 'You turned the whole world against me.'), n, 14), `The world council punished ${COUNTRIES[n].name}.`, true)
  } else now = remember(respect(tense(trust(now, n, 16, 'You spoke for us in the world council.'), n, -10), 4), `The world council helped ${COUNTRIES[n].name}, because you asked.`, true)
  return { game: now, votes, yes, passed }
}

// News that need a decision

export interface Choice {
  text: string
  /** What it does, in a few words. */
  hint: string
  cost?: number
  why?: string
}
export interface Told {
  who: string
  title: string
  text: string
  choices: Choice[]
}
export const addNews = (game: Game, news: Omit<News, 'id' | 'day'>): Game => ({ ...withWorld(game, { news: [...game.world.news, { ...news, id: game.nextId, day: day(game) }], lastNews: day(game) }), nextId: game.nextId + 1 })

const sumText = (n: number) => Math.round(n).toLocaleString('en')
export function tell(game: Game, e: News): Told {
  const [land, leader] = [COUNTRIES[e.from].name, leaderOf(e.from)]
  const other = e.with !== undefined ? COUNTRIES[e.with] : null
  const city = game.cities.find((c) => c.id === e.city)
  switch (e.kind) {
    case 'insult':
      return { who: leader, title: `${leader} called your country weak on TV`, text: `He has ${sumText(knownArmy(game, 1))} soldiers and you have ${sumText(game.gov.soldiers)}. "One good push and they fall over," he said.`, choices: [{ text: 'Ignore it', hint: 'Your people do not like it.' }, { text: 'Insult him back', hint: 'People cheer. He gets angry.' }, { text: 'Move the army to the border', hint: 'He stops talking, but the tension rises.' }] }
    case 'rival':
      return { who: leader, title: `${leader} signed a deal with ${other!.leader}`, text: `${land} will trade with ${other!.name}. It happened because ${nation(game, e.from).trust < 50 ? 'you two are not close any more' : 'nobody offered anything better'}.`, choices: [{ text: 'Call and ask why', hint: 'It may bring you closer.' }, { text: 'Offer a better deal', hint: 'They come back to you.', cost: worth(game, WORLD.gift) }, { text: 'Cut the trade', hint: 'They lose you as a friend.' }] }
    case 'spies':
      return { who: 'Coast guard', title: `Soldiers from ${land} seen near ${city ? `the port of ${city.name}` : WORLD.port.name}`, text: `They came at night and counted your ships. The tension with ${leader} is ${Math.round(game.gov.tension[e.from - 1])} of 100.`, choices: [{ text: 'Defend the port', hint: 'More guards on the walls.', cost: worth(game, WORLD.guards) }, { text: `Warn ${leader}`, hint: 'It works when your army is strong.' }, { text: 'Strike first', hint: `War with ${land} begins today.` }] }
    case 'flood':
      return { who: leader, title: `Flood in ${land}`, text: 'After weeks of heavy rain the river broke its banks. Thousands of people sit on the roofs.', choices: [{ text: 'Send help', hint: `${leader} will never forget it.`, cost: worth(game, WORLD.help) }, { text: 'Do nothing', hint: 'They will not forget that either.' }, { text: 'Attack now', hint: 'They are weak, but the whole world will hate you.' }] }
    case 'secret':
      return { who: 'Your spies', title: 'A letter that you should not see', text: `Madam Zeyra promised ${other!.leader} to look away if ${other!.name} attacks you. On the phone she never said a word about it.`, choices: [{ text: 'Say nothing', hint: 'You know it now, and she does not.' }, { text: 'Ask her on the phone', hint: 'She ends the deal, but she is ashamed.' }, { text: 'Tell the world', hint: 'Everybody hears what she did.' }] }
    case 'debt':
      return { who: leader, title: `${leader} wants the money back`, text: `One year is over. You owe ${land} ${sumText(e.sum!)}.`, choices: [{ text: 'Pay everything', hint: 'A kept word is worth a lot.', cost: e.sum }, { text: 'Ask for half a year more', hint: `It costs a little, and ${leader} is not happy.` }, { text: 'Do not pay', hint: 'Nobody will lend you money soon.' }] }
    case 'demand': {
      const port = game.world.port === 0
      return { who: leader, title: `${leader} wants ${port ? WORLD.port.name : `${sumText(e.sum!)} in gold`}`, text: `"You have ten days. After that my army comes and takes it." The tension is ${Math.round(game.gov.tension[e.from - 1])} of 100.`, choices: [port ? { text: 'Give the port', hint: 'No war, but your people are ashamed.' } : { text: 'Pay', hint: 'No war. Your people are ashamed.', cost: e.sum }, { text: 'Refuse', hint: `War with ${land} begins.` }, { text: 'Call the world council', hint: game.world.respect >= 50 ? 'The world likes you. It may stop them.' : 'The world does not trust you much.' }] }
    }
    case 'peace': {
      const t = terms(game, e.from)
      return { who: leader, title: `${leader} asks for peace`, text: `"${e.from === 1 ? 'You fight better than I thought.' : 'Enough people died.'}" ${t.offer}`, choices: [{ text: 'Agree', hint: t.short }, { text: 'Ask for more', hint: 'You can lose the offer.' }, { text: 'Fight on', hint: 'The war goes on.' }] }
    }
    case 'port':
      return { who: 'World council', title: `Two countries want ${WORLD.port.name}`, text: `The empire left a harbour on the gulf between you and Gulzameen. Queen Ilsa says it is hers. General Varko has no sea at all and wants it too. For now the world council keeps it. It would bring you ${sumText(worth(game, WORLD.port.money))} a day.`, choices: [{ text: 'We want it as well', hint: 'Both of them hear it. The tension rises.' }, { text: 'Stay out of it for now', hint: 'You can still ask for it later.' }, { text: 'Let the Queen have it', hint: 'She becomes a much better friend.' }] }
    case 'rebels':
      return { who: `People of ${land}`, title: `People in ${land} rise against you`, text: 'They burned your flag in the main square. "This is still our land," they shout.', choices: [{ text: 'Send food and doctors', hint: 'They calm down slowly.', cost: worth(game, WAR.land.help.cost) }, { text: 'Let them rule themselves', hint: 'Quiet at once, but only half of the tax.' }, { text: 'Send the army', hint: 'Quiet for some weeks. They hate you more.' }] }
    case 'dam': {
      const farms = riverFarms(game).length
      return { who: leader, title: `${leader} builds a dam on ${RIVER.name}`, text: `The river comes from his mountains. In ${RIVER.dam.days} days the dam is ready, and then ${farms ? `your ${farms} ${farms === 1 ? 'farm' : 'farms'} along the river` : 'every farm that you build along the river'} will get much less water.`, choices: [{ text: 'Pay for the water', hint: 'The gates stay open for you for one year.', cost: worth(game, RIVER.price) }, { text: 'Warn him', hint: strength(game, 1) > 0.55 ? 'Your army is strong enough. He will build a small one.' : 'Your army is weak. He may laugh at you.' }, { text: 'Let him build it', hint: 'No trouble with him, but less food later.' }] }
    }
    case 'water':
      return { who: leader, title: `${leader} asks for more water`, text: `"Your farms drink ${RIVER.name} before it reaches us. My fields are dry, and my people look at me." ${land} is the last country on the river.`, choices: [{ text: 'Share the water', hint: `Your farms on the river grow ${Math.round(RIVER.shared * 100)}% less for one year. She will thank you.` }, { text: 'Sell her the water', hint: `The same, but she pays ${sumText(worth(game, RIVER.price * 0.7))}. She does not like it.` }, { text: 'Say no', hint: 'Your farms keep everything. The tension rises.' }] }
    case 'join':
      return { who: leader, title: `${leader} comes to help you`, text: `${land} is your ally. "You are not alone. My army is on its way."`, choices: [{ text: 'Thank you', hint: `An army of ${land} fights beside you.` }, { text: 'Stay out of this', hint: `${land} stays safe, and thanks you for it.` }] }
  }
}

/** Take a decision. Null when it is not possible. */
export function decide(game: Game, id: number, choice: number): Game | null {
  const e = game.world.news.find((x) => x.id === id)
  if (!e) return null
  const story = tell(game, e)
  const c = story.choices[choice]
  if (!c || (c.cost ?? 0) > game.money) return null
  const n = e.from
  let now = withWorld(game, { news: game.world.news.filter((x) => x !== e), silent: 0 }, -(c.cost ?? 0))
  now = remember(now, `${story.title}. You chose: ${c.text.toLowerCase()}.`)
  const mood = (g: Game, points: number, days = 90) => push(g, { what: 'mood', points, until: g.day + days })
  switch (e.kind) {
    case 'insult':
      if (choice === 0) return mood(trust(now, 1, -2), -4)
      if (choice === 1) return tense(trust(mood(now, 5), 1, -7, 'You insulted me on TV.'), 1, 13)
      return tense(trust(mood(withGov(now, { guard: true }), 3), 1, strength(game, 1) > 0.4 ? 5 : -2, 'You sent soldiers to my border.'), 1, 12)
    case 'rival':
      if (choice === 0) return trust(now, n, 4, 'You called me instead of shouting.')
      if (choice === 1) return trust(withNation(now, n, { deal: nation(now, n).sanction ? false : true }), n, 9, 'You made me a better offer.')
      return tense(trust(withNation(now, n, { deal: false }), n, -14, 'You cut our trade.'), n, 7)
    case 'spies': {
      if (choice === 0) return mood(tense(now, n, -4), 3)
      if (choice === 2) return declare(now, n)
      return strength(game, n) > 0.6 ? trust(tense(now, n, -14), n, 2) : tense(trust(now, n, -6, 'You warned me with empty words.'), n, 7)
    }
    case 'flood':
      if (choice === 0) return respect(tense(trust(now, n, 20, 'You sent help when our river broke its banks.'), n, -10), 7)
      if (choice === 1) return trust(now, n, -7, 'You watched our flood and did nothing.')
      return respect(declare(withNation(now, n, { soldiers: nation(now, n).soldiers * 0.75 }), n), -18)
    case 'secret': {
      const clean = withNation(now, 4, { secret: null })
      if (choice === 0) return now
      if (choice === 1) return tense(trust(clean, 4, 3, 'You found my letter and did not shout.'), 4, -5)
      return respect(tense(trust(clean, 4, -22, 'You read my letter to the whole world.'), 4, 12), 5)
    }
    case 'debt': {
      if (choice === 0) return trust(withNation(now, n, { loan: null }), n, 9, 'You paid back every coin.')
      if (choice === 1) return trust(withNation(now, n, { loan: { sum: Math.round(e.sum! * 1.06), by: day(game) + 180 } }), n, -5, 'You did not pay in time.')
      return respect(tense(trust(withNation(now, n, { loan: null, deal: false }), n, -34, 'You stole my money.'), n, 24), -12)
    }
    case 'demand': {
      if (choice === 0) {
        now = game.world.port === 0 ? givePort(now, n, 'You gave it away without a fight.') : now
        return tense(trust(mood(respect(now, -4), -10, 180), n, 6, 'You gave me what I wanted.'), n, -45)
      }
      if (choice === 1) return declare(now, n, true)
      const likes = hash(day(game), n * 5, 3) < 0.35 + (game.world.respect - 50) * 0.014
      if (likes) return remember(tense(trust(now, n, -6, 'You hid behind the world council.'), n, -34), `The world council told ${COUNTRIES[n].name} to stay at home.`, true)
      return declare(remember(now, 'The world council only talked.', false), n, true)
    }
    case 'peace': {
      const t = terms(game, n)
      if (choice === 0) return makePeace(now, n, t.kind)
      if (choice === 1) return hash(day(game), n, 8) < 0.45 ? makePeace(now, n, t.better) : remember(now, `${leaderOf(n)} said no and left the talks.`, false)
      return now
    }
    case 'port':
      if (choice === 0) return tense(tense(mood(now, 3), 1, 7), 2, 7)
      if (choice === 1) return now
      return trust(givePort(now, 2, 'You left it to the Queen.'), 2, 18, 'You left the port to me.')
    case 'rebels': {
      const o = nation(now, n)
      if (choice === 0) return withNation(now, n, { calm: clamp(o.calm + WAR.land.help.calm * 1.6, 0, 100) })
      if (choice === 1) return withNation(now, n, { free: true, calm: Math.max(o.calm, 62) })
      return respect(withNation(now, n, { calm: clamp(o.calm + 12, 0, 100), trust: Math.max(0, o.trust - 15) }), -8)
    }
    case 'dam': {
      const { takes, small, days } = RIVER.dam
      if (choice === 0) return trust(startDam(now, takes, day(game) + days + RIVER.days), 1, 5, 'You paid for the water like a man of business.')
      if (choice === 2) return trust(startDam(now, takes), 1, 2)
      if (strength(game, 1) > 0.55) return remember(tense(startDam(now, small), 1, 4), 'General Varko builds only a small dam.', true)
      return tense(trust(startDam(now, takes), 1, -6, 'You warned me with empty words.'), 1, 9)
    }
    case 'water':
      if (choice === 2) return tense(trust(now, 4, -11, 'You drank our river dry.'), 4, 9)
      now = withWorld(now, { shares: day(game) + RIVER.days }, choice === 1 ? worth(game, RIVER.price * 0.7) : 0)
      return choice === 0 ? respect(tense(trust(now, 4, 17, 'You shared the river with us.'), 4, -10), 4) : trust(now, 4, -4, 'You sold us our own river.')
    case 'join':
      return choice === 0 ? withNation(now, n, { talked: { ...nation(now, n).talked, join: day(game) } }) : trust(now, n, 4, 'You kept us out of your war.')
  }
}

/** Something real happened outside. Finds the most important story of today. */
function findNews(game: Game): Omit<News, 'id' | 'day'> | null {
  const { gov, world: w } = game
  const luck = (k: number) => hash(day(game), k, game.seed % 991)
  const list: (Omit<News, 'id' | 'day'> & { points: number })[] = []
  const open = free(game).filter((n) => nation(game, n).war === null)
  const lately = (kind: News['kind']) => w.news.some((e) => e.kind === kind)
  if (w.port === null && !gov.asked['news:port'] && game.day > 60) return { kind: 'port', from: 2 }
  for (const n of open) {
    const o = nation(game, n)
    const t = gov.tension[n - 1]
    // The strong only take from those who look weak.
    if (t > WORLD.danger && game.day > o.truce && (strength(game, n) < 1.3 || n === 1)) list.push({ kind: 'demand', from: n, sum: Math.round(Math.max(3000, totalMoney(game) * 25) / 500) * 500, points: 60 + t })
    const port = game.cities.find((c) => c.placed.some((p) => p.kind === 'port'))
    if (t > 46 && (port || w.port === 0)) list.push({ kind: 'spies', from: n, city: port?.id, points: t * 0.5 + luck(n) * 20 })
    if (o.trust < 58 && o.deal === false && n !== 1 && !o.ally) {
      const rival = open.filter((m) => m !== n).sort((a, b) => gov.tension[b - 1] - gov.tension[a - 1])[0]
      if (rival) list.push({ kind: 'rival', from: n, with: rival, points: (60 - o.trust) + luck(n + 9) * 22 })
    }
  }
  if (open.includes(1) && strength(game, 1) < 0.5 && gov.tension[0] > 25) list.push({ kind: 'insult', from: 1, points: gov.tension[0] * 0.5 + luck(3) * 26 })
  if (open.includes(3) && luck(4) > 0.45) list.push({ kind: 'flood', from: 3, points: 18 + luck(5) * 24 })
  if (open.includes(1) && !w.dam && game.day > RIVER.dam.from) list.push({ kind: 'dam', from: 1, points: 24 + gov.tension[0] * 0.3 + luck(7) * 24 })
  if (open.includes(4) && riverFarms(game).length > 1 && w.shares < game.day && luck(8) > 0.4) list.push({ kind: 'water', from: 4, points: 14 + riverFarms(game).length * 3 + luck(9) * 20 })
  if (open.includes(4) && nation(game, 4).secret !== null && luck(6) > 0.6) list.push({ kind: 'secret', from: 4, with: nation(game, 4).secret!, points: 30 })
  const next = list.filter((e) => !lately(e.kind) && game.day - (gov.asked[`news:${e.kind}:${e.from}`] ?? -999) > (e.kind === 'demand' ? 120 : 300)).sort((a, b) => b.points - a.points)[0]
  if (!next) return null
  const { points, ...news } = next
  return news
}

/** One day in the world outside. Only while the player is here. */
export function worldDay(game: Game): Game {
  if (!game.cities.length) return game
  let now = game
  const w = () => now.world
  if (w().trip && now.day >= w().trip!.until) now = comeHome(now)
  const dam = w().dam
  if (dam && !dam.told && now.day >= dam.done) {
    now = withWorld(now, { dam: { ...dam, told: true } })
    const dry = missing(now) > 0
    now = remember(dry ? push(now, { what: 'mood', points: -4, until: now.day + 120 }) : now, dry ? `The dam in Sangistan is ready. ${RIVER.name} carries much less water now.` : 'The dam in Sangistan is ready. The gates are open for you.', !dry)
  }
  // Nobody waits for ever.
  for (const e of w().news) {
    if (now.day - e.day < WORLD.events.wait || !w().news.includes(e)) continue
    const silent = w().silent + 1
    const quiet = { insult: 0, rival: 0, spies: 1, flood: 1, secret: 0, debt: 2, demand: 1, peace: 2, port: 1, rebels: 2, join: 1, dam: 2, water: 2 }[e.kind]
    now = withWorld(decide(now, e.id, quiet) ?? withWorld(now, { news: w().news.filter((x) => x !== e) }), { silent })
    if (silent >= WORLD.events.weak) now = withWorld(remember(push(respect(now, -4), { what: 'mood', points: -9, until: now.day + 150 }), 'People say that you never decide anything. They think you are weak.', false), { silent: 0 })
  }
  for (const n of [1, 2, 3, 4]) {
    const o = nation(now, n)
    if (o.loan && now.day >= o.loan.by && !w().news.some((e) => e.kind === 'debt' && e.from === n)) now = addNews(now, { kind: 'debt', from: n, sum: o.loan.sum })
    if (o.fallen !== null) now = landDay(now, n)
    else {
      const most = GOV.army.power[n - 1] * (1 + (WORLD.growth * now.day) / 360)
      now = withNation(now, n, { soldiers: o.soldiers + (most - o.soldiers) * (o.war !== null ? 0.0015 : 0.004), hp: Math.min(100, o.hp + (o.war !== null ? WAR.heal.war : WAR.heal.peace)) })
      // The Queen leaves when there is nothing to sell to.
      if (n === 2 && o.deal && now.money < 0) now = remember(trust(withNation(now, 2, { deal: false }), 2, -8, 'You have no money left.'), 'Queen Ilsa ended the trade, because you have no money.', false)
      if (n === 4 && o.secret === null && o.war === null && o.trust < 72 && hash(day(now), 41, now.seed % 97) < 0.004) now = withNation(now, 4, { secret: 1 })
    }
  }
  // A friend comes when somebody attacks.
  const enemy = [1, 2, 3, 4].find((n) => nation(now, n).war !== null)
  if (enemy) for (const n of free(now)) if (nation(now, n).ally && nation(now, n).war === null && now.day - (now.gov.asked[`news:join:${n}`] ?? -999) > 200) now = noted(addNews(now, { kind: 'join', from: n, with: enemy }), 'join', n)
  if (!atWar(now) && w().news.length < WORLD.events.most && now.day - w().lastNews >= WORLD.events.every) {
    const next = findNews(now)
    if (next) now = noted(addNews(now, next), next.kind, next.from)
  }
  return now
}
const noted = (game: Game, kind: News['kind'], n: number) => withGov(game, { asked: { ...game.gov.asked, [kind === 'port' ? 'news:port' : `news:${kind}:${n}`]: day(game) } })

/** Captured land: people get used to you slowly, or not at all. */
function landDay(game: Game, n: number): Game {
  const o = nation(game, n)
  const goal = clamp(34 + (game.gov.moods.reduce((a, b) => a + b, 0) / game.gov.moods.length - 50) + (o.free ? 45 : 0) - (game.gov.rule === 'dictator' ? 16 : 0), 0, 100)
  const calm = o.calm + (goal - o.calm) * 0.006
  let now = withNation(game, n, { calm })
  if (calm < WAR.land.rebel) {
    now = withNation(now, n, { fallen: null, calm: 100, free: false, hp: 45, trust: 12, war: null, truce: day(game) + WORLD.truce, soldiers: GOV.army.power[n - 1] * 0.35, talked: {} })
    return remember(push(now, { what: 'mood', points: -9, until: game.day + 150 }), `${COUNTRIES[n].name} is free again. Its people threw your soldiers out.`, false)
  }
  if (calm < WAR.land.rebel * 2.6 && !game.world.news.some((e) => e.kind === 'rebels' && e.from === n) && game.day - (game.gov.asked[`news:rebels:${n}`] ?? -999) > 60) return noted(addNews(now, { kind: 'rebels', from: n }), 'rebels', n)
  return now
}
/** Treat the people of captured land well. */
export function careFor(game: Game, n: number, how: 'help' | 'free'): Game | null {
  const o = nation(game, n)
  if (o.fallen === null) return null
  if (how === 'free') return o.free ? null : remember(withNation(game, n, { free: true, calm: Math.max(o.calm, 62) }), `${COUNTRIES[n].name} has its own small government again, under your flag.`, true)
  if (game.money < worth(game, WAR.land.help.cost)) return null
  return withNation({ ...game, money: game.money - worth(game, WAR.land.help.cost) }, n, { calm: clamp(o.calm + WAR.land.help.calm, 0, 100) })
}
