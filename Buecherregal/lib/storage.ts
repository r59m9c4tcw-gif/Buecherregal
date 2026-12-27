import { Path } from "scripting"
import { coversDirectory, dataDirectory, removeQuietly } from "./covers"
import { fileStamp, toDay } from "./dates"
import { NewerVersionError, clean, readFile, writeFile } from "./schema"
import type { LibraryData } from "./schema"

/**
 * Alle Bücher und Tags stehen in einer JSON-Datei neben dem Cover-Ordner.
 *
 * - Jede Änderung schreibt eine neue Datei mit höherer Nummer und überschreibt nie
 *   eine vorhandene. Bricht das Schreiben ab, gilt einfach weiter der alte Stand.
 * - Der Ordner "Archiv" enthält frühere Stände: einen pro Tag mit Änderungen und
 *   immer einen, bevor ein Update das Format umstellt.
 */

const KEEP = 2
const KEEP_DAYS = 14
const KEEP_UPDATES = 10

const NAME_PATTERN = /^buecher-(\d{8})\.json$/
const DAY_PATTERN = /^Tag (\d{4}-\d{2}-\d{2})\.json$/
const UPDATE_PATTERN = /^Vor Update (\d{4}-\d{2}-\d{2}) .+\.json$/

const fileName = (revision: number) => `buecher-${String(revision).padStart(8, "0")}.json`
const filePath = (revision: number) => Path.join(dataDirectory(), fileName(revision))
const archiveDirectory = () => Path.join(dataDirectory(), "Archiv")

type State = { revision: number; data: LibraryData }

let current: State | null = null
let queue: Promise<unknown> = Promise.resolve()

/** Lese- und Schreibvorgänge laufen streng nacheinander. */
function inOrder<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action)
  queue = result.catch(() => {})
  return result
}

const namesIn = async (folder: string) =>
  (await FileManager.readDirectory(folder)).map(entry => Path.basename(entry))

/** Nummern der vorhandenen Stände, neuester zuerst. */
async function revisions(): Promise<number[]> {
  return (await namesIn(dataDirectory()))
    .flatMap(name => {
      const match = NAME_PATTERN.exec(name)
      return match ? [Number(match[1])] : []
    })
    .sort((a, b) => b - a)
}

/** Liest den neuesten lesbaren Stand, falls er nicht schon im Speicher ist. */
async function read(): Promise<State> {
  const found = await revisions()
  const newest = found[0] ?? 0
  if (current?.revision === newest) return current
  if (!found.length) return (current = { revision: 0, data: { books: [], tags: [] } })

  for (const revision of found) {
    let result: ReturnType<typeof readFile>
    try {
      result = readFile(await FileManager.readAsString(filePath(revision)))
    } catch (error) {
      if (error instanceof NewerVersionError) throw error
      console.log(`${fileName(revision)} ist nicht lesbar: ${error}`)
      continue
    }
    if (!result.changed) return (current = { revision: newest, data: result.data })
    // Das Original kommt ins Archiv, bevor die umgestellte Fassung gespeichert wird.
    await archive(filePath(revision), `Vor Update ${fileStamp(Date.now())}.json`)
    return write(newest + 1, result.data)
  }
  // Nichts Neues schreiben, solange noch etwas zu retten sein könnte.
  throw new Error("Die Bücherdaten sind beschädigt. Unter „Sicherung“ (Wolke oben rechts) kannst du einen früheren Stand zurückholen.")
}

async function write(revision: number, next: LibraryData): Promise<State> {
  const data = clean(next)
  await writeSafely(filePath(revision), writeFile(data))
  current = { revision, data }
  for (const old of (await revisions()).slice(KEEP)) await removeQuietly(filePath(old))
  return current
}

/** Erst fertig schreiben, dann umbenennen: Unter dem richtigen Namen gibt es nie eine halbe Datei. */
async function writeSafely(path: string, content: string): Promise<void> {
  const draft = Path.join(dataDirectory(), "entwurf.json")
  await FileManager.writeAsString(draft, content)
  await FileManager.rename(draft, path)
}

export const loadAll = (): Promise<LibraryData> => inOrder(async () => (await read()).data)

/**
 * Wendet eine Änderung auf den neuesten Stand an und speichert ihn.
 * Der wird vorher geprüft, falls das Skript zweimal geöffnet ist.
 */
export const update = (change: (data: LibraryData) => LibraryData): Promise<LibraryData> =>
  inOrder(async () => {
    const { revision, data } = await read()
    return (await write(revision + 1, change(data))).data
  })

/** Ersetzt alles, auch wenn der bisherige Stand nicht mehr lesbar ist. */
export const replaceAll = (data: LibraryData): Promise<LibraryData> =>
  inOrder(async () => (await write(((await revisions())[0] ?? 0) + 1, data)).data)

// ---------------------------------------------------------------- Frühere Stände

export type EarlierState = { name: string; day: string; beforeUpdate: boolean }

async function archive(source: string, name: string): Promise<void> {
  if (!(await FileManager.exists(archiveDirectory()))) {
    await FileManager.createDirectory(archiveDirectory(), true)
  }
  await writeSafely(Path.join(archiveDirectory(), name), await FileManager.readAsString(source))
}

/** Neueste zuerst. */
export async function earlierStates(): Promise<EarlierState[]> {
  if (!(await FileManager.exists(archiveDirectory()))) return []
  return (await namesIn(archiveDirectory()))
    .flatMap(name => {
      const day = DAY_PATTERN.exec(name)?.[1]
      const update = UPDATE_PATTERN.exec(name)?.[1]
      return day || update ? [{ name, day: (day ?? update)!, beforeUpdate: !day }] : []
    })
    .sort((a, b) => (a.day + a.name < b.day + b.name ? 1 : -1))
}

export async function readEarlierState(name: string): Promise<LibraryData> {
  return readFile(await FileManager.readAsString(Path.join(archiveDirectory(), name))).data
}

/**
 * Beim Start: legt den Stand von heute früh ins Archiv, wenn sich seit dem letzten
 * etwas geändert hat, und räumt auf. Cover bleiben, solange ein Stand sie noch braucht.
 */
export const keepTodaysState = (): Promise<void> => inOrder(async () => {
  const { revision, data } = await read()
  if (!revision || !data.books.length) return
  const name = `Tag ${toDay(Date.now())}.json`
  const days = (await earlierStates()).filter(state => !state.beforeUpdate)
  if (days.some(state => state.name === name)) return
  if (days.length) {
    try {
      const last = await readEarlierState(days[0].name)
      if (JSON.stringify(last) === JSON.stringify(data)) return
    } catch (error) {
      console.log(`${days[0].name} ist nicht lesbar: ${error}`)
    }
  }
  await archive(filePath(revision), name)

  const states = await earlierStates()
  const surplus = [
    ...states.filter(state => !state.beforeUpdate).slice(KEEP_DAYS),
    ...states.filter(state => state.beforeUpdate).slice(KEEP_UPDATES),
  ]
  for (const state of surplus) await removeQuietly(Path.join(archiveDirectory(), state.name))
  await removeUnusedCovers()
})

async function removeUnusedCovers(): Promise<void> {
  const files = [
    ...(await revisions()).map(filePath),
    ...(await earlierStates()).map(state => Path.join(archiveDirectory(), state.name)),
  ]
  let everything = ""
  for (const file of files) everything += await FileManager.readAsString(file)
  for (const cover of await namesIn(coversDirectory())) {
    if (!everything.includes(cover)) await removeQuietly(Path.join(coversDirectory(), cover))
  }
}
