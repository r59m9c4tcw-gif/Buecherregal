// "scripting" für die Logiktests: nur, was lib/ davon braucht.
import path from "node:path"
export const Path = { join: path.join, basename: path.basename }
export const useState = initial => [initial, () => {}]
export const useEffect = () => {}
