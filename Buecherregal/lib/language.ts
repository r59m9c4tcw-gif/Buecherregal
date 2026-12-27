import type { Book, Language } from "./types"

export const LANGUAGE_LABEL: Record<Language, string> = {
  de: "Deutsch",
  en: "Englisch",
  other: "Andere",
}

/** Kürzel für enge Stellen */
export const LANGUAGE_SHORT: Record<Language, string> = { de: "DE", en: "EN", other: "···" }

export const LANGUAGES = Object.keys(LANGUAGE_LABEL) as Language[]

/** Filterwert, "none" = Bücher ohne Angabe */
export type LanguageFilter = Language | "none"

export const languageFilterLabel = (value: LanguageFilter) =>
  value === "none" ? "Ohne Sprache" : LANGUAGE_LABEL[value]

/** Sprachkürzel der Kataloge: "ger", "de", "en-GB" … */
export function languageFromCode(code: unknown): Language | null {
  const value = String(code ?? "").toLowerCase().split("-")[0]
  if (!value || ["und", "zxx", "mul", "mis"].includes(value)) return null
  if (["de", "ger", "deu"].includes(value)) return "de"
  return ["en", "eng"].includes(value) ? "en" : "other"
}

/**
 * Notlösung, wenn kein Katalog die Sprache nennt: 978-3 steht für den deutschsprachigen,
 * 978-0 und 978-1 für den englischsprachigen Raum. Bei allen anderen lieber nichts behaupten.
 */
export function languageOfIsbn(isbn: string): Language | null {
  if (isbn.startsWith("9783")) return "de"
  return /^978[01]/.test(isbn) ? "en" : null
}

/** Welche Sprachen vorkommen, in fester Reihenfolge */
export function languagesIn(books: Book[]): LanguageFilter[] {
  const found = new Set(books.map(book => book.language ?? "none"))
  return [...LANGUAGES, "none" as const].filter(value => found.has(value))
}

/** "3 Englisch, 1 Deutsch", häufigste zuerst. Leer, wenn keine Sprache bekannt ist. */
export function languageSummary(books: Book[]): string {
  return LANGUAGES
    .map(language => ({ language, count: books.filter(book => book.language === language).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
    .map(({ language, count }) => `${count} ${LANGUAGE_LABEL[language]}`)
    .join(", ")
}
