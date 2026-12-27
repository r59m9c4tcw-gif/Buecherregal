// Vorschau-Ersatz für lib/storage.ts: hält die Bücher nur, bis die Seite neu geladen wird.
import type { LibraryData } from "../../Buecherregal/lib/schema"

let data: LibraryData = { books: [], tags: [] }

export const loadAll = async () => data
export const update = async (change: (data: LibraryData) => LibraryData) => (data = change(data))
export const replaceAll = async (next: LibraryData) => (data = next)
export const keepTodaysState = async () => {}
export const readEarlierState = async () => data
export const earlierStates = async () => data.books.length
  ? [
    { name: "Tag 2026-12-26.json", day: "2026-12-26", beforeUpdate: false },
    { name: "Vor Update.json", day: "2026-12-26", beforeUpdate: true },
    { name: "Tag 2026-12-21.json", day: "2026-12-21", beforeUpdate: false },
  ]
  : []
