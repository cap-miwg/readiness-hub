/**
 * Takes the people out of a note before a copy leaves the Hub.
 *
 * It removes email addresses, phone numbers, CAP IDs, birth dates, and names
 * that match the roster. It leans toward removing too much: whoever reads the
 * copy can open the original in the Hub. It can't catch a nickname or a first
 * name on its own, which is why the copy only ever goes to a private repository.
 */

export interface Person { first: string; last: string }

/**
 * Surnames that are also everyday words. On their own these stay; after a grade
 * or with a first name they still go.
 */
const EVERYDAY = new Set((
  'admin april archer august baker ball banks barber battle bell berry best bird bishop black block bond bridges brown burns bush butler camp cadet captain case chase church close command cook corn cross day dean drew duty early east ' +
  'english excel farmer field fields fish fisher flight flowers ford forest fox french game gates glass gold golden good grace gray green grey group hall hand head hill hope house hub hunter january july june just key king knight lake land ' +
  'lane last law level light line little lock long love major march mark marks marine mason master may miles mission missions moon moss nail new nice noble north old order over page paper park parks patrol peace peak pearl person pilot place ' +
  'pope post power powers price quick rain ranger rank ray ready report reports rice rich ring rock root rose rush sample school seal self senior sharp short silver singer small smart snow south space speed spring squadron staff star steel ' +
  'stone street strong summer summers swift tanner task team temple test there todd track train trip turner unit walker walls ward water waters way week wells west when white will wing winter wise wood woods word words work york young'
).split(' '))
const GRADE = /(?:\bC\/(?:AB|Amn|A1C|SrA|[STM]Sgt|SMSgt|CMSgt|2d ?Lt|1st ?Lt|Capt|Maj|Lt ?Col|Col)|\b(?:cadet|SM|[STM]Sgt|SMSgt|CMSgt|[TS]?FO|(?:2d|2nd|1st) ?Lt|Lt|lieutenant|capt|captain|maj|major|(?:Lt|lieutenant) ?Col|col|colonel|sgt|sergeant|chief|chaplain|commander|mr|mrs|ms|miss))\.?\s+$/i

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'
/** "Born 3/14/2011", "birthday is March 3, 2010", "DOB: 14 March 2010". Not "180 days before a birthday". */
const BIRTH = new RegExp(`\\b(born|birth ?da(?:y|te)|d\\.?o\\.?b\\.?)\\b[^\\n\\d]{0,20}?(?:\\d{1,4}[/.-]\\d{1,2}(?:[/.-]\\d{1,4})?|\\d{1,2}(?:st|nd|rd|th)?,? (?:of )?${MONTH}(?:,? \\d{4})?|${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|(?:19|20)\\d\\d)\\b`, 'gi')

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const parts = (s: string) => fold(s).split(/[^a-z'’]+/).map(w => w.replace(/['’]/g, '')).filter(Boolean)

export type Cleaner = (text: string, sender?: string) => string

/** `places` are words from unit and town names, so "Monroe Squadron" survives a member named Monroe. */
export function makeCleaner(people: Iterable<Person>, places: Iterable<string> = []): Cleaner {
  const full = new Set<string>(), surnames = new Set<string>()
  let longest = 2
  const add = (p: Person) => {
    const f = parts(p.first).filter(w => w.length > 1), l = parts(p.last)
    if (l.length === 0) return
    if (l.join('').length > 1) surnames.add(l.join(' '))
    if (f.length === 0) return
    for (const a of new Set([f.join(' '), f[0]!])) {
      for (const b of new Set([l.join(' '), l[0]!, l[l.length - 1]!])) { full.add(`${a} ${b}`); full.add(`${b} ${a}`) }
    }
    longest = Math.max(longest, f.length + l.length)
  }
  for (const p of people) add(p)
  const known = new Set([...places].flatMap(parts))

  return (text, sender = '') => {
    let t = text
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]|[\u{E0000}-\u{E007F}]/gu, '')
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
      .replace(BIRTH, '$1 [date]')
      .replace(/(?<![\d-])(?:\+?1[ .-]?)?(?:\(\d{3}\) ?|\d{3}[ .-])\d{3}[ .-]?\d{4}(?![\d-])|(?<![\d-])\d{3}[.-]\d{4}(?![\d-])/g, '[phone]')
      .replace(/(?<!\d)\d{5,}(?!\d)/g, '[number]')

    // The sender signs with a first name more often than anyone else is named by one.
    const own = parts(sender)
    const mine = new Set(own.filter(w => w.length > 2 && !EVERYDAY.has(w)))

    const words = [...t.matchAll(/[\p{L}\p{M}'’]+/gu)].map(m => ({ at: m.index, end: m.index + m[0].length, raw: m[0], key: fold(m[0]).replace(/['’]s?$/, '').replace(/['’]/g, '') }))
      .filter(w => w.key.length > 1)
    const cut: [number, number][] = []
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!
      let hit = 0
      // Only spaces, commas, hyphens and a middle initial may sit inside one name.
      let run = w.key
      for (let n = 1; n < longest && i + n < words.length; n++) {
        const gap = t.slice(words[i + n - 1]!.end, words[i + n]!.at)
        if (!/^(?:['’]s)?(?:[ \t,.-]|\b\p{L}\b){1,6}$/u.test(gap)) break
        run += ` ${words[i + n]!.key}`
        if (full.has(run)) hit = n + 1
      }
      if (hit === 0) {
        const capital = /^\p{Lu}/u.test(w.raw)
        const graded = GRADE.test(t.slice(Math.max(0, w.at - 24), w.at))
        for (let n = 1, s = w.key; n <= 3; n++) {
          const plain = n > 1 || (!EVERYDAY.has(s) && !known.has(s) && s.length > 2)
          if (surnames.has(s) && (capital ? plain || graded : plain && graded)) hit = n
          const next = words[i + n]
          if (!next || !/^[ -]$/.test(t.slice(words[i + n - 1]!.end, next.at))) break
          s += ` ${next.key}`
        }
        if (hit === 0 && capital && mine.has(w.key)) hit = 1
      }
      if (hit > 0) { cut.push([w.at, words[i + hit - 1]!.end]); i += hit - 1 }
    }
    for (const [a, b] of cut.reverse()) t = `${t.slice(0, a)}[name]${t.slice(b)}`
    return t.replace(/\[name\](?:[ ,]+\[name\])+/g, '[name]')
  }
}

/** Keeps a stranger's text from pinging people, linking issues or loading pictures on GitHub. */
export function plainForGitHub(text: string): string {
  return text.replace(/@(?=\w)/g, '@\u200b').replace(/#(?=\d)/g, '#\u200b').replace(/</g, '&lt;').replace(/\[(?!name\]|email\]|phone\]|number\]|date\])/g, '\\[')
}
