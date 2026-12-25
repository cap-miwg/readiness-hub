import { generateKeyPairSync, createVerify } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.SESSION_SECRET ??= 'vitest-only-session-secret-0123456789'
const { query } = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('../src/db/pool.js', () => ({ pool: { query } }))
const { makeCleaner, plainForGitHub } = await import('../src/feedback/clean.js')
const { NotesRepo, readKey } = await import('../src/feedback/github.js')
const { issueFor, notesState, sendNote, setHandled, syncNotes, useRepo } = await import('../src/feedback/deliver.js')

const people = [
  { first: 'Jordan', last: 'Farrell' }, { first: 'Mary Kate', last: "O'Brien" }, { first: 'Luz', last: 'Quillby-Marsh' }, { first: 'Ana', last: 'De La Cruz' },
  { first: 'Robin', last: 'Page' }, { first: 'Sam', last: 'Monroe' }, { first: 'Zoë', last: 'Muñoz' }, { first: 'Pat', last: 'Young' }, { first: 'Lee', last: 'Vo' },
]
const clean = makeCleaner(people, ['MONROE COMPOSITE SQDN', 'Fort Alder'])

describe('taking people out of a note', () => {
  it.each([
    ['full names, either way round', 'Jordan Farrell and Farrell, Jordan are the same', '[name] and [name] are the same'],
    ['typed in a hurry', 'jordan farrell cant see his ribbon', '[name] cant see his ribbon'],
    ['with a middle initial', 'Jordan T. Farrell is stuck', '[name] is stuck'],
    ['possessive', "Jordan Farrell's page is wrong", '[name] page is wrong'],
    ['two first names, or just the first', "Mary Kate O'Brien, or Mary O’Brien", '[name], or [name]'],
    ['half of a double surname', 'Luz Marsh and Quillby-Marsh', '[name] and [name]'],
    ['a surname in several words', 'Capt De La Cruz said so', 'Capt [name] said so'],
    ['accents left off', 'Zoe Munoz has no HFZ', '[name] has no HFZ'],
    ['grade and surname', 'C/SrA Young and Maj Page and 2d Lt Vo', 'C/SrA [name] and Maj [name] and 2d Lt [name]'],
    ['grade and surname in lower case', 'capt farrell on the cadet page', 'capt [name] on the cadet page'],
    ['a surname on its own', 'Farrell shows as Level 2', '[name] shows as Level 2'],
  ])('%s', (_what, note, out) => { expect(clean(note)).toBe(out) })

  it('takes out numbers and addresses that point to a person', () => {
    expect(clean('CAP ID 612345, call 734-555-0123 or (734) 555-0123 or 555-0123, jo.f+x@miwg.cap.gov')).toBe('CAP ID [number], call [phone] or [phone] or [phone], [email]')
    expect(clean('He was born 3/14/2011. Her birthday is March 3, 2010. DOB: 14 March 2010')).toBe('He was born [date]. Her birthday [date]. DOB [date]')
  })
  it('leaves the useful parts alone', () => {
    for (const t of ['The Page at the top says Young cadets need CAPR 60-1 5.2.3 by 2026-12-24.', 'Monroe Composite Squadron, unit 063, shows 14 of 26 on /unit/490/seniors.', 'Level 2 Part 1 took 18 months in 2026.', 'It shows up to 180 days before a birthday, and a birthday 60 days out.']) expect(clean(t)).toBe(t)
  })
  it('takes out the sender, even a first name at the end', () => {
    expect(clean('It never loads. Thanks, Casey', 'Casey Jones')).toBe('It never loads. Thanks, [name]')
  })
  it('drops hidden characters someone could use to get past it', () => {
    expect(clean('Jordan Far\u200Brell 61\u200B2345')).toBe('[name] [number]')
  })
  it('cannot ping, link or load anything on GitHub', () => {
    expect(plainForGitHub('@lbunge see #12 ![x](http://evil.example/p.png) <img src=x> [name]')).toBe('@\u200blbunge see #\u200b12 !\\[x](http://evil.example/p.png) &lt;img src=x> [name]')
  })
})

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const KEY = `4242:${Buffer.from(privateKey.export({ type: 'pkcs1', format: 'pem' }) as string).toString('base64')}`
interface Sent { method: string; path: string; auth: string; body: Record<string, unknown> | null }
function fakeGitHub(over: { private?: boolean; down?: boolean; issues?: unknown[] } = {}) {
  const sent: Sent[] = []
  const send = async (url: string, init: RequestInit): Promise<Response> => {
    const path = url.replace('https://api.github.com', ''), method = init.method!
    sent.push({ method, path, auth: (init.headers as Record<string, string>)['authorization']!, body: init.body ? JSON.parse(init.body as string) as Record<string, unknown> : null })
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
    if (path.endsWith('/installation')) return json({ id: 7 })
    if (path.endsWith('/access_tokens')) return json({ token: 'short-lived', expires_at: new Date(Date.now() + 3_600_000).toISOString() }, 201)
    if (over.down) return json({ message: 'the note text comes back here' }, 503)
    if (path === '/repos/wing/notes') return json({ private: over.private ?? true, has_issues: true })
    if (method === 'GET') return json(over.issues ?? [])
    return json({ number: 31, html_url: 'https://github.com/wing/notes/issues/31' }, 201)
  }
  return { sent, repo: new NotesRepo('wing/notes', KEY, 'boss', send) }
}
const log = { info: vi.fn(), warn: vi.fn() }
const at = new Date('2026-12-24T12:00:00Z')
const note = { id: 5, at, name: 'Casey Jones', category: 'bug', title: 'Farrell is missing', body: 'Jordan Farrell 612345 is not on the page.\n\nPage: /unit/490', tries: 1 }
beforeEach(() => { query.mockReset(); log.info.mockReset(); log.warn.mockReset() })
/** Answers the delivery code's queries and keeps what it wrote. */
function db(row: object | null) {
  const wrote: [string, unknown[]][] = []
  query.mockImplementation(async (sql: string, args: unknown[] = []) => {
    if (sql.startsWith('SELECT DISTINCT name_first')) return { rows: people }
    if (sql.startsWith('SELECT name FROM organizations')) return { rows: [] }
    if (sql.includes('RETURNING')) { wrote.push([sql, args]); return { rows: row ? [row] : [] } }
    if (sql.startsWith('UPDATE')) { wrote.push([sql, args]); return { rows: [] } }
    if (sql.includes('count(*)')) return { rows: [{ n: 1 }] }
    return { rows: row ? [{ id: 5 }] : [] }
  })
  return wrote
}

