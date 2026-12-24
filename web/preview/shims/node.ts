/** Server-only pieces the shared code imports and never reaches here. */
const no = (): never => { throw new Error('not available in the try-it page') }
export const readFileSync = no, readFile = no, readdir = no, existsSync = () => false
export const randomBytes = no, createHash = no
export const fileURLToPath = (u: string) => u
const path = { resolve: (...p: string[]) => p.join('/'), dirname: (p: string) => p, join: (...p: string[]) => p.join('/') }
export default path
