import { PEOPLE, POLITICS, SERVICE } from './balance'
import { giveDesigns } from './bridges'
import { SERVICES } from './builds'
import { SAVE_VERSION, totalPopulation, type City, type Game } from './game'
import { newGov, type Gov } from './gov'
import { firstMinisters } from './ministers'
import { newWorld } from './nations'
import { firstTrain, levelFor } from './timetable'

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

export const writeSave = (game: Game, savedAt = Date.now()) => {
  keep({ game, savedAt })
  return run('readwrite', (s) => s.put({ game, savedAt } satisfies SaveFile, 'main'))
}
export const deleteSave = () => {
  if (FOLDER) fetch(FOLDER, { method: 'DELETE' }).catch(() => {})
  return run('readwrite', (s) => s.delete('main'))
}

/** On the player's own computer the game keeps a second copy in the folder "saves". */
const FOLDER = import.meta.env?.DEV ? '/__save' : ''
let kept = 0
function keep(file: SaveFile) {
  if (!FOLDER || !file.game.cities.length || Date.now() - kept < 15_000) return
  kept = Date.now()
  fetch(FOLDER, { method: 'POST', body: JSON.stringify(file) }).catch(() => {})
}
async function readKept(): Promise<SaveFile | undefined> {
  if (!FOLDER) return
  try {
    const answer = await fetch(FOLDER)
    return answer.ok ? await answer.json() : undefined
  } catch {
    return undefined
  }
}

/** The country as it was on the day before a war. */
export const writePeace = (game: Game) => run('readwrite', (s) => s.put(game, 'peace'))
export const readPeace = async () => {
  const game = await run<Game | undefined>('readonly', (s) => s.get('peace'))
  return game?.version === SAVE_VERSION ? upgrade(game) : null
}

/** The last save, or null when there is none that this version of the game can read. */
export async function readSave(): Promise<SaveFile | null> {
  // The second copy helps when the browser has lost its own.
  const file = (await run<SaveFile | undefined>('readonly', (s) => s.get('main')).catch(() => undefined)) ?? (await readKept())
  if (file?.game?.version !== SAVE_VERSION) return null
  return { ...file, game: upgrade(file.game) }
}

/** Saves from before the city score get everything that the new rules need. */
export function upgrade(old: Game): Game {
  // Governments from before the elections get their first one in a year at the earliest.
  const gov = { ...newGov(), nextElection: Math.max(POLITICS.every, Math.floor(old.day) + 360), ...((old.gov ?? pastOf(old)) as Partial<Gov>) }
  gov.ministers = firstMinisters(gov.moods.length, Math.floor(old.day), old.gov?.ministers)
  const railways = old.railways ?? []
  // Lines from before the timetable get their normal train.
  // Stations and airports from before the levels keep what they had.
  const levels = (c: City): City => {
    const old = c.placed.some((p) => (p.kind === 'station' || p.kind === 'airport') && !p.size)
    const lines = () => railways.filter((r) => r.a === c.id || r.b === c.id).length
    return old ? { ...c, placed: c.placed.map((p) => (p.size ? p : p.kind === 'station' ? { ...p, size: levelFor(lines()) } : p.kind === 'airport' ? { ...p, size: 2 } : p)) } : c
  }
  const game = giveDesigns({ ...old, cities: old.cities.map(levels), railways, trains: old.trains ?? railways.map(firstTrain), works: old.works ?? [], gov, world: { ...newWorld(), ...old.world } })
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
