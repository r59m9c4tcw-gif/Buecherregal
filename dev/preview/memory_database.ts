// Vorschau-Ersatz für lib/database.ts: hält die Bücher nur, bis die Seite neu geladen wird.
import type { Book, Tag } from "../../Buecherregal/lib/types"

const books = new Map<string, Book>()
const tags = new Map<string, Tag>()

export const loadAll = async () => ({ books: [...books.values()], tags: [...tags.values()] })
export const writeBooks = async (list: Book[]) => list.forEach(book => books.set(book.id, book))
export const deleteBook = async (id: string) => void books.delete(id)
export const writeTag = async (tag: Tag) => void tags.set(tag.id, tag)
export const deleteTag = async (id: string) => void tags.delete(id)
export const replaceAll = async () => {}
