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
