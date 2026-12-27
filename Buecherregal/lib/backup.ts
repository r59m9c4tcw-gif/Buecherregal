import { Path } from "scripting"
import { coverPath, removeQuietly, storeCover, temporaryPath } from "./covers"
import { fileStamp, isDay, isYear } from "./dates"
import { fold } from "./query"
import { library } from "./store"
import type { Book, BookStatus, Tag } from "./types"

/**
 * Eine Sicherung ist eine ZIP-Datei mit "buecher.json" und dem Ordner "Cover".
 * Das Format ist absichtlich einfach, damit die Daten auch ohne diese App lesbar sind.
 */

const FORMAT = "buecherregal"
const FORMAT_VERSION = 1
const JSON_NAME = "buecher.json"
const COVERS_NAME = "Cover"
const FOLDER_NAME = "Bücherregal Sicherungen"
const KEEP = 10

const NAME_PATTERN = /^Buecherregal (\d{4}-\d{2}-\d{2}) (\d{2})\.(\d{2})\.\d{2}\.zip$/

const LAST_BACKUP_KEY = "letzteSicherung"
const AUTOMATIC_KEY = "automatischSichern"
const DAY = 24 * 60 * 60 * 1000

export type BackupFile = { name: string; path: string; label: string }

export const isICloudAvailable = () => FileManager.isiCloudEnabled

export const lastBackup = () => Storage.get<number>(LAST_BACKUP_KEY)

export const isAutomatic = () => Storage.get<boolean>(AUTOMATIC_KEY) === true

export const setAutomatic = (value: boolean) => Storage.set(AUTOMATIC_KEY, value)

const iCloudFolder = () => Path.join(FileManager.iCloudDocumentsDirectory, FOLDER_NAME)

const newName = () => `Buecherregal ${fileStamp(Date.now())}.zip`

type StoredBook = Omit<Book, "tagIds"> & { tags: string[] }

/** Packt alles in eine temporäre ZIP-Datei. Der Aufrufer räumt sie weg. */
async function writeArchive(): Promise<string> {
  const { books, tags } = library
  const folder = temporaryPath("")
  const archive = temporaryPath(".zip")
  const tagNames = new Map(tags.map(tag => [tag.id, tag.name]))
  try {
    await FileManager.createDirectory(Path.join(folder, COVERS_NAME), true)
    const stored: StoredBook[] = []
    for (const { tagIds, ...book } of books) {
      let cover = book.cover
      if (cover) {
        if (await FileManager.exists(coverPath(cover))) {
          await FileManager.copyFile(coverPath(cover), Path.join(folder, COVERS_NAME, cover))
        } else {
          cover = null
        }
      }
      stored.push({ ...book, cover, tags: tagIds.flatMap(id => tagNames.get(id) ?? []) })
    }
    await FileManager.writeAsString(Path.join(folder, JSON_NAME), JSON.stringify({
      format: FORMAT,
      version: FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      tags: tags.map(tag => tag.name),
      books: stored,
    }, null, 2))
    await FileManager.zip(folder, archive)
    return archive
  } catch (error) {
    await removeQuietly(archive)
    throw error
  } finally {
    await removeQuietly(folder)
  }
}

export async function backupToICloud(): Promise<void> {
  if (!isICloudAvailable()) throw new Error("iCloud ist nicht verfügbar.")
  const archive = await writeArchive()
  try {
    const folder = iCloudFolder()
    if (!(await FileManager.exists(folder))) await FileManager.createDirectory(folder, true)
    const target = Path.join(folder, newName())
    await FileManager.copyFile(archive, target)
    if (!(await FileManager.exists(target))) {
      throw new Error("Die Sicherung ist nicht in iCloud angekommen.")
    }
  } finally {
    await removeQuietly(archive)
  }
  Storage.set(LAST_BACKUP_KEY, Date.now())
}

/** Löscht ältere Sicherungen, die letzten zehn bleiben. */
export async function pruneBackups(): Promise<void> {
  for (const old of (await listBackups()).slice(KEEP)) await removeQuietly(old.path)
}

