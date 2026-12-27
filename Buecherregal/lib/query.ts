import { monthOf, yearOf } from "./dates"
import { LANGUAGE_LABEL } from "./language"
import type { LanguageFilter } from "./language"
import type { Book, BookStatus, Language, Tag } from "./types"

export type SortKey = "finished" | "added" | "title" | "author" | "rating"

export const SORT_LABEL: Record<SortKey, string> = {
  finished: "Zuletzt gelesen",
  added: "Zuletzt hinzugefügt",
  title: "Titel",
  author: "Autor:in",
  rating: "Bewertung",
}

export type Filter = {
  search: string
  status: BookStatus | null
  language: LanguageFilter | null
  /** Ein Buch muss alle gewählten Tags haben. */
  tagIds: string[]
  sort: SortKey
}

/** Kleinschreibung ohne Akzente, damit "cafe" auch "Café" findet. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
}

const compareText = (a: string, b: string) => {
  const x = fold(a)
  const y = fold(b)
  return x < y ? -1 : x > y ? 1 : 0
}

/** "Der Prozess" wird unter P einsortiert. */
const sortTitle = (title: string) =>
  title.replace(/^(der|die|das|ein|eine|the|a|an)\s+/i, "")

/** Nachname der ersten Person: "Juli Zeh, Simon Urban" → "Zeh" */
function sortAuthor(authors: string): string {
  const first = authors.split(",")[0].trim()
  return first.slice(first.lastIndexOf(" ") + 1)
}

const comparators: Record<SortKey, (a: Book, b: Book) => number> = {
  finished: (a, b) => {
    // Was gerade gelesen wird, steht vorn; Bücher ohne Datum stehen hinten.
    const key = (x: Book) => (x.status === "reading" ? "9999" : x.finishedAt ?? "")
    const x = key(a)
    const y = key(b)
    return x === y ? b.createdAt - a.createdAt : x < y ? 1 : -1
  },
  added: (a, b) => b.createdAt - a.createdAt,
  title: (a, b) => compareText(sortTitle(a.title), sortTitle(b.title)),
  author: (a, b) =>
    // Ohne Angabe ans Ende
    Number(!a.authors) - Number(!b.authors) ||
    compareText(sortAuthor(a.authors), sortAuthor(b.authors)) ||
    compareText(a.title, b.title),
  rating: (a, b) => b.rating - a.rating || compareText(a.title, b.title),
}

export function filterBooks(books: Book[], tags: Tag[], filter: Filter): Book[] {
  const words = fold(filter.search).split(/\s+/).filter(Boolean)
  const tagNames = new Map(tags.map(tag => [tag.id, tag.name]))

  return books
    .filter(book => {
      if (filter.status && book.status !== filter.status) return false
      if (filter.language && (book.language ?? "none") !== filter.language) return false
      if (!filter.tagIds.every(id => book.tagIds.includes(id))) return false
      if (!words.length) return true
      const haystack = fold([
        book.title,
        book.subtitle,
        book.authors,
        book.isbn,
        book.publisher,
        book.language ? LANGUAGE_LABEL[book.language] : "",
        ...book.tagIds.map(id => tagNames.get(id) ?? ""),
      ].join(" "))
      return words.every(word => haystack.includes(word))
    })
    .sort(comparators[filter.sort])
}

const authorNames = (authors: string) =>
  authors.split(",").map(name => ({ name: name.trim(), key: fold(name).replace(/[^\p{L}]/gu, "") })).filter(({ key }) => key)

/**
 * In welcher Sprache zuletzt etwas von dieser Autorin oder diesem Autor gelesen wurde.
 * "J.K. Rowling" und "J. K. Rowling" gelten als dieselbe Person.
 */
export function lastLanguageFor(books: Book[], authors: string): { name: string; language: Language } | null {
  const wanted = authorNames(authors)
  const latest = books
    .filter(book => book.language && book.status !== "want" &&
      authorNames(book.authors).some(({ key }) => wanted.some(person => person.key === key)))
    .sort(comparators.finished)[0]
  if (!latest) return null
  const keys = authorNames(latest.authors).map(({ key }) => key)
  return { name: wanted.find(({ key }) => keys.includes(key))!.name, language: latest.language! }
}

export type YearReview = {
  count: number
  pages: number
  /** Durchschnitt der bewerteten Bücher, null ohne Bewertungen. */
  averageRating: number | null
  /** Bücher pro Monat, Januar bis Dezember. */
  months: number[]
  /** Gelesen in diesem Jahr, Monat aber unbekannt. */
  withoutMonth: number
  favorites: Book[]
}

const finishedBooks = (books: Book[]) =>
  books.filter(book => book.status === "read" && book.finishedAt)

/** Alle Jahre mit gelesenen Büchern, neuestes zuerst. */
export function reviewYears(books: Book[]): number[] {
  const years = new Set(finishedBooks(books).map(book => yearOf(book.finishedAt)!))
  return [...years].sort((a, b) => b - a)
}

/** year = null: alle gelesenen Bücher, auch die ohne Datum. */
export function reviewYear(books: Book[], year: number | null): YearReview {
  const read = year === null
    ? books.filter(book => book.status === "read")
    : finishedBooks(books).filter(book => yearOf(book.finishedAt) === year)
  const rated = read.filter(book => book.rating > 0)
  const months = new Array<number>(12).fill(0)
  let withoutMonth = 0
  for (const book of read) {
    const month = monthOf(book.finishedAt)
    if (month === null) withoutMonth++
    else months[month]++
  }
  return {
    count: read.length,
    pages: read.reduce((sum, book) => sum + (book.pages ?? 0), 0),
    averageRating: rated.length
      ? rated.reduce((sum, book) => sum + book.rating, 0) / rated.length
      : null,
    months,
    withoutMonth,
    favorites: rated
      .filter(book => book.rating >= 4)
      .sort(comparators.rating)
      .slice(0, 6),
  }
}

/** 4 → "4", 4.25 → "4,3" */
export function formatNumber(value: number, digits = 0): string {
  const [whole, fraction] = value.toFixed(digits).split(".")
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ".")
  return fraction && Number(fraction) !== 0 ? `${grouped},${fraction}` : grouped
}

export const countBooks = (n: number) => (n === 1 ? "1 Buch" : `${formatNumber(n)} Bücher`)

/**
 * Tippen auf Stern n: erst n, nochmal tippen → n − ½, nochmal → keine Bewertung.
 */
export function nextRating(current: number, star: number): number {
  if (current === star) return star - 0.5
  if (current === star - 0.5) return 0
  return star
}

/** Statuswechsel im Alltag: "jetzt angefangen" und "gerade ausgelesen" setzen das Datum gleich mit. */
export function withStatus(book: Book, status: BookStatus, today: string): Book {
  if (status === "reading" && book.status === "want") {
    return { ...book, status, startedAt: book.startedAt ?? today }
  }
  if (status === "read") return { ...book, status, finishedAt: book.finishedAt ?? today }
  return { ...book, status }
}
