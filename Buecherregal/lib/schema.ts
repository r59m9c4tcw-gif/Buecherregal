import { Path } from "scripting"
import { isDay, isYear } from "./dates"
import { fold } from "./query"
import type { Book, BookStatus, Tag } from "./types"
import { APP_VERSION } from "./version"

/**
 * Das Dateiformat der Bücher. Es gilt für die Datei auf dem iPhone und für Sicherungen.
 *
 * Ändert sich, was gespeichert wird (auch nur ein neues Feld):
 *  1. SCHEMA_VERSION um eins erhöhen
 *  2. unter MIGRATIONS den Schritt von der alten zur neuen Nummer ergänzen
 *  3. cleanBook() anpassen
 *  4. eine Beispieldatei der neuen Version nach dev/test/daten legen
 * Vorhandene Schritte und Beispieldateien nie ändern: Es gibt noch Dateien in diesem Format.
 */
export const SCHEMA_VERSION = 3

export type LibraryData = { books: Book[]; tags: Tag[] }

const FORMAT = "buecherregal"

/** Rohe, noch ungeprüfte Daten aus einer Datei */
type Raw = any

/** Schritt n macht aus Format n das Format n + 1. */
const MIGRATIONS: Record<number, (file: Raw) => Raw> = {
  // Bis App 1.1 nannten Sicherungen die Tags beim Namen, die Datei auf dem iPhone nutzte IDs.
  1: file => {
    if (!list(file.tags).some(tag => typeof tag === "string") && !list(file.books).some(book => book?.tags)) {
      return { ...file, format: FORMAT }
    }
    const tags = new Map<string, Tag>()
    const idFor = (name: string) => {
      const key = fold(name.trim())
      const tag = tags.get(key) ?? { id: UUID.string(), name: name.trim() }
      tags.set(key, tag)
      return tag.id
    }
    const idsFor = (names: unknown) =>
      list(names).filter(name => typeof name === "string" && name.trim()).map(idFor)
    idsFor(file.tags)
    const books = list(file.books).map(book =>
      isObject(book) ? { ...book, tagIds: idsFor(book.tags) } : book)
    return { ...file, books, tags: [...tags.values()] }
  },
  // App 1.4: Bücher haben eine Sprache. Bei vorhandenen verrät sie meist die ISBN.
  2: file => ({
    ...file,
    books: list(file.books).map(book => {
      if (!isObject(book)) return book
      const isbn = text(book.isbn)
      return { ...book, language: /^9783/.test(isbn) ? "de" : /^978[01]/.test(isbn) ? "en" : null }
    }),
  }),
}

export class NewerVersionError extends Error {}

/**
 * Liest eine Datei beliebigen Alters und hebt sie auf das aktuelle Format.
 * changed: Der Inhalt musste umgestellt oder repariert werden.
 */
export function readFile(json: string): { data: LibraryData; changed: boolean } {
  let file: Raw = JSON.parse(json)
  if (!isObject(file) || !Number.isInteger(file.version) || file.version < 1 || !Array.isArray(file.books)) {
    throw new Error("Das ist keine Bücherregal-Datei.")
  }
  if (file.version > SCHEMA_VERSION) {
    throw new NewerVersionError("Diese Bücherdaten stammen aus einer neueren Version. Bitte aktualisiere das Skript.")
  }
  const original = file
  for (let version = file.version; version < SCHEMA_VERSION; version++) {
    file = { ...MIGRATIONS[version](file), version: version + 1 }
  }
  if (file.format !== FORMAT) throw new Error("Das ist keine Bücherregal-Datei.")
  const data = clean(file)
  const changed = original.version !== SCHEMA_VERSION ||
    JSON.stringify([file.tags, file.books]) !== JSON.stringify([data.tags, data.books])
  return { data, changed }
}

export function writeFile({ books, tags }: LibraryData): string {
  return JSON.stringify({
    format: FORMAT,
    version: SCHEMA_VERSION,
    app: APP_VERSION,
    savedAt: new Date().toISOString(),
    tags,
    books,
  })
}

// ---------------------------------------------------------------- Prüfen

const isObject = (value: unknown): value is Record<string, any> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const list = (value: unknown): any[] => (Array.isArray(value) ? value : [])
const text = (value: unknown) => (typeof value === "string" ? value : "")
const wholeNumber = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null

/**
 * Prüft jedes Feld einzeln und ersetzt Unbrauchbares durch einen leeren Wert.
 * So bringt eine beschädigte Angabe nie die ganze App zu Fall.
 */
export function clean(raw: { books: unknown; tags: unknown }): LibraryData {
  const tags: Tag[] = []
  const tagIds = new Map<string, string>()
  const names = new Map<string, string>()
  for (const tag of list(raw.tags)) {
    const id = text(tag?.id)
    const name = text(tag?.name).trim()
    if (!id || !name || tagIds.has(id)) continue
    const same = names.get(fold(name))
    tagIds.set(id, same ?? id)
    if (same) continue
    names.set(fold(name), id)
    tags.push({ id, name })
  }

  const seen = new Set<string>()
  const books = list(raw.books).flatMap(item => {
    const book = cleanBook(item, tagIds)
    if (!book) return []
    if (seen.has(book.id)) book.id = UUID.string()
    seen.add(book.id)
    return [book]
  })
  return { books, tags }
}

function cleanBook(raw: Raw, tagIds: Map<string, string>): Book | null {
  if (!isObject(raw)) return null
  const title = text(raw.title).trim()
  // Ohne Titel, aber mit anderem Inhalt: lieber behalten als stillschweigend verlieren.
  if (!title && ![raw.isbn, raw.authors, raw.notes, raw.cover].some(value => text(value))) return null
  const now = Date.now()
  const status: BookStatus = ["read", "reading", "want"].includes(raw.status) ? raw.status : "read"
  const rating = typeof raw.rating === "number" ? Math.round(raw.rating * 2) / 2 : 0
  return {
    id: text(raw.id) || UUID.string(),
    title: title || "Ohne Titel",
    subtitle: text(raw.subtitle),
    authors: text(raw.authors),
    isbn: text(raw.isbn),
    language: ["de", "en", "other"].includes(raw.language) ? raw.language : null,
    publisher: text(raw.publisher),
    year: wholeNumber(raw.year),
    pages: wholeNumber(raw.pages),
    description: text(raw.description),
    cover: text(raw.cover) ? Path.basename(raw.cover) : null,
    status,
    rating: Math.min(5, Math.max(0, rating)),
    startedAt: isDay(raw.startedAt) ? raw.startedAt : null,
    finishedAt: isDay(raw.finishedAt) || isYear(raw.finishedAt) ? raw.finishedAt : null,
    notes: text(raw.notes),
    tagIds: [...new Set(list(raw.tagIds).flatMap(id => tagIds.get(id) ?? []))],
    createdAt: wholeNumber(raw.createdAt) ?? now,
    updatedAt: wholeNumber(raw.updatedAt) ?? now,
  }
}
