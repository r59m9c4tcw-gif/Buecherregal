// Nachbau der globalen Scripting-Objekte für Node: echte Dateien, echtes SQLite, echte ZIPs.
import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

export const root = fs.mkdtempSync(path.join(os.tmpdir(), "buecherregal-"))
const folder = name => {
  const dir = path.join(root, name)
  fs.mkdirSync(dir)
  return dir
}

export const state = { iCloud: true, storage: new Map(), fetch: async () => { throw new Error("offline") } }

const dirs = {
  group: folder("group"),
  documents: folder("documents"),
  temporary: folder("tmp"),
  iCloud: folder("icloud"),
}

class MockData {
  constructor(buffer) { this.buffer = buffer }
  get size() { return this.buffer.length }
}

/** Liest nur die Maße aus PNG- und JPEG-Dateien. */
function imageSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue }
    const marker = b[i + 1]
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
    }
    i += 2 + b.readUInt16BE(i + 2)
  }
  return null
}

class MockImage {
  constructor(buffer, width, height) { Object.assign(this, { buffer, width, height }) }
  static fromFile(file) {
    const buffer = fs.readFileSync(file)
    const size = imageSize(buffer)
    return size && new MockImage(buffer, ...size)
  }
  preparingThumbnail({ width, height }) { return new MockImage(this.buffer, width, height) }
  toJPEGData() { return new MockData(this.buffer) }
}

export const globals = {
  Data: MockData,
  UIImage: MockImage,
  UUID: { string: () => randomUUID().toUpperCase() },
  Storage: {
    get: key => state.storage.get(key) ?? null,
    set: (key, value) => (state.storage.set(key, value), true),
  },
  HapticFeedback: { selection() {}, lightImpact() {}, mediumImpact() {} },
  FileManager: {
    appGroupDocumentsDirectory: dirs.group,
    documentsDirectory: dirs.documents,
    temporaryDirectory: dirs.temporary,
    get isiCloudEnabled() { return state.iCloud },
    get iCloudDocumentsDirectory() {
      if (!state.iCloud) throw new Error("iCloud ist aus")
      return dirs.iCloud
    },
    isFileStoredIniCloud: file => file.startsWith(dirs.iCloud),
    isiCloudFileDownloaded: () => true,
    exists: async file => fs.existsSync(file),
    createDirectory: async (dir, recursive) => void fs.mkdirSync(dir, { recursive: !!recursive }),
    readDirectory: async dir => fs.readdirSync(dir),
    copyFile: async (from, to) => fs.cpSync(from, to, { errorOnExist: true, force: false }),
    remove: async file => fs.rmSync(file, { recursive: true }),
    readAsString: async file => fs.readFileSync(file, "utf8"),
    readAsData: async file => new MockData(fs.readFileSync(file)),
    writeAsString: async (file, text) => fs.writeFileSync(file, text),
    writeAsData: async (file, data) => fs.writeFileSync(file, data.buffer),
    // Ohne shouldKeepParent liegt der Inhalt direkt in der ZIP-Datei.
    zip: async (source, target) =>
      void execFileSync("python3", ["-c",
        "import shutil,sys; shutil.make_archive(sys.argv[2][:-4],'zip',sys.argv[1])", source, target]),
    unzip: async (source, target) =>
      void execFileSync("python3", ["-c",
        "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", source, target]),
  },
  SQLite: {
    open(file, options) {
      const db = new DatabaseSync(file, { enableForeignKeyConstraints: !!options.foreignKeysEnabled })
      const run = (sql, args = []) => db.prepare(sql).run(...args)
      const all = (sql, args = []) => db.prepare(sql).all(...args).map(row => ({ ...row }))
      return {
        execute: async (sql, args) => void run(sql, args),
        fetchAll: async (sql, args) => all(sql, args),
        fetchOne: async (sql, args) => {
          const row = all(sql, args)[0]
          if (!row) throw new Error("Keine Zeile gefunden")
          return row
        },
        transaction: async steps => {
          db.exec("BEGIN")
          try {
            steps.forEach(step => run(step.sql, step.args))
            db.exec("COMMIT")
          } catch (error) {
            db.exec("ROLLBACK")
            throw error
          }
        },
      }
    },
  },
}

export function install() {
  Object.assign(globalThis, globals, { fetch: (...args) => state.fetch(...args) })
}

export const response = (body, ok = true) => ({
  ok,
  status: ok ? 200 : 404,
  text: async () => String(body),
  json: async () => JSON.parse(String(body)),
  data: async () => new MockData(Buffer.from(body)),
})
