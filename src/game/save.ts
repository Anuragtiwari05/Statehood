import { PEOPLE, POLITICS, SERVICE } from './balance'
import { SERVICES } from './builds'
import { SAVE_VERSION, totalPopulation, type City, type Game } from './game'
import { newGov, type Gov } from './gov'
import { newWorld } from './nations'
import { firstTrain } from './timetable'

export interface SaveFile {
  game: Game
  /** Real time of the save, for working out how long the player was away. */
  savedAt: number
}

const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const request = indexedDB.open('statehood', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('saves')
    request.onsuccess = () => done(request.result)
    request.onerror = () => fail(request.error)
  })

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  try {
    return await new Promise<T>((done, fail) => {
      const tx = db.transaction('saves', mode)
      const request = work(tx.objectStore('saves'))
      tx.oncomplete = () => done(request.result)
      tx.onerror = tx.onabort = () => fail(tx.error)
    })
  } finally {
    db.close()
  }
}

export const writeSave = (game: Game, savedAt = Date.now()) => run('readwrite', (s) => s.put({ game, savedAt } satisfies SaveFile, 'main'))
export const deleteSave = () => run('readwrite', (s) => s.delete('main'))

/** The country as it was on the day before a war. */
export const writePeace = (game: Game) => run('readwrite', (s) => s.put(game, 'peace'))
export const readPeace = async () => {
  const game = await run<Game | undefined>('readonly', (s) => s.get('peace'))
  return game?.version === SAVE_VERSION ? upgrade(game) : null
}

/** The last save, or null when there is none that this version of the game can read. */
export async function readSave(): Promise<SaveFile | null> {
  const file = await run<SaveFile | undefined>('readonly', (s) => s.get('main'))
  if (file?.game?.version !== SAVE_VERSION) return null
  return { ...file, game: upgrade(file.game) }
}

/** Saves from before the city score get everything that the new rules need. */
export function upgrade(old: Game): Game {
  // Governments from before the elections get their first one in a year at the earliest.
  const gov = { ...newGov(), nextElection: Math.max(POLITICS.every, Math.floor(old.day) + 360), ...((old.gov ?? pastOf(old)) as Partial<Gov>) }
  const railways = old.railways ?? []
  // Lines from before the timetable get their normal train.
  const game = { ...old, railways, trains: old.trains ?? railways.map(firstTrain), works: old.works ?? [], gov, world: old.world ?? newWorld() }
  if (game.villages !== undefined) return game
  return {
    ...game,
    seed: game.cities[0]?.seed ?? 1,
    villages: Math.max(PEOPLE.villages / 10, PEOPLE.villages - totalPopulation(game)),
    cities: game.cities.map((c) => ({ ...c, peak: c.population, placed: [...c.placed, ...gifts(c)] })),
  }
}

/** The history book of a country from before there was one. */
function pastOf(game: Game) {
  const gov = newGov()
  const name = (id: number) => game.cities.find((c) => c.id === id)?.name
  const past = [
    ...game.cities.map((c) => ({ day: Math.floor(c.foundedDay), text: c.capital ? `${c.name} is founded. It is the capital.` : `${c.name} is founded.`, good: true })),
    ...(game.railways ?? []).map((r) => ({ day: Math.floor(r.day), text: `The railway joins ${name(r.a)} and ${name(r.b)}.`, good: true })),
  ].sort((a, b) => a.day - b.day)
  return { ...gov, history: [...gov.history, ...past], lastLetter: Math.floor(game.day) - 10, budgetYear: -1 }
}

/** Cities from before the services get them for free, as large as they need now. */
function gifts(city: City) {
  if (city.population < SERVICE.small.hospital) return []
  const size = SERVICE.serves.findIndex((n) => n >= city.population * SERVICE.gift) + 1 || SERVICE.serves.length
  return SERVICES.filter((k) => !city.placed.some((p) => p.kind === k)).map((kind) => ({ kind, x: 0, z: 0, turn: 0, paid: 0, size, waiting: true }))
}
