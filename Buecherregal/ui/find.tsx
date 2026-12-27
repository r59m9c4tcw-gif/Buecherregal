import {
  Button, EmptyView, HStack, Image, LazyVStack, Picker, ProgressView, Spacer, Text, VStack, useRef, useState,
} from "scripting"
import { LANGUAGE_LABEL } from "../lib/language"
import { canSearch, searchBooks } from "../lib/search"
import type { Edition, Query, SearchResult, Work } from "../lib/search"
import { useLibrary } from "../lib/store"
import { Card, Cover, EmptyState, Field, LinkButton, PrimaryButton } from "./parts"
import { C } from "./theme"

const FEW = 3

/** Eingaben und Treffer der Suche. Sie bleiben erhalten, während ein Buch bearbeitet wird. */
export function useFinder() {
  const [query, setQuery] = useState<Query>({ title: "", author: "", language: "all" })
  const [result, setResult] = useState<SearchResult | null>(null)
  const [busy, setBusy] = useState(false)
  const round = useRef(0)

  const run = async (wanted: Query = query) => {
    if (!canSearch(wanted)) return
    const mine = ++round.current
    setBusy(true)
    const next = await searchBooks(wanted)
    // Eine neuere Suche hat Vorrang.
    if (mine !== round.current) return
    setResult(next)
    setBusy(false)
  }
  return { query, setQuery, result, busy, run }
}

export function FindBook({ finder, onPick, onManual }: {
  finder: ReturnType<typeof useFinder>
  onPick: (edition: Edition) => void
  onManual: () => void
}) {
  const { query, setQuery, result, busy, run } = finder
  return <VStack spacing={18}>
    <Card>
      <Field
        label="Titel"
        value={query.title}
        onChanged={title => setQuery({ ...query, title })}
        onSubmit={() => run()}
        autofocus={!result}
      />
      <Field
        label="Autor:in"
        value={query.author}
        onChanged={author => setQuery({ ...query, author })}
        onSubmit={() => run()}
      />
      <Picker
        title="Sprache"
        pickerStyle="segmented"
        value={query.language}
        onChanged={(language: string) => {
          const next = { ...query, language: language as Query["language"] }
          setQuery(next)
          // Steht schon eine Liste da, soll sie gleich zur Auswahl passen.
          if (result || busy) run(next)
        }}
      >
        <Text tag="all">Alle</Text>
        <Text tag="de">{LANGUAGE_LABEL.de}</Text>
        <Text tag="en">{LANGUAGE_LABEL.en}</Text>
      </Picker>
      <Text font="caption" foregroundStyle={C.quiet}>Eins von beidem reicht. Mit beidem wird die Suche genauer.</Text>
    </Card>
    <PrimaryButton title="Suchen" systemImage="magnifyingglass" disabled={busy || !canSearch(query)} action={() => run()} />
    {busy
      ? <ProgressView
        title="Bücher werden gesucht …"
        progressViewStyle="circular"
        tint={C.accent}
        foregroundStyle={C.quiet}
        padding={{ top: 32 }}
      />
      : result
        ? <Results result={result} onPick={onPick} onManual={onManual} />
        : null}
  </VStack>
}

function Results({ result, onPick, onManual }: {
  result: SearchResult
  onPick: (edition: Edition) => void
  onManual: () => void
}) {
  if (result.kind !== "found") {
    const offline = result.kind === "unreachable"
    return <EmptyState
      systemImage={offline ? "exclamationmark.triangle" : "magnifyingglass"}
      title={offline ? "Die Buchsuche ist nicht erreichbar" : "Nichts gefunden"}
      text={offline
        ? "Prüf deine Internetverbindung und versuch es noch einmal."
        : "Prüf die Schreibweise oder lass etwas weg, zum Beispiel den Untertitel oder den Vornamen."}
    >
      <LinkButton title="Von Hand eintragen" systemImage="pencil" action={onManual} />
    </EmptyState>
  }
  const hint = [
    "Tipp auf deine Ausgabe.",
    result.incomplete ? "Eine der beiden Quellen hat nicht geantwortet. Vielleicht fehlen Bücher." : "",
    result.more ? "Es gibt noch mehr Treffer. Mit Titel und Autor:in wird die Liste genauer." : "",
  ].filter(Boolean).join(" ")
  return <LazyVStack spacing={14}>
    <Text font="subheadline" multilineTextAlignment="center" foregroundStyle={C.quiet}>
      {hint}
    </Text>
    {result.works.map(work => <WorkCard key={work.key} work={work} onPick={onPick} />)}
    <LinkButton title="Nicht dabei? Von Hand eintragen" action={onManual} />
  </LazyVStack>
}

function WorkCard({ work, onPick }: { work: Work; onPick: (edition: Edition) => void }) {
  const { books } = useLibrary()
  const [all, setAll] = useState(false)
  // Eine einzelne versteckte Ausgabe lohnt keinen eigenen Knopf.
  const visible = all || work.editions.length <= FEW + 1 ? work.editions : work.editions.slice(0, FEW)
  return <Card>
    <VStack alignment="leading" spacing={3}>
      <Text
        font="title3"
        fontDesign="serif"
        fontWeight="semibold"
        lineLimit={3}
        multilineTextAlignment="leading"
        foregroundStyle={C.ink}
        accessibilityAddTraits="isHeader"
      >{work.title}</Text>
      {work.authors
        ? <Text font="subheadline" lineLimit={2} multilineTextAlignment="leading" foregroundStyle={C.quiet}>{work.authors}</Text>
        : null}
    </VStack>
    {visible.map(edition =>
      <EditionRow
        key={edition.isbn}
        edition={edition}
        owned={books.some(book => book.isbn === edition.isbn)}
        onPick={() => onPick(edition)}
      />)}
    {visible.length < work.editions.length
      ? <LinkButton title={`Alle ${work.editions.length} Ausgaben zeigen`} systemImage="chevron.down" action={() => setAll(true)} />
      : null}
  </Card>
}

function EditionRow({ edition, owned, onPick }: { edition: Edition; owned: boolean; onPick: () => void }) {
  const { isbn, binding, thumbnail, info } = edition
  const about = [info.year, binding, info.language ? LANGUAGE_LABEL[info.language] : ""].filter(Boolean).join(" · ")
  const details = [info.publisher, info.pages ? `${info.pages} Seiten` : ""].filter(Boolean).join(" · ")
  return <Button buttonStyle="plain" action={onPick}>
    <HStack spacing={14} contentShape="rect">
      <Cover book={{ id: isbn, title: info.title, authors: info.authors, cover: null }} url={thumbnail} width={48} />
      <VStack alignment="leading" spacing={3}>
        <Text fontWeight="medium" foregroundStyle={C.ink}>{about || "Ausgabe ohne Jahr"}</Text>
        {details
          ? <Text font="subheadline" lineLimit={2} multilineTextAlignment="leading" foregroundStyle={C.quiet}>{details}</Text>
          : <EmptyView />}
        <Text font="caption" foregroundStyle={owned ? C.accent : C.quiet}>
          {owned ? "Schon im Regal" : `ISBN ${isbn}`}
        </Text>
      </VStack>
      <Spacer />
      <Image systemName="chevron.right" font="caption" foregroundStyle={C.quiet} accessibilityHidden />
    </HStack>
  </Button>
}
