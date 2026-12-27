// Vorschau-Ersatz für lib/storage.ts: hält die Bücher nur, bis die Seite neu geladen wird.
import type { LibraryData } from "../../Buecherregal/lib/storage"

let data: LibraryData = { books: [], tags: [] }

export const loadAll = async () => data
export const update = async (change: (data: LibraryData) => LibraryData) => (data = change(data))
export const replaceAll = async (next: LibraryData) => void (data = next)
