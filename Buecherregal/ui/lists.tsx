import {
  Button, EmptyView, HStack, Image, LazyVStack, Menu, NavigationStack, ScrollView, Spacer, Text,
  VStack, ZStack, modifiers, useState,
} from "scripting"
import { languageSummary, languagesIn } from "../lib/language"
import type { LanguageFilter } from "../lib/language"
import { countBooks, filterBooks } from "../lib/query"
import { library, useLibrary } from "../lib/store"
import type { Book } from "../lib/types"
import { BookGrid, useBookPage } from "./books"
import { ChipRow, Cover, EmptyState, Heading, PrimaryButton, attempt, languageChips, pageStyle, useSheet } from "./parts"
import { C } from "./theme"

const booksIn = (books: Book[], tagId: string) =>
  filterBooks(books, [], { search: "", status: null, language: null, tagIds: [tagId], sort: "finished" })

/** Jeder Tag ist eine Liste. */
export function ListsScreen() {
  const { books, tags } = useLibrary()
  const [openId, setOpenId] = useState<string | null>(null)
  const [isPresented, setPresented] = useState(false)

  const open = (id: string) => {
    setOpenId(id)
    setPresented(true)
  }

  const create = async () => {
    const name = await Dialog.prompt({
      title: "Neue Liste",
      message: "Jede Liste ist ein Tag. Ein Buch kann in mehreren Listen stehen.",
      placeholder: "z. B. Lieblingsbücher",
      cancelLabel: "Abbrechen",
      confirmLabel: "Anlegen",
    })
    if (!name?.trim()) return
    await attempt(async () => open((await library.addTag(name)).id))
  }

  return <NavigationStack>
    <ScrollView
      background={C.page}
      navigationTitle=""
      navigationBarTitleDisplayMode="inline"
      navigationDestination={{
        isPresented,
        onChanged: setPresented,
        content: openId
          ? <ListPage key={openId} id={openId} onClose={() => setPresented(false)} />
          : <EmptyView />,
      }}
      toolbar={{
        topBarTrailing: <Button title="Neue Liste" systemImage="plus" action={create} />,
      }}
    >
      <VStack alignment="leading" spacing={18} modifiers={pageStyle()}>
        <Heading>Listen</Heading>
        {tags.length
          ? <LazyVStack spacing={12}>
            {tags.map(tag => {
              const members = booksIn(books, tag.id)
              return <Button key={tag.id} buttonStyle="plain" action={() => open(tag.id)}>
                <HStack
                  spacing={18}
                  modifiers={modifiers()
                    .padding(16)
                    .background({ style: C.card, shape: { type: "rect", cornerRadius: 20 } })
                    .contentShape("rect")}
                >
                  <CoverFan books={members} />
                  <VStack alignment="leading" spacing={4}>
                    <Text
                      font="title3"
                      fontDesign="serif"
                      fontWeight="semibold"
                      lineLimit={2}
                      multilineTextAlignment="leading"
                      foregroundStyle={C.ink}
                    >{tag.name}</Text>
                    <Text font="subheadline" foregroundStyle={C.quiet}>
                      {members.length ? countBooks(members.length) : "Noch leer"}
                    </Text>
                  </VStack>
                  <Spacer />
                  <Image systemName="chevron.right" font="footnote" foregroundStyle={C.quiet} accessibilityHidden />
                </HStack>
              </Button>
            })}
          </LazyVStack>
          : <EmptyState
            systemImage="square.stack"
            title="Sortier, wie du magst"
            text="Leg Listen an, zum Beispiel „Lieblingsbücher“, „Krimi“ oder „Sommer in Italien“. Ein Buch darf in mehreren stehen."
          >
            <PrimaryButton title="Erste Liste anlegen" systemImage="plus" action={create} />
          </EmptyState>}
      </VStack>
    </ScrollView>
  </NavigationStack>
}

/** Bis zu drei Cover, leicht aufgefächert */
function CoverFan({ books }: { books: Book[] }) {
  const front = books.slice(0, 3)
  return <ZStack frame={{ width: 92, height: 78 }} accessibilityHidden>
    {front.length
      ? front.map((book, i) => {
        const spread = i - (front.length - 1) / 2
        return <ZStack
          key={book.id}
          modifiers={modifiers()
            .rotationEffect(spread * 7)
            .offset({ x: spread * 22, y: Math.abs(spread) * 3 })}
        >
          <Cover book={book} width={46} />
        </ZStack>
      })
      : <Image systemName="square.stack" font={30} foregroundStyle={C.quiet} />}
  </ZStack>
}

