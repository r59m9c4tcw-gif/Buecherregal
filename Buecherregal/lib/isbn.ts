/** Prüfziffer einer 13-stelligen Nummer (EAN/ISBN-13). */
function checkDigit13(first12: string): string {
  let sum = 0
  for (let i = 0; i < 12; i++) {
    sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3)
  }
  return String((10 - (sum % 10)) % 10)
}

function isValidIsbn10(value: string): boolean {
  if (!/^\d{9}[\dX]$/.test(value)) return false
  let sum = 0
  for (let i = 0; i < 10; i++) {
    sum += (value[i] === "X" ? 10 : Number(value[i])) * (10 - i)
  }
  return sum % 11 === 0
}

/**
 * Macht aus einer Eingabe oder einem Barcode eine ISBN-13.
 * Gibt null zurück, wenn es keine gültige Buchnummer ist.
 */
export function normalizeIsbn(input: string): string | null {
  const value = input.toUpperCase().replace(/[^0-9X]/g, "")
  if (/^97[89]\d{10}$/.test(value)) {
    return checkDigit13(value.slice(0, 12)) === value[12] ? value : null
  }
  if (isValidIsbn10(value)) {
    const first12 = "978" + value.slice(0, 9)
    return first12 + checkDigit13(first12)
  }
  return null
}

/** Was die Texterkennung in Ziffernfolgen gern verwechselt */
const LOOKALIKES: Record<string, string> = { O: "0", o: "0", D: "0", I: "1", l: "1", "|": "1", Z: "2", S: "5", s: "5", B: "8" }

const fixDigits = (text: string) => text.replace(/[OoDIl|ZSsB]/g, char => LOOKALIKES[char])

/**
 * Sucht eine ISBN in erkanntem Text, zum Beispiel "ISBN 978-3-551-55167-2"
 * oder die Ziffern unter dem Barcode "9 783551 551672".
 * Die Prüfziffer sortiert falsch gelesene Nummern aus.
 */
export function findIsbn(text: string): string | null {
  // Zwischen zwei Ziffern dürfen Leerzeichen, Zeilenumbrüche und Striche stehen.
  const gap = "[\\s.\\-\u2010-\u2015]{0,3}"
  const thirteen = new RegExp(`(?=(9${gap}7${gap}[89](?:${gap}\\d){10}))`, "g")
  for (const candidate of [text, fixDigits(text)]) {
    for (const [, digits] of candidate.matchAll(thirteen)) {
      const isbn = normalizeIsbn(digits)
      if (isbn) return isbn
    }
  }
  // Ältere Bücher: zehnstellig, nur mit "ISBN" davor (sonst wäre es oft eine Telefonnummer).
  const ten = new RegExp(`ISBN(?:${gap}10)?[:\\s]*(\\d(?:${gap}\\d){8}${gap}[\\dXx])`, "gi")
  for (const [, digits] of text.matchAll(ten)) {
    const isbn = normalizeIsbn(digits)
    if (isbn) return isbn
  }
  return null
}

/** Liest die ISBN aus einem Foto. Das passiert auf dem Gerät und geht auch offline. */
export async function readIsbn(image: UIImage): Promise<string | null> {
  const { text, candidates } = await Vision.recognizeText(image, {
    recognitionLevel: "accurate",
    usesLanguageCorrection: false,
    // Die Nummer ist auf einem Foto der ganzen Rückseite ziemlich klein.
    minimumTextHeight: 0.004,
  })
  for (const { content } of candidates) {
    const isbn = findIsbn(content)
    if (isbn) return isbn
  }
  return findIsbn(text)
}
