import {
  HStack, NavigationStack, RoundedRectangle, ScrollView, Text, VStack, modifiers, useState,
} from "scripting"
import { formatNumber, reviewYear, reviewYears } from "../lib/query"
import { useLibrary } from "../lib/store"
import { BookGrid, useBookPage } from "./books"
import { Card, Chip, ChipRow, EmptyState, Heading, pageStyle } from "./parts"
import { C } from "./theme"

const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]
const MONTH_NAMES = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
]

export function ReviewScreen() {
  const { books } = useLibrary()
  const page = useBookPage()
  const years = reviewYears(books)
  // undefined: noch nichts gewählt, also das neueste Jahr; null: alle Jahre
  const [chosen, setChosen] = useState<number | null | undefined>(undefined)
  const year = chosen === undefined || (chosen !== null && !years.includes(chosen))
    ? years[0] ?? null
    : chosen
  const review = reviewYear(books, year)

  return <NavigationStack>
    <ScrollView
      background={C.page}
      navigationTitle=""
      navigationBarTitleDisplayMode="inline"
      navigationDestination={page.destination}
    >
      <VStack alignment="leading" spacing={18} modifiers={pageStyle()}>
        <Heading>Rückblick</Heading>
        {years.length
          ? <ChipRow>
            {years.map(item =>
              <Chip key={String(item)} title={String(item)} selected={item === year} action={() => setChosen(item)} />)}
            <Chip title="Alle Jahre" selected={year === null} action={() => setChosen(null)} />
          </ChipRow>
          : null}

        {review.count
          ? <VStack alignment="leading" spacing={18}>
            <Card>
              <HStack alignment="lastTextBaseline" spacing={10}>
                <Text font={56} fontDesign="serif" fontWeight="semibold" foregroundStyle={C.accent}>
                  {formatNumber(review.count)}
                </Text>
                <Text font="title3" fontDesign="serif" foregroundStyle={C.ink}>
                  {review.count === 1 ? "Buch gelesen" : "Bücher gelesen"}
                </Text>
              </HStack>
              {summary(review.pages, review.averageRating)
                ? <Text foregroundStyle={C.quiet}>{summary(review.pages, review.averageRating)!}</Text>
                : null}
            </Card>
            {review.withoutMonth < review.count
              ? <Card title="Über das Jahr">
                <MonthChart months={review.months} />
                {review.withoutMonth
                  ? <Text font="caption" foregroundStyle={C.quiet}>
                    {`Dazu ${review.withoutMonth === 1 ? "ein Buch" : `${review.withoutMonth} Bücher`} ohne genaues Datum`}
                  </Text>
                  : null}
              </Card>
              : null}
            {review.favorites.length
              ? <VStack alignment="leading" spacing={14}>
                <Text font="title3" fontDesign="serif" fontWeight="semibold" foregroundStyle={C.ink}>
                  Am liebsten gelesen
                </Text>
                <BookGrid books={review.favorites} onOpen={page.open} />
              </VStack>
              : null}
          </VStack>
          : <EmptyState
            systemImage="sun.max"
            title="Dein Lesejahr beginnt"
            text="Sobald du gelesene Bücher einträgst, siehst du hier, was dich durchs Jahr begleitet hat."
          />}
      </VStack>
    </ScrollView>
  </NavigationStack>
}

function summary(pages: number, average: number | null): string | null {
  return [
    pages ? `${formatNumber(pages)} Seiten` : "",
    average ? `im Schnitt ${formatNumber(average, 1)} Sterne` : "",
  ].filter(Boolean).join(" · ") || null
}

const CHART_HEIGHT = 96

function MonthChart({ months }: { months: number[] }) {
  const highest = Math.max(...months, 1)
  return <HStack alignment="bottom" spacing={5}>
    {months.map((count, i) =>
      <VStack
        key={String(i)}
        spacing={5}
        frame={{ maxWidth: "infinity" }}
        accessibilityElement="ignore"
        accessibilityLabel={`${MONTH_NAMES[i]}: ${count}`}
      >
        <Text font="caption" monospacedDigit foregroundStyle={C.quiet} opacity={count ? 1 : 0}>{String(count)}</Text>
        <RoundedRectangle
          cornerRadius={4}
          fill={count ? C.accent : C.soft}
          modifiers={modifiers().frame({ height: count ? Math.max(8, CHART_HEIGHT * count / highest) : 4 })}
        />
        <Text font="caption" foregroundStyle={C.quiet}>{MONTH_LETTERS[i]}</Text>
      </VStack>)}
  </HStack>
}