/** Höchstens einmal am Tag, und nur wenn sich seit der letzten Sicherung etwas geändert hat. */
export async function backupIfDue(): Promise<void> {
  if (!isAutomatic() || !isICloudAvailable() || !library.ready || !library.books.length) return
  const last = lastBackup() ?? 0
  if (Date.now() - last < DAY) return
  if (!library.books.some(book => book.updatedAt > last)) return
  try {
    await backupToICloud()
    await pruneBackups()
  } catch (error) {
    console.log(`Automatische Sicherung: ${error}`)
  }
}

/** Speichert über den Dateien-Dialog an einem Ort nach Wahl. false = abgebrochen. */
export async function exportToFiles(): Promise<boolean> {
  const archive = await writeArchive()
  try {
    const saved = await DocumentPicker.exportFiles({
      files: [{ data: await FileManager.readAsData(archive), name: newName() }],
    })
    return saved.length > 0
  } finally {
    await removeQuietly(archive)
  }
}

/** Sicherungen in iCloud, neueste zuerst. */
export async function listBackups(): Promise<BackupFile[]> {
  if (!isICloudAvailable() || !(await FileManager.exists(iCloudFolder()))) return []
  const names = (await FileManager.readDirectory(iCloudFolder()))
    // Noch nicht geladene iCloud-Dateien heißen auf dem Gerät ".Name.icloud".
    .map(entry => Path.basename(entry).replace(/^\.(.+)\.icloud$/, "$1").normalize("NFC"))
  return [...new Set(names)]
    .filter(name => NAME_PATTERN.test(name))
    .sort()
    .reverse()
    .map(name => {
      const [, day, hours, minutes] = NAME_PATTERN.exec(name)!
      const [y, m, d] = day.split("-").map(Number)
      return {
        name,
        path: Path.join(iCloudFolder(), name),
        label: `${d}.${m}.${y}, ${hours}:${minutes} Uhr`,
      }
    })
}

// ---------------------------------------------------------------- Wiederherstellen

type Snapshot = {
  folder: string
  books: Book[]
  tags: Tag[]
  /** Buch-ID → Pfad der Coverdatei in der entpackten Sicherung */
  covers: Map<string, string>
}

const text = (value: unknown) => (typeof value === "string" ? value : "")
const wholeNumber = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null

/** Prüft jedes Feld einzeln, damit eine beschädigte Datei nichts kaputt macht. */
export function parseSnapshot(json: unknown): {
  books: (Book & { coverName: string | null })[]
  tags: Tag[]
} {
  const root = json as { format?: unknown; version?: unknown; books?: unknown; tags?: unknown }
  if (!root || root.format !== FORMAT || !Array.isArray(root.books)) {
    throw new Error("Das ist keine Bücherregal-Sicherung.")
  }
  if (typeof root.version !== "number" || root.version > FORMAT_VERSION) {
    throw new Error("Die Sicherung stammt aus einer neueren Version. Bitte aktualisiere das Skript.")
  }

  const tags = new Map<string, Tag>()
  const tagFor = (name: string): string | null => {
    const clean = name.trim()
    if (!clean) return null
    const key = fold(clean)
    let tag = tags.get(key)
    if (!tag) tags.set(key, tag = { id: UUID.string(), name: clean })
    return tag.id
  }
  if (Array.isArray(root.tags)) root.tags.forEach(name => tagFor(text(name)))

  const now = Date.now()
  const seen = new Set<string>()
  const books = root.books.flatMap((raw: any) => {
    const title = text(raw?.title).trim()
    if (!title) return []
    let id = text(raw.id) || UUID.string()
    if (seen.has(id)) id = UUID.string()
    seen.add(id)
    const status: BookStatus = ["read", "reading", "want"].includes(raw.status) ? raw.status : "read"
    const rating = typeof raw.rating === "number" ? Math.round(raw.rating * 2) / 2 : 0
    const names: unknown[] = Array.isArray(raw.tags) ? raw.tags : []
    return [{
      id,
      title,
      subtitle: text(raw.subtitle),
      authors: text(raw.authors),
      isbn: text(raw.isbn),
      publisher: text(raw.publisher),
      year: wholeNumber(raw.year),
      pages: wholeNumber(raw.pages),
      description: text(raw.description),
      cover: null,
      coverName: text(raw.cover) ? Path.basename(text(raw.cover)) : null,
      status,
      rating: Math.min(5, Math.max(0, rating)),
      startedAt: isDay(raw.startedAt) ? raw.startedAt : null,
      finishedAt: isDay(raw.finishedAt) || isYear(raw.finishedAt) ? raw.finishedAt : null,
      notes: text(raw.notes),
      tagIds: [...new Set(names.map(name => tagFor(text(name))).filter((id): id is string => !!id))],
      createdAt: wholeNumber(raw.createdAt) ?? now,
      updatedAt: wholeNumber(raw.updatedAt) ?? now,
    }]
  })
  return { books, tags: [...tags.values()] }
}

