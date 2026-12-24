/** Reads the bytes as text first; the CSV reader's browser build wants a string. */
import { parse as read, type Options } from '../../../server/node_modules/csv-parse/dist/esm/sync.js'

const text = new TextDecoder()
export const parse = (input: Uint8Array | string, options?: Options): unknown => read(typeof input === 'string' ? input : text.decode(input), options)
