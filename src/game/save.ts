import { SAVE_VERSION, type Game } from './game'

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
  // Saves from before the railways have none.
  return { ...file, game: { ...file.game, railways: file.game.railways ?? [] } }
}