/** Entpackt und prüft eine Sicherung, ohne schon etwas zu ändern. */
export async function readBackup(path: string): Promise<Snapshot> {
  if (FileManager.isFileStoredIniCloud(path) && !FileManager.isiCloudFileDownloaded(path)) {
    if (!(await FileManager.downloadFileFromiCloud(path))) {
      throw new Error("Die Sicherung konnte nicht aus iCloud geladen werden. Bist du online?")
    }
  }
  const folder = temporaryPath("")
  try {
    await FileManager.createDirectory(folder, true)
    await FileManager.unzip(path, folder)
    const root = await findRoot(folder)
    const json = JSON.parse(await FileManager.readAsString(Path.join(root, JSON_NAME)))
    const { books, tags } = parseSnapshot(json)
    const covers = new Map<string, string>()
    for (const book of books) {
      if (!book.coverName) continue
      const cover = Path.join(root, COVERS_NAME, book.coverName)
      if (await FileManager.exists(cover)) covers.set(book.id, cover)
    }
    return { folder, tags, covers, books: books.map(({ coverName, ...book }) => book) }
  } catch (error) {
    await removeQuietly(folder)
    if (error instanceof SyntaxError) throw new Error("Die Sicherung ist beschädigt.")
    throw error
  }
}

/** Je nach ZIP-Programm liegt der Inhalt direkt oder in einem Unterordner. */
async function findRoot(folder: string): Promise<string> {
  if (await FileManager.exists(Path.join(folder, JSON_NAME))) return folder
  for (const entry of await FileManager.readDirectory(folder)) {
    const candidate = Path.join(folder, Path.basename(entry))
    if (await FileManager.exists(Path.join(candidate, JSON_NAME))) return candidate
  }
  throw new Error("Das ist keine Bücherregal-Sicherung.")
}

export const discardSnapshot = (snapshot: Snapshot) => removeQuietly(snapshot.folder)

/**
 * Ersetzt den Bestand durch die Sicherung. Vorher wird der jetzige Stand
 * gesichert; klappt das nicht, bleibt alles, wie es ist.
 */
export async function restore(snapshot: Snapshot): Promise<void> {
  if (library.books.length) await saveCurrentState()
  const added: string[] = []
  try {
    const books: Book[] = []
    for (const book of snapshot.books) {
      const source = snapshot.covers.get(book.id)
      const cover = source ? await storeCover(source) : null
      if (cover) added.push(cover)
      books.push({ ...book, cover })
    }
    await library.replace(books, snapshot.tags)
  } catch (error) {
    for (const cover of added) await removeQuietly(coverPath(cover))
    throw error
  }
}

async function saveCurrentState(): Promise<void> {
  if (isICloudAvailable()) return backupToICloud()
  const archive = await writeArchive()
  try {
    const folder = Path.join(FileManager.documentsDirectory, FOLDER_NAME)
    if (!(await FileManager.exists(folder))) await FileManager.createDirectory(folder, true)
    await FileManager.copyFile(archive, Path.join(folder, newName()))
  } finally {
    await removeQuietly(archive)
  }
}
