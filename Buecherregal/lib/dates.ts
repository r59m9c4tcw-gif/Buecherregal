const MONTHS = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
]

const pad = (n: number) => String(n).padStart(2, "0")

/** Zeitstempel → "JJJJ-MM-TT" in der Zeitzone des Geräts. */
export function toDay(timestamp: number): string {
  const d = new Date(timestamp)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "JJJJ-MM-TT" oder "JJJJ" → Zeitstempel (mittags, damit die Zeitumstellung nichts verschiebt). */
export function fromDay(day: string): number {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12).getTime()
}

export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return toDay(fromDay(value)) === value
}

export function isYear(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}$/.test(value)
}

/** "2026-03-14" → "14. März 2026", "2015" → "2015" */
export function formatDay(day: string): string {
  if (day.length === 4) return day
  const [y, m, d] = day.split("-").map(Number)
  return `${d}. ${MONTHS[m - 1]} ${y}`
}

export function yearOf(day: string | null): number | null {
  return day ? Number(day.slice(0, 4)) : null
}

/** 0–11, oder null, wenn nur das Jahr bekannt ist. */
export function monthOf(day: string | null): number | null {
  return day && day.length > 4 ? Number(day.slice(5, 7)) - 1 : null
}

/** "2026-12-27 18.05.30": als Dateiname erlaubt und richtig sortierbar. */
export function fileStamp(timestamp: number): string {
  const d = new Date(timestamp)
  return `${toDay(timestamp)} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`
}
