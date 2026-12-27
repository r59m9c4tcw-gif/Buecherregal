import { Path } from "scripting"
import { dataDirectory } from "./covers"
import type { Book, Tag } from "./types"

/**
 * Alle Bücher und Tags stehen in einer JSON-Datei neben dem Cover-Ordner.
 *
 * Jede Änderung schreibt eine neue Datei mit höherer Nummer und überschreibt
 * nie eine vorhandene. Bricht das Schreiben ab, gilt einfach weiter der alte
 * Stand. Der jeweils vorletzte Stand bleibt als Reserve liegen.
 */

export type LibraryData = { books: Book[]; tags: Tag[] }

type StoredFile = LibraryData & { version: number }

const FILE_VERSION = 1
const KEEP = 2
const NAME_PATTERN = /^buecher-(\d{8})\.json$/

const fileName = (revision: number) => `buecher-${String(revision).padStart(8, "0")}.json`
const filePath = (revision: number) => Path.join(dataDirectory(), fileName(revision))

let current: { revision: number; data: LibraryData } | null = null
let queue: Promise<unknown> = Promise.resolve()

/** Nummern der vorhandenen Stände, neuester zuerst. */
async function revisions(): Promise<number[]> {
  return (await FileManager.readDirectory(dataDirectory()))
    .flatMap(entry => {
      const match = NAME_PATTERN.exec(Path.basename(entry))
      return match ? [Number(match[1])] : []
    })
    .sort((a, b) => b - a)
}

function parse(json: string): LibraryData {
  const file = JSON.parse(json) as StoredFile
  if (file.version > FILE_VERSION) {
    throw new NewerVersionError("Die Bücherdaten stammen aus einer neueren Version. Bitte aktualisiere das Skript.")
  }
  if (!Array.isArray(file.books) || !Array.isArray(file.tags)) throw new Error("Unvollständige Datei")
  return { books: file.books, tags: file.tags }
}

class NewerVersionError extends Error {}

/** Liest den neuesten lesbaren Stand, falls er nicht schon im Speicher ist. */
async function read(): Promise<{ revision: number; data: LibraryData }> {
  const found = await revisions()
  const newest = found[0] ?? 0
  if (current?.revision === newest) return current

  let data: LibraryData | null = found.length ? null : { books: [], tags: [] }
  for (const revision of found) {
    try {
      data = parse(await FileManager.readAsString(filePath(revision)))
      break
    } catch (error) {
      if (error instanceof NewerVersionError) throw error
      console.log(`${fileName(revision)} ist nicht lesbar: ${error}`)
    }
  }
  // Nichts Neues schreiben, solange noch etwas zu retten sein könnte.
  if (!data) throw new Error("Die Bücherdaten sind beschädigt. Du kannst eine Sicherung wiederherstellen.")
  current = { revision: newest, data }
  return current
}

async function write(revision: number, data: LibraryData): Promise<void> {
  const draft = Path.join(dataDirectory(), "entwurf.json")
  const file: StoredFile = { version: FILE_VERSION, ...data }
  await FileManager.writeAsString(draft, JSON.stringify(file))
  await FileManager.rename(draft, filePath(revision))
  current = { revision, data }
  for (const old of (await revisions()).slice(KEEP)) {
    try {
      await FileManager.remove(filePath(old))
    } catch (error) {
      console.log(`Alter Stand nicht gelöscht: ${error}`)
    }
  }
}

/** Lese- und Schreibvorgänge laufen streng nacheinander. */
function inOrder<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action)
  queue = result.catch(() => {})
  return result
}

export const loadAll = (): Promise<LibraryData> => inOrder(async () => (await read()).data)

/**
 * Wendet eine Änderung auf den neuesten Stand an und speichert ihn.
 * Der wird vorher geprüft, falls das Skript zweimal geöffnet ist.
 */
export const update = (change: (data: LibraryData) => LibraryData): Promise<LibraryData> =>
  inOrder(async () => {
    const { revision, data } = await read()
    const next = change(data)
    await write(revision + 1, next)
    return next
  })

/** Ersetzt alles, auch wenn der bisherige Stand nicht mehr lesbar ist. */
export const replaceAll = (data: LibraryData): Promise<void> =>
  inOrder(async () => write(((await revisions())[0] ?? 0) + 1, data))
