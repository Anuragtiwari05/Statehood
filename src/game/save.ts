import { PEOPLE, SERVICE } from './balance'
import { SERVICES } from './builds'
import { SAVE_VERSION, totalPopulation, type City, type Game } from './game'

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

/** The last save, or null when there is none that this version of the game can read. */
export async function readSave(): Promise<SaveFile | null> {
  const file = await run<SaveFile | undefined>('readonly', (s) => s.get('main'))
  if (file?.game?.version !== SAVE_VERSION) return null
  return { ...file, game: upgrade(file.game) }
}

/** Saves from before the city score get everything that the new rules need. */
export function upgrade(old: Game): Game {
  const game = { ...old, railways: old.railways ?? [] }
  if (game.villages !== undefined) return game
  return {
    ...game,
    seed: game.cities[0]?.seed ?? 1,
    villages: Math.max(PEOPLE.villages / 10, PEOPLE.villages - totalPopulation(game)),
    cities: game.cities.map((c) => ({ ...c, peak: c.population, placed: [...c.placed, ...gifts(c)] })),
  }
}

/** Cities from before the services get them for free, as large as they need now. */
function gifts(city: City) {
  if (city.population < SERVICE.small.hospital) return []
  const size = SERVICE.serves.findIndex((n) => n >= city.population * SERVICE.gift) + 1 || SERVICE.serves.length
  return SERVICES.filter((k) => !city.placed.some((p) => p.kind === k)).map((kind) => ({ kind, x: 0, z: 0, turn: 0, paid: 0, size, waiting: true }))
}
