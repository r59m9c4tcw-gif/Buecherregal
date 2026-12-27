import {
  Button, HStack, Image, Menu, NavigationStack, Picker, ProgressView, ScrollView, Spacer, Text,
  TextField, VStack, modifiers, useState,
} from "scripting"
import type { VirtualNode } from "scripting"
import { yearOf } from "../lib/dates"
import { languageSummary, languagesIn } from "../lib/language"
import type { LanguageFilter } from "../lib/language"
import { SORT_LABEL, countBooks, filterBooks } from "../lib/query"
import type { SortKey } from "../lib/query"
import { library, useLibrary } from "../lib/store"
import { STATUS_LABEL } from "../lib/types"
import type { BookStatus } from "../lib/types"
import { AddFlow } from "./add_flow"
import type { AddStart } from "./add_flow"
import { BookGrid, BookRows, useBookPage } from "./books"
import { Chip, ChipRow, EmptyState, Heading, LinkButton, PrimaryButton, languageChips, pageStyle, useSheet } from "./parts"
import { Settings } from "./settings"
import { C } from "./theme"

type Layout = "grid" | "rows"

const SORT_KEY = "sortierung"
const LAYOUT_KEY = "ansicht"

export function ShelfScreen({ onExit }: { onExit: () => void }) {
  const { books, tags, ready, error } = useLibrary()
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<BookStatus | null>(null)
  const [language, setLanguage] = useState<LanguageFilter | null>(null)
  const [tagIds, setTagIds] = useState<string[]>([])
  const [sort, setSort] = useState<SortKey>(() => {
    const saved = Storage.get<SortKey>(SORT_KEY)
    return saved && saved in SORT_LABEL ? saved : "finished"
  })
  const [layout, setLayout] = useState<Layout>(() =>
    Storage.get<Layout>(LAYOUT_KEY) === "rows" ? "rows" : "grid")

  const page = useBookPage()
  const [start, setStart] = useState<AddStart>("scan")
  const addSheet = useSheet(close => <AddFlow start={start} onClose={close} />)
  const settings = useSheet(close => <Settings onClose={close} />)
  const add = (next: AddStart) => {
    setStart(next)
    addSheet.open()
  }

  // Ein gelöschter Tag darf nicht unsichtbar weiterfiltern.
  const activeTags = tagIds.filter(id => library.tag(id))
  const languages = languagesIn(books)
  const activeLanguage = language && languages.length > 1 && languages.includes(language) ? language : null
  const visible = filterBooks(books, tags, { search, status, language: activeLanguage, tagIds: activeTags, sort })
  const filtered = !!search.trim() || !!status || !!activeLanguage || activeTags.length > 0
  const reset = () => {
    setSearch("")
    setStatus(null)
    setLanguage(null)
    setTagIds([])
  }

  const thisYear = new Date().getFullYear()
  const readThisYear = books.filter(book =>
    book.status === "read" && yearOf(book.finishedAt) === thisYear).length

  let content: VirtualNode
  if (error) {
    content = <EmptyState systemImage="exclamationmark.triangle" title="Das Regal lässt sich nicht öffnen" text={error}>
      <LinkButton title="Noch einmal versuchen" action={() => library.load()} />
    </EmptyState>
  } else if (!ready) {
    content = <ProgressView tint={C.accent} frame={{ maxWidth: "infinity" }} padding={{ top: 80 }} />
  } else if (!books.length) {
    content = <EmptyState
      systemImage="books.vertical"
      title="Hier ist noch Platz"
      text="Such ein Buch nach Titel oder fotografiere die ISBN auf der Rückseite. Alle Angaben und das Cover kommen von allein dazu."
    >
      <PrimaryButton title="Erstes Buch suchen" systemImage="magnifyingglass" action={() => add("find")} />
      <LinkButton title="ISBN scannen" systemImage="barcode.viewfinder" action={() => add("scan")} />
      <LinkButton title="Von Hand eintragen" action={() => add("manual")} />
    </EmptyState>
  } else if (!visible.length) {
    content = <EmptyState
      systemImage="magnifyingglass"
      title="Nichts gefunden"
      text="Kein Buch passt zu Suche und Filtern."
    >
      <LinkButton title="Alle Bücher zeigen" action={reset} />
    </EmptyState>
  } else {
    content = layout === "grid"
      ? <BookGrid books={visible} onOpen={page.open} />
      : <BookRows books={visible} onOpen={page.open} />
  }

  return <NavigationStack>
    <ScrollView
      background={C.page}
      scrollDismissesKeyboard="immediately"
      navigationTitle=""
      navigationBarTitleDisplayMode="inline"
      navigationDestination={page.destination}
      sheet={[addSheet.sheet, settings.sheet]}
      toolbar={{
        topBarLeading: <Button title="Schließen" systemImage="xmark" action={onExit} />,
        topBarTrailing: [
          <Button title="Sicherung" systemImage="icloud" action={settings.open} />,
          <Menu title="Buch hinzufügen" systemImage="plus">
            <Button title="Titel oder Autor:in suchen" systemImage="magnifyingglass" action={() => add("find")} />
            <Button title="ISBN scannen" systemImage="barcode.viewfinder" action={() => add("scan")} />
            <Button title="ISBN eingeben" systemImage="keyboard" action={() => add("type")} />
            <Button title="Von Hand eintragen" systemImage="pencil" action={() => add("manual")} />
          </Menu>,
        ],
      }}
    >
      <VStack alignment="leading" spacing={18} modifiers={pageStyle()}>
        <Heading
          subtitle={books.length
            ? countBooks(books.length) + (readThisYear ? ` · ${readThisYear} in diesem Jahr gelesen` : "")
            : undefined}
        >Bücherregal</Heading>

        {books.length
          ? <SearchField value={search} onChanged={setSearch} />
          : null}
        {books.length
          ? <VStack alignment="leading" spacing={10}>
            <ChipRow>
              <Chip title="Alle" selected={!status} action={() => setStatus(null)} />
              {(Object.keys(STATUS_LABEL) as BookStatus[]).map(key =>
                <Chip
                  key={key}
                  title={STATUS_LABEL[key]}
                  selected={status === key}
                  action={() => setStatus(status === key ? null : key)}
                />)}
            </ChipRow>
            {tags.length || languages.length > 1
              ? <ChipRow>
                {languageChips(books, activeLanguage, setLanguage)}
                {tags.map(tag => {
                  const selected = activeTags.includes(tag.id)
                  return <Chip
                    key={tag.id}
                    title={tag.name}
                    systemImage="tag"
                    selected={selected}
                    action={() => setTagIds(selected
                      ? activeTags.filter(id => id !== tag.id)
                      : [...activeTags, tag.id])}
                  />
                })}
              </ChipRow>
              : null}
          </VStack>
          : null}
        {books.length
          ? <HStack>
            <Text font="subheadline" foregroundStyle={C.quiet}>
              {filtered ? [countBooks(visible.length), languageSummary(visible)].filter(Boolean).join(": ") : SORT_LABEL[sort]}
            </Text>
            <Spacer />
            <ViewMenu
              sort={sort}
              layout={layout}
              onSort={next => {
                setSort(next)
                Storage.set(SORT_KEY, next)
              }}
              onLayout={next => {
                setLayout(next)
                Storage.set(LAYOUT_KEY, next)
              }}
            />
          </HStack>
          : null}

        {content}
      </VStack>
    </ScrollView>
  </NavigationStack>
}

