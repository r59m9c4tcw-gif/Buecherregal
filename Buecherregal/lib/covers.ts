import { Path } from "scripting"

/**
 * Cover liegen als JPEG neben der Bücherdatei im privaten App-Ordner,
 * also offline und unabhängig vom Skript (ein Update löscht sie nicht).
 */
export const dataDirectory = () =>
  Path.join(FileManager.appGroupDocumentsDirectory, "Buecherregal")

export const coversDirectory = () => Path.join(dataDirectory(), "Cover")

export const coverPath = (cover: string) => Path.join(coversDirectory(), cover)

const MAX_WIDTH = 700
/** Darunter ist es ein Platzhalter oder Zählpixel, kein Cover. */
const MIN_WIDTH = 60
/** Ab hier suchen wir nicht nach einem größeren Bild weiter. */
const GOOD_WIDTH = 280

export async function prepareDirectories(): Promise<void> {
  if (!(await FileManager.exists(coversDirectory()))) {
    await FileManager.createDirectory(coversDirectory(), true)
  }
}

export const temporaryPath = (extension: string) =>
  Path.join(FileManager.temporaryDirectory, `buecherregal-${UUID.string()}${extension}`)

export async function removeQuietly(path: string): Promise<void> {
  try {
    if (await FileManager.exists(path)) await FileManager.remove(path)
  } catch (error) {
    console.log(`Konnte ${Path.basename(path)} nicht löschen: ${error}`)
  }
}

/** Verkleinert das Bild und legt es als temporäre JPEG-Datei ab. */
export async function imageToTemporaryCover(image: UIImage): Promise<string> {
  const scale = Math.min(1, MAX_WIDTH / image.width)
  const small = scale < 1
    ? image.preparingThumbnail({
      width: Math.round(image.width * scale),
      height: Math.round(image.height * scale),
    })
    : image
  const data = (small ?? image).toJPEGData(0.85)
  if (!data) throw new Error("Das Bild konnte nicht gelesen werden.")
  const path = temporaryPath(".jpg")
  await FileManager.writeAsData(path, data)
  return path
}

/**
 * Probiert die Adressen der Reihe nach und nimmt das erste gut aufgelöste
 * Bild, sonst das größte. Ergebnis ist eine temporäre Datei oder null.
 */
export async function downloadCover(urls: string[]): Promise<string | null> {
  let best: UIImage | null = null
  for (const url of urls) {
    const download = temporaryPath(".img")
    try {
      const response = await fetch(url, { timeout: 12 })
      if (!response.ok) continue
      const data = await response.data()
      if (data.size < 500) continue
      await FileManager.writeAsData(download, data)
      const image = UIImage.fromFile(download)
      if (!image || image.width < MIN_WIDTH || image.height < image.width * 0.7) continue
      if (!best || image.width > best.width) best = image
      if (best.width >= GOOD_WIDTH) break
    } catch (error) {
      console.log(`Cover nicht geladen: ${error}`)
    }
  }
  return best ? imageToTemporaryCover(best) : null
}

/** Übernimmt eine Bilddatei dauerhaft und gibt den neuen Dateinamen zurück. */
export async function storeCover(sourcePath: string): Promise<string> {
  // Immer ein neuer Name, damit nirgends ein altes Bild aus dem Cache erscheint.
  const cover = `${UUID.string()}.jpg`
  await FileManager.copyFile(sourcePath, coverPath(cover))
  return cover
}