function ListPage({ id, onClose }: { id: string; onClose: () => void }) {
  const { books } = useLibrary()
  const tag = library.tag(id)
  const page = useBookPage()
  const [language, setLanguage] = useState<LanguageFilter | null>(null)
  const picker = useSheet(close => <MemberPicker tagId={id} onClose={close} />)
  if (!tag) return <EmptyView />
  const members = booksIn(books, id)
  const languages = languagesIn(members)
  const active = language && languages.length > 1 && languages.includes(language) ? language : null
  const visible = active ? members.filter(book => (book.language ?? "none") === active) : members

  const rename = async () => {
    const name = await Dialog.prompt({
      title: "Liste umbenennen",
      defaultValue: tag.name,
      cancelLabel: "Abbrechen",
      confirmLabel: "Umbenennen",
    })
    if (name?.trim()) await attempt(() => library.renameTag(id, name))
  }

  const remove = async () => {
    const confirmed = await Dialog.confirm({
      title: "Liste löschen?",
      message: `„${tag.name}“ wird gelöscht. Die Bücher bleiben in deinem Regal.`,
      cancelLabel: "Behalten",
      confirmLabel: "Löschen",
    })
    if (!confirmed) return
    onClose()
    await attempt(() => library.removeTag(id))
  }

  return <ScrollView
    background={C.page}
    navigationTitle=""
    navigationBarTitleDisplayMode="inline"
    navigationDestination={page.destination}
    sheet={picker.sheet}
    toolbar={{
      topBarTrailing: [
        <Button title="Bücher auswählen" systemImage="plus" action={picker.open} />,
        <Menu title="Mehr" systemImage="ellipsis">
          <Button title="Umbenennen" systemImage="pencil" action={rename} />
          <Button title="Liste löschen" systemImage="trash" role="destructive" action={remove} />
        </Menu>,
      ],
    }}
  >
    <VStack alignment="leading" spacing={22} modifiers={pageStyle()}>
      <Heading
        subtitle={members.length
          ? [countBooks(members.length), languageSummary(members)].filter(Boolean).join(": ")
          : undefined}
      >{tag.name}</Heading>
      {languages.length > 1 ? <ChipRow>{languageChips(members, active, setLanguage)}</ChipRow> : null}
      {members.length
        ? <BookGrid books={visible} onOpen={page.open} />
        : <EmptyState
          systemImage="book"
          title="Diese Liste ist noch leer"
          text={books.length ? "Such dir Bücher aus deinem Regal aus." : "Sobald Bücher im Regal stehen, kannst du sie hier einsortieren."}
        >
          {books.length ? <PrimaryButton title="Bücher auswählen" action={picker.open} /> : <EmptyView />}
        </EmptyState>}
    </VStack>
  </ScrollView>
}

/** Viele Bücher auf einmal einer Liste zuordnen */
function MemberPicker({ tagId, onClose }: { tagId: string; onClose: () => void }) {
  const { books } = useLibrary()
  const [chosen, setChosen] = useState<string[]>(() =>
    books.filter(book => book.tagIds.includes(tagId)).map(book => book.id))
  const sorted = filterBooks(books, [], { search: "", status: null, language: null, tagIds: [], sort: "title" })

  return <NavigationStack tint={C.accent}>
    <ScrollView
      background={C.page}
      navigationTitle={library.tag(tagId)?.name ?? ""}
      navigationBarTitleDisplayMode="inline"
      toolbar={{
        cancellationAction: <Button title="Abbrechen" action={onClose} />,
        confirmationAction: <Button
          title="Fertig"
          action={async () => {
            if (await attempt(() => library.setTagMembers(tagId, new Set(chosen)))) onClose()
          }}
        />,
      }}
    >
      <LazyVStack spacing={4} modifiers={pageStyle()}>
        {sorted.map(book => {
          const selected = chosen.includes(book.id)
          return <Button
            key={book.id}
            buttonStyle="plain"
            accessibilityAddTraits={selected ? "isSelected" : undefined}
            action={() => {
              HapticFeedback.selection()
              setChosen(selected ? chosen.filter(id => id !== book.id) : [...chosen, book.id])
            }}
          >
            <HStack spacing={14} modifiers={modifiers().padding({ vertical: 8 }).contentShape("rect")}>
              <Cover book={book} width={40} />
              <VStack alignment="leading" spacing={2}>
                <Text
                  fontDesign="serif"
                  fontWeight="medium"
                  lineLimit={2}
                  multilineTextAlignment="leading"
                  foregroundStyle={C.ink}
                >{book.title}</Text>
                {book.authors
                  ? <Text font="footnote" lineLimit={1} foregroundStyle={C.quiet}>{book.authors}</Text>
                  : null}
              </VStack>
              <Spacer />
              <Image
                systemName={selected ? "checkmark.circle.fill" : "circle"}
                font="title3"
                foregroundStyle={selected ? C.accent : C.quiet}
              />
            </HStack>
          </Button>
        })}
      </LazyVStack>
    </ScrollView>
  </NavigationStack>
}