describe('the copy on GitHub', () => {
  it('holds no name, number, email or sender', () => {
    const i = issueFor(note, clean, '3.0.0', 'https://hub.example.org')
    expect(i.title).toBe('[name] is missing')
    expect(i.body).toContain('[name] [number] is not on the page.')
    expect(i.body).toContain('Note 5 from Readiness Hub 3.0.0')
    expect(`${i.title}${i.body}`).not.toMatch(/Casey|Jones|Farrell|612345|@/)
  })
  it('signs in as the app, asks for issues in one repository only, and records the issue', async () => {
    const wrote = db(note), g = fakeGitHub()
    useRepo(g.repo)
    await sendNote(5, log)
    const [head, body, sig] = g.sent[0]!.auth.replace('Bearer ', '').split('.')
    expect(createVerify('RSA-SHA256').update(`${head}.${body}`).verify(publicKey, Buffer.from(sig!, 'base64url'))).toBe(true)
    expect(JSON.parse(Buffer.from(body!, 'base64url').toString())).toMatchObject({ iss: '4242' })
    expect(g.sent[1]!.body).toEqual({ repositories: ['notes'], permissions: { issues: 'write', metadata: 'read' } })
    expect(g.sent.at(-1)).toMatchObject({ method: 'POST', path: '/repos/wing/notes/issues', auth: 'Bearer short-lived', body: { labels: ['bug'], assignees: ['boss'] } })
    expect(wrote.at(-1)![1]).toEqual([5, 31, 'https://github.com/wing/notes/issues/31'])
    expect(notesState()).toEqual({ on: true, repo: 'wing/notes', problem: null })
  })
  it('sends nothing to a public repository', async () => {
    const wrote = db(note), g = fakeGitHub({ private: false })
    useRepo(g.repo)
    await sendNote(5, log)
    expect(g.sent.some(s => s.method === 'POST' && s.path.endsWith('/issues'))).toBe(false)
    expect(wrote.some(([sql]) => sql.includes('github_issue = $2'))).toBe(false)
    expect(notesState().problem).toContain('is public')
  })
  it('keeps the note, and GitHub’s reply out of the log, when GitHub is down', async () => {
    const wrote = db(note), g = fakeGitHub({ down: true })
    useRepo(g.repo)
    await sendNote(5, log)
    expect(wrote).toHaveLength(1)
    expect(log.warn.mock.calls.flat().join()).toMatch(/503/)
    expect(log.warn.mock.calls.flat().join()).not.toMatch(/note text|Farrell|612345/)
  })
  it('looks for an earlier copy before sending a second one', async () => {
    const wrote = db({ ...note, tries: 2 }), g = fakeGitHub({ issues: [{ number: 30, html_url: 'https://github.com/wing/notes/issues/30', body: `x <!-- hub-note:5:${at.getTime()} -->` }] })
    useRepo(g.repo)
    await sendNote(5, log)
    expect(g.sent.some(s => s.method === 'POST' && s.path.endsWith('/issues'))).toBe(false)
    expect(wrote.at(-1)![1]).toEqual([5, 30, 'https://github.com/wing/notes/issues/30'])
  })
  it('does nothing at all when no repository is set', async () => {
    db(note); useRepo(null)
    await sendNote(5, log); await syncNotes(log)
    expect(query).not.toHaveBeenCalled()
  })
  it('follows an issue closed on GitHub, and closes one handled here', async () => {
    const wrote = db(null), g = fakeGitHub({ issues: [{ number: 31 }] })
    useRepo(g.repo)
    await syncNotes(log)
    expect(wrote.at(-1)![1]).toEqual(['https://github.com/wing/notes/issues/', [31]])
    db({ issue: 31, url: 'https://github.com/wing/notes/issues/31' })
    expect(await setHandled(5, true, 'boss@example.org', log)).toBe(true)
    expect(g.sent.at(-1)).toMatchObject({ method: 'PATCH', path: '/repos/wing/notes/issues/31', body: { state: 'closed' } })
  })
  it('refuses half a setting or a key it can’t read', () => {
    expect(() => NotesRepo.from({ FEEDBACK_GITHUB_REPO: 'wing/notes', FEEDBACK_GITHUB_KEY: '', FEEDBACK_GITHUB_ASSIGN: '' })).toThrow('go together')
    expect(NotesRepo.from({ FEEDBACK_GITHUB_REPO: '', FEEDBACK_GITHUB_KEY: '', FEEDBACK_GITHUB_ASSIGN: '' })).toBeNull()
    expect(() => readKey('ghp_something')).toThrow('form the setup script writes')
    expect(() => readKey('12:bm90IGEga2V5')).toThrow('readable key')
  })
})
