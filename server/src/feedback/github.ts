/**
 * The private repository notes are copied to, reached as a small GitHub app
 * that can do one thing: open and close issues there. Its key lives on the
 * server and is never sent to a page.
 */

import { createPrivateKey, createSign, type KeyObject } from 'node:crypto'

export interface NotesSettings { FEEDBACK_GITHUB_REPO: string; FEEDBACK_GITHUB_KEY: string; FEEDBACK_GITHUB_ASSIGN: string }
export interface OpenedIssue { number: number; url: string }
type Send = (url: string, init: RequestInit) => Promise<Response>

const API = 'https://api.github.com'
const TIMEOUT_MS = 10_000

/** `FEEDBACK_GITHUB_KEY` is the app's number, a colon, and its private key in base64, as deploy/feedback-app.mjs writes it. */
export function readKey(value: string): { app: string; key: KeyObject } {
  const at = value.indexOf(':')
  const app = value.slice(0, at)
  if (at < 1 || !/^\d+$/.test(app)) throw new Error('FEEDBACK_GITHUB_KEY isn’t in the form the setup script writes')
  try { return { app, key: createPrivateKey(Buffer.from(value.slice(at + 1), 'base64').toString('utf8')) } } catch { throw new Error('FEEDBACK_GITHUB_KEY doesn’t hold a readable key') }
}

const b64 = (v: string | Buffer) => Buffer.from(v).toString('base64url')

export class NotesRepo {
  private readonly app: string
  private readonly key: KeyObject
  private token: { value: string; until: number } | null = null

  constructor(readonly repo: string, keyValue: string, private readonly assign = '', private readonly send: Send = fetch) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('FEEDBACK_GITHUB_REPO must look like owner/name')
    ;({ app: this.app, key: this.key } = readKey(keyValue))
  }

  static from(s: NotesSettings, send?: Send): NotesRepo | null {
    if (s.FEEDBACK_GITHUB_REPO === '' && s.FEEDBACK_GITHUB_KEY === '') return null
    if (s.FEEDBACK_GITHUB_REPO === '' || s.FEEDBACK_GITHUB_KEY === '') throw new Error('FEEDBACK_GITHUB_REPO and FEEDBACK_GITHUB_KEY go together, and one is missing')
    return new NotesRepo(s.FEEDBACK_GITHUB_REPO, s.FEEDBACK_GITHUB_KEY, s.FEEDBACK_GITHUB_ASSIGN, send)
  }

  private async call<T>(method: string, path: string, bearer: string, body?: unknown): Promise<T> {
    const res = await this.send(`${API}${path}`, {
      method, signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${bearer}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'readiness-hub', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    // GitHub's own message can repeat what was sent, so only the status is kept.
    if (!res.ok) throw new Error(`GitHub answered ${res.status} to ${method} ${path.replace(/\?.*/, '')}`)
    return (await res.json()) as T
  }

  /** The app proves who it is for a few minutes at a time. */
  private proof(now: number): string {
    const s = Math.floor(now / 1000)
    const head = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iat: s - 60, exp: s + 540, iss: this.app }))}`
    return `${head}.${b64(createSign('RSA-SHA256').update(head).sign(this.key))}`
  }

  /** An hour-long pass for this one repository and nothing but its issues, however the app was installed. */
  private async pass(now = Date.now()): Promise<string> {
    if (this.token && this.token.until - now > 5 * 60_000) return this.token.value
    const proof = this.proof(now)
    const { id } = await this.call<{ id: number }>('GET', `/repos/${this.repo}/installation`, proof)
    const t = await this.call<{ token: string; expires_at: string }>('POST', `/app/installations/${id}/access_tokens`, proof, { repositories: [this.repo.split('/')[1]], permissions: { issues: 'write', metadata: 'read' } })
    this.token = { value: t.token, until: Date.parse(t.expires_at) }
    return t.token
  }

  /** Throws unless the repository is private right now. Checked before every note. */
  async ready(): Promise<string> {
    const pass = await this.pass()
    const r = await this.call<{ private: boolean; has_issues: boolean }>('GET', `/repos/${this.repo}`, pass)
    if (r.private !== true) throw new Error(`${this.repo} is public, so nothing is being sent to it`)
    if (!r.has_issues) throw new Error(`Issues are turned off in ${this.repo}`)
    return pass
  }

  async open(note: { title: string; body: string; label: string }): Promise<OpenedIssue> {
    const pass = await this.ready()
    const i = await this.call<{ number: number; html_url: string }>('POST', `/repos/${this.repo}/issues`, pass, { title: note.title, body: note.body, labels: [note.label], ...(this.assign ? { assignees: [this.assign] } : {}) })
    return { number: i.number, url: i.html_url }
  }

  /** After a try that may have worked: the issue carrying this mark, if there is one. */
  async find(mark: string): Promise<OpenedIssue | null> {
    const list = await this.call<{ number: number; html_url: string; body: string | null }[]>('GET', `/repos/${this.repo}/issues?state=all&sort=created&direction=desc&per_page=100`, await this.pass())
    const hit = list.find(i => i.body?.includes(mark))
    return hit ? { number: hit.number, url: hit.html_url } : null
  }

  /** The issues closed most recently. */
  async closed(): Promise<number[]> {
    const list = await this.call<{ number: number }[]>('GET', `/repos/${this.repo}/issues?state=closed&sort=updated&direction=desc&per_page=100`, await this.pass())
    return list.map(i => i.number)
  }

  async setClosed(number: number, closed: boolean): Promise<void> {
    await this.call('PATCH', `/repos/${this.repo}/issues/${number}`, await this.pass(), closed ? { state: 'closed', state_reason: 'completed' } : { state: 'open' })
  }
}
