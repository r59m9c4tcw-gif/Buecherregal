import {
  Button, EmptyView, HStack, LazyVGrid, LazyVStack, Spacer, Text, VStack, modifiers, useState,
} from "scripting"
import { formatDay } from "../lib/dates"
import { STATUS_LABEL } from "../lib/types"
import type { Book } from "../lib/types"
import { BookDetail } from "./detail"
import { Cover, Stars } from "./parts"
import { C } from "./theme"

/** Öffnet Bücher als nächste Seite der umgebenden Navigation. */
export function useBookPage() {
  const [id, setId] = useState<string | null>(null)
  const [isPresented, setPresented] = useState(false)
  return {
    open: (bookId: string) => {
      setId(bookId)
      setPresented(true)
    },
    destination: {
      isPresented,
      onChanged: setPresented,
      content: id
        ? <BookDetail key={id} id={id} onClose={() => setPresented(false)} />
        : <EmptyView />,
    },
  }
}

type BooksProps = { books: Book[]; onOpen: (id: string) => void }

export function BookGrid({ books, onOpen }: BooksProps) {
  return <LazyVGrid
    columns={[{ size: { type: "adaptive", min: 98 }, spacing: 18, alignment: "top" }]}
    spacing={24}
  >
    {books.map(book =>
      <Button key={book.id} buttonStyle="plain" action={() => onOpen(book.id)}>
        <VStack alignment="leading" spacing={7} contentShape="rect">
          <Cover book={book} />
          <Text
            font="footnote"
            fontDesign="serif"
            fontWeight="medium"
            lineLimit={2}
            multilineTextAlignment="leading"
            foregroundStyle={C.ink}
          >{book.title}</Text>
          <BookState book={book} />
        </VStack>
      </Button>)}
  </LazyVGrid>
}

function BookState({ book }: { book: Book }) {
  if (book.status !== "read") {
    return <Text font="caption" foregroundStyle={C.accent}>{STATUS_LABEL[book.status]}</Text>
  }
  return book.rating ? <Stars rating={book.rating} /> : <EmptyView />
}

export function BookRows({ books, onOpen }: BooksProps) {
  return <LazyVStack spacing={12}>
    {books.map(book =>
      <Button key={book.id} buttonStyle="plain" action={() => onOpen(book.id)}>
        <HStack
          alignment="top"
          spacing={14}
          modifiers={modifiers()
            .padding(12)
            .background({ style: C.card, shape: { type: "rect", cornerRadius: 16 } })
            .contentShape("rect")}
        >
          <Cover book={book} width={52} />
          <VStack alignment="leading" spacing={4}>
            <Text
              font="headline"
              fontDesign="serif"
              lineLimit={2}
              multilineTextAlignment="leading"
              foregroundStyle={C.ink}
            >{book.title}</Text>
            {book.authors
              ? <Text font="subheadline" lineLimit={1} foregroundStyle={C.quiet}>{book.authors}</Text>
              : null}
            <HStack spacing={8}>
              <BookState book={book} />
              {book.status === "read" && book.finishedAt
                ? <Text font="caption" foregroundStyle={C.quiet}>{formatDay(book.finishedAt)}</Text>
                : null}
            </HStack>
          </VStack>
          <Spacer />
        </HStack>
      </Button>)}
  </LazyVStack>
}
