import { Path } from "scripting"
import { coverPath, removeQuietly, storeCover, temporaryPath } from "./covers"
import { fileStamp } from "./dates"
import { readFile, writeFile } from "./schema"
import type { LibraryData } from "./schema"
import { readEarlierState } from "./storage"
import { library } from "./store"
import type { Book } from "./types"

/**
 * Eine Sicherung ist eine ZIP-Datei mit "buecher.json" und dem Ordner "Cover".
 * Das Format der JSON-Datei beschreibt schema.ts. Es ist dasselbe wie auf dem iPhone.
 */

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

/** Packt alles in eine temporäre ZIP-Datei. Der Aufrufer räumt sie weg. */
async function writeArchive(): Promise<string> {
  const { books, tags } = library
  const folder = temporaryPath("")
  const archive = temporaryPath(".zip")
  try {
    await FileManager.createDirectory(Path.join(folder, COVERS_NAME), true)
    const covers = await existingCovers(books)
    for (const cover of covers) {
      await FileManager.copyFile(coverPath(cover), Path.join(folder, COVERS_NAME, cover))
    }
    await FileManager.writeAsString(Path.join(folder, JSON_NAME), writeFile({
      tags,
      books: books.map(book => ({ ...book, cover: covers.has(book.cover ?? "") ? book.cover : null })),
    }))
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

type Snapshot = LibraryData & {
  /** Temporärer Ordner einer entpackten Sicherung */
  folder: string | null
  /** Buch-ID → Pfad der Coverdatei */
  covers: Map<string, string>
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
    const { data } = readFile(await FileManager.readAsString(Path.join(root, JSON_NAME)))
    const covers = await coverFiles(data.books, cover => Path.join(root, COVERS_NAME, cover))
    return { ...data, folder, covers }
  } catch (error) {
    await removeQuietly(folder)
    if (error instanceof SyntaxError) throw new Error("Die Sicherung ist beschädigt.")
    throw error
  }
}

/** Ein früherer Stand vom iPhone. Seine Cover liegen noch im normalen Ordner. */
export async function readEarlier(name: string): Promise<Snapshot> {
  const data = await readEarlierState(name)
  return { ...data, folder: null, covers: await coverFiles(data.books, coverPath) }
}

async function coverFiles(books: Book[], pathFor: (cover: string) => string): Promise<Map<string, string>> {
  const covers = new Map<string, string>()
  for (const { id, cover } of books) {
    if (cover && await FileManager.exists(pathFor(cover))) covers.set(id, pathFor(cover))
  }
  return covers
}

async function existingCovers(books: Book[]): Promise<Set<string>> {
  const paths = await coverFiles(books, coverPath)
  return new Set([...paths.values()].map(path => Path.basename(path)))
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

export async function discardSnapshot({ folder }: Snapshot): Promise<void> {
  if (folder) await removeQuietly(folder)
}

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
