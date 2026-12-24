/** The parts of adm-zip the loader and the demo use, on a browser zip library. */
import { unzipSync, zipSync, type UnzipFileInfo } from 'fflate'

const NAME = (n: string) => n.split('/').pop() ?? n

export default class AdmZip {
  private added: Record<string, Uint8Array> = {}
  constructor(private readonly bytes?: Uint8Array) {}

  getEntries() {
    const info: UnzipFileInfo[] = []
    // A first pass that inflates nothing: just the names and sizes, so the loader's limits apply before any work.
    unzipSync(this.bytes!, { filter: f => { info.push(f); return false } })
    // People often zip the folder instead of the files, so a leading folder is fine.
    return info.map(f => ({
      entryName: NAME(f.name), isDirectory: f.name.endsWith('/'), header: { size: f.originalSize },
      getData: () => unzipSync(this.bytes!, { filter: x => x.name === f.name })[f.name]!,
    }))
  }
  addFile(name: string, data: Uint8Array) { this.added[name] = data }
  toBuffer(): Uint8Array { return zipSync(this.added, { level: 1 }) }
}
