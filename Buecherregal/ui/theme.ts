import type { DynamicShapeStyle, Color } from "scripting"

/** Papier, Tinte und Terrakotta. Im Dunkeln warmes Braun statt Schwarz. */
const pair = (light: Color, dark: Color): DynamicShapeStyle => ({ light, dark })

export const C = {
  page: pair("#FAF4EA", "#1D1815"),
  card: pair("#FFFCF6", "#2A231E"),
  /** Flächen für nicht gewählte Chips und Eingabefelder */
  soft: pair("#F0E6D6", "#382F28"),
  ink: pair("#3B2D24", "#F3E9DC"),
  quiet: pair("#786553", "#B9A792"),
  accent: pair("#A94F32", "#E39470"),
  /** Schrift auf Terrakotta */
  onAccent: pair("#FFFCF6", "#2A1B14"),
  star: pair("#CF8A24", "#EDB455"),
  danger: pair("#A3322A", "#F08A7C"),
}

export const SHADOW = { color: "rgba(70, 40, 20, 0.20)", radius: 7, x: 0, y: 4 } as const

/** Leineneinbände für Bücher ohne Cover: Einband und Schrift */
export const LINEN: { cloth: Color; print: Color }[] = [
  { cloth: "#9C5B45", print: "#FBEFE3" },
  { cloth: "#6E7453", print: "#F6F1DF" },
  { cloth: "#B98A45", print: "#33220F" },
  { cloth: "#5D5470", print: "#F3EBF2" },
  { cloth: "#7C4A52", print: "#FAEBE6" },
  { cloth: "#4F6A6B", print: "#EDF3EC" },
]

/** Dasselbe Buch bekommt immer denselben Einband. */
export function linenFor(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return LINEN[hash % LINEN.length]
}
