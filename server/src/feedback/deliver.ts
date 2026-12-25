/**
 * Moves notes between the Hub and the private GitHub repository. A note is
 * always saved here first, so GitHub being down only makes its copy late.
 */

import { pool } from '../db/pool.js'
import { config } from '../config.js'
import { makeCleaner, plainForGitHub, type Cleaner } from './clean.js'
import { NotesRepo } from './github.js'
import { appVersion } from '../api/meta.js'

export interface NoteRow { id: number; at: Date; name: string; category: string; title: string; body: string }
interface Log { info: (m: string) => void; warn: (m: string) => void }

let repo: NotesRepo | null = null
let problem: string | null = null
try { repo = NotesRepo.from(config) } catch (e) { problem = e instanceof Error ? e.message : String(e) }

/** For tests. */
export function useRepo(r: NotesRepo | null): void { repo = r; problem = null }

export const notesState = () => ({ on: repo !== null || problem !== null, repo: repo?.repo ?? null, problem })

const LABEL: Record<string, string> = { bug: 'bug', feature: 'enhancement', question: 'question' }
const mark = (n: NoteRow) => `<!-- hub-note:${n.id}:${n.at.getTime()} -->`

/** Everyone in the current records, and the words in unit and town names. */
export async function loadCleaner(): Promise<Cleaner> {
  const [people, places] = await Promise.all([
    pool.query<{ first: string; last: string }>('SELECT DISTINCT name_first AS first, name_last AS last FROM members'),
    pool.query<{ name: string }>('SELECT name FROM organizations WHERE orgid IN (SELECT orgid FROM computed_org) UNION SELECT city FROM unit_places WHERE city IS NOT NULL'),
  ])
  return makeCleaner(people.rows, places.rows.map(r => r.name))
}

export function shared(n: NoteRow, clean: Cleaner): { title: string; body: string } {
  return { title: clean(n.title, n.name), body: clean(n.body, n.name) }
}

export function issueFor(n: NoteRow, clean: Cleaner, version: string, home: string): { title: string; body: string; label: string } {
  const s = shared(n, clean)
  return {
    title: plainForGitHub(s.title).slice(0, 200), label: LABEL[n.category] ?? 'question',
    body: `${plainForGitHub(s.body)}\n\n---\nNote ${n.id} from Readiness Hub ${version}. Names and numbers were taken out. The original, and who sent it, are on the [Admin page](${home}/admin).\n\n${mark(n)}`,
  }
}

const failed = (e: unknown, log: Log, what: string) => { problem = e instanceof Error ? e.message : String(e); log.warn(`feedback: ${what}: ${problem}`) }

/** Copy one note. Claiming it first keeps two tries from running at once. */
export async function sendNote(id: number, log: Log): Promise<void> {
  if (!repo) return
  const got = await pool.query<NoteRow & { tries: number }>(
    `UPDATE feedback SET github_tried_at = now(), github_tries = github_tries + 1
     WHERE id = $1 AND github_issue IS NULL AND (github_tried_at IS NULL OR github_tried_at < now() - interval '2 minutes')
     RETURNING id::int AS id, at, name, category, title, body, github_tries AS tries`, [id])
  const n = got.rows[0]
  if (!n) return
  try {
    const issue = (n.tries > 1 ? await repo.find(mark(n)) : null) ?? (await repo.open(issueFor(n, await loadCleaner(), appVersion(), config.BASE_URL)))
    await pool.query('UPDATE feedback SET github_issue = $2, github_url = $3 WHERE id = $1', [id, issue.number, issue.url])
    problem = null
    log.info(`feedback: note ${id} is issue ${issue.number}`)
  } catch (e) { failed(e, log, `note ${id} not copied yet`) }
}

/** Every few minutes: copy what's waiting, and mark handled what was closed on GitHub. */
export async function syncNotes(log: Log): Promise<void> {
  if (!repo) return
  // Tries spread out from ten minutes to half a day apart, and stop after a month.
  const waiting = await pool.query<{ id: number }>(
    `SELECT id::int AS id FROM feedback WHERE github_issue IS NULL AND handled_at IS NULL AND at > now() - interval '30 days'
       AND (github_tried_at IS NULL OR github_tried_at < now() - least(github_tries * interval '10 minutes', interval '12 hours')) ORDER BY id LIMIT 20`)
  for (const w of waiting.rows) { await sendNote(w.id, log); if (problem !== null) return }
  const prefix = `https://github.com/${repo.repo}/issues/`
  const open = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM feedback WHERE handled_at IS NULL AND starts_with(github_url, $1)', [prefix])
  if ((open.rows[0]?.n ?? 0) === 0) return
  try {
    await pool.query(`UPDATE feedback SET handled_at = now(), handled_by = 'GitHub' WHERE handled_at IS NULL AND starts_with(github_url, $1) AND github_issue = ANY($2::int[])`, [prefix, await repo.closed()])
    problem = null
  } catch (e) { failed(e, log, 'could not check for closed issues') }
}

/** Mark a note handled, or not, here and on GitHub. */
export async function setHandled(id: number, handled: boolean, by: string, log: Log): Promise<boolean> {
  const r = await pool.query<{ issue: number | null; url: string | null }>(
    `UPDATE feedback SET handled_at = CASE WHEN $2 THEN now() END, handled_by = CASE WHEN $2 THEN $3 END WHERE id = $1 RETURNING github_issue AS issue, github_url AS url`, [id, handled, by])
  const row = r.rows[0]
  if (!row) return false
  if (repo && row.issue !== null && row.url?.startsWith(`https://github.com/${repo.repo}/`)) {
    try { await repo.setClosed(row.issue, handled); problem = null } catch (e) { failed(e, log, `issue ${row.issue} not updated`) }
  }
  return true
}

/** At start: say in the log whether the connection works, without sending anything. */
export async function checkNotes(log: Log): Promise<void> {
  if (!repo) { if (problem) log.warn(`feedback: ${problem}`); return }
  try { await repo.ready(); problem = null; log.info(`feedback: copies go to ${repo.repo}`) } catch (e) { failed(e, log, 'GitHub is not connected') }
}