function SearchField({ value, onChanged }: { value: string; onChanged: (value: string) => void }) {
  return <HStack
    spacing={9}
    modifiers={modifiers()
      .padding({ horizontal: 14, vertical: 11 })
      .background({ style: C.soft, shape: "capsule" })}
  >
    <Image systemName="magnifyingglass" foregroundStyle={C.quiet} accessibilityHidden />
    <TextField
      title="Suchen"
      prompt="Titel, Autor:in, Tag, Sprache"
      value={value}
      onChanged={onChanged}
      submitLabel="search"
      foregroundStyle={C.ink}
    />
    {value
      ? <Button buttonStyle="plain" accessibilityLabel="Suche leeren" action={() => onChanged("")}>
        <Image systemName="xmark.circle.fill" foregroundStyle={C.quiet} />
      </Button>
      : null}
  </HStack>
}

function ViewMenu({ sort, layout, onSort, onLayout }: {
  sort: SortKey
  layout: Layout
  onSort: (sort: SortKey) => void
  onLayout: (layout: Layout) => void
}) {
  return <Menu
    label={<HStack spacing={5} contentShape="rect">
      <Image systemName="arrow.up.arrow.down" font="caption" foregroundStyle={C.accent} />
      <Text font="subheadline" fontWeight="medium" foregroundStyle={C.accent}>Ansicht</Text>
    </HStack>}
  >
    <Picker title="Darstellung" pickerStyle="inline" value={layout} onChanged={(next: string) => onLayout(next as Layout)}>
      <Text tag="grid">Cover</Text>
      <Text tag="rows">Liste</Text>
    </Picker>
    <Picker title="Sortieren nach" pickerStyle="inline" value={sort} onChanged={(next: string) => onSort(next as SortKey)}>
      {(Object.keys(SORT_LABEL) as SortKey[]).map(key => <Text key={key} tag={key}>{SORT_LABEL[key]}</Text>)}
    </Picker>
  </Menu>
}
