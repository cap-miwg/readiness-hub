#!/usr/bin/env node
/**
 * Connects the Hub to a private GitHub repository, so notes people send turn
 * into issues there. It makes a small GitHub app that can open and close issues
 * in that one repository, and saves the app's key without ever showing it.
 *
 *   node deploy/feedback-app.mjs owner/repo --assign your-github-name
 *   node deploy/feedback-app.mjs owner/repo --assign your-github-name --google your-project
 *
 * Make the repository first, and make it private. Then run this and follow the
 * page it opens: you press two buttons on GitHub. With --google the key goes to
 * Secret Manager. Without it, the key goes to feedback-github.env, for you to
 * add to the server's settings file.
 */

import { spawnSync, spawn } from 'node:child_process'
import { createSign, randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import http from 'node:http'

const args = process.argv.slice(2)
const flag = name => { const i = args.indexOf(`--${name}`); return i < 0 ? '' : (args.splice(i, 2)[1] ?? '') }
const google = flag('google'), assign = flag('assign'), repoId = flag('repo-id'), quiet = flag('open') === 'no'
const [repo = ''] = args
if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { console.error('Say which repository: node deploy/feedback-app.mjs owner/repo --assign your-github-name'); process.exit(1) }
const [owner, name] = repo.split('/')
const PORT = 8477, HOME = `http://localhost:${PORT}`, STATE = randomBytes(24).toString('hex'), SECRET = 'hub-feedback-github'

const api = async (method, path, bearer, body) => {
  const r = await fetch(`https://api.github.com${path}`, { method, headers: { accept: 'application/vnd.github+json', 'user-agent': 'readiness-hub', 'x-github-api-version': '2022-11-28', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  if (!r.ok) throw new Error(`GitHub answered ${r.status} to ${method} ${path.replace(/app-manifests\/[^/]+/, 'app-manifests/…')}`)
  return r.status === 204 ? null : r.json()
}
const account = await api('GET', `/users/${owner}`)
const org = account.type === 'Organization'

const manifest = {
  name: `Readiness Hub notes ${owner}`.slice(0, 34), url: `https://github.com/${repo}`, description: 'Turns notes from the Readiness Hub into issues in one private repository.',
  hook_attributes: { url: `https://github.com/${repo}`, active: false },
  redirect_url: `${HOME}/made`, setup_url: `${HOME}/installed`, public: false, default_permissions: { issues: 'write' }, default_events: [],
}
const page = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>body{font:19px/1.55 system-ui,sans-serif;max-width:40em;margin:9vh auto;padding:0 24px;color:#0c1433}h1{font-size:36px;line-height:1.1;color:#001871}button{font:600 19px system-ui;background:#001871;color:#fff;border:0;border-radius:8px;padding:15px 24px;cursor:pointer}code{background:#edf3fc;padding:2px 6px;border-radius:4px}</style><h1>${title}</h1>${body}</html>`
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function save(value) {
  if (!google) {
    writeFileSync('feedback-github.env', `FEEDBACK_GITHUB_REPO=${repo}\nFEEDBACK_GITHUB_KEY=${value}\n${assign ? `FEEDBACK_GITHUB_ASSIGN=${assign}\n` : ''}`, { mode: 0o600, flag: 'wx' })
    return
  }
  const g = (a, input) => spawnSync('gcloud', [...a, `--project=${google}`], { input, stdio: ['pipe', 'ignore', 'pipe'], env: { ...process.env, CLOUDSDK_CORE_DISABLE_PROMPTS: '1' } })
  if (g(['secrets', 'describe', SECRET]).status !== 0) g(['secrets', 'create', SECRET, '--replication-policy=automatic'])
  for (const [a, input] of [
    [['secrets', 'versions', 'add', SECRET, '--data-file=-'], value],
    [['secrets', 'add-iam-policy-binding', SECRET, `--member=serviceAccount:hub-server@${google}.iam.gserviceaccount.com`, '--role=roles/secretmanager.secretAccessor', '--format=none']],
  ]) { const r = g(a, input); if (r.status !== 0) throw new Error(`gcloud could not save the key: ${r.stderr.toString().split('\n')[0]}`) }
}

let app = null
const b64 = v => Buffer.from(v).toString('base64url')
const proof = () => { const s = Math.floor(Date.now() / 1000), h = `${b64('{"alg":"RS256","typ":"JWT"}')}.${b64(JSON.stringify({ iat: s - 60, exp: s + 540, iss: String(app.id) }))}`; return `${h}.${b64(createSign('RSA-SHA256').update(h).sign(app.pem))}` }

/** Everything the Hub will rely on, checked before saying it worked. */
async function check() {
  const { id } = await api('GET', `/repos/${repo}/installation`, proof())
  const { token } = await api('POST', `/app/installations/${id}/access_tokens`, proof())
  const all = await api('GET', '/installation/repositories', token), it = all.repositories.find(r => r.full_name.toLowerCase() === repo.toLowerCase()), notes = []
  if (!it?.private) notes.push(`${repo} is public. The Hub won’t send anything until it’s private.`)
  if (all.total_count > 1) notes.push(`The app can reach ${all.total_count} repositories. It only needs one: change that under the app’s settings.`)
  if (assign) await api('GET', `/repos/${repo}/assignees/${assign}`, token).catch(() => notes.push(`${assign} can’t be assigned issues there. Give them access, or use another name.`))
  return notes
}

const done = (code, why) => { console.log(why); server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(code), 300) }
const server = http.createServer(async (q, r) => {
  const u = new URL(q.url, HOME), html = (t, b, code = 200) => r.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }).end(page(t, b))
  if (q.headers.host !== `localhost:${PORT}` || q.method !== 'GET') return html('Not here', '', 403)
  try {
    if (u.pathname === '/') {
      const to = org ? `https://github.com/organizations/${owner}/settings/apps/new?state=${STATE}` : `https://github.com/settings/apps/new?state=${STATE}`
      return html('Send Hub notes to GitHub', `<p>This makes a small GitHub app that can open and close issues in <code>${esc(repo)}</code> and nothing else.</p><ol><li>Press the button, then <b>Create GitHub App</b> on the page that opens.</li><li>GitHub then asks where to install it. Choose <b>Only select repositories</b>, pick <code>${esc(name)}</code>, and press <b>Install</b>.</li></ol><form action="${to}" method="post"><input type="hidden" name="manifest" value="${esc(JSON.stringify(manifest))}"><button>Start on GitHub</button></form>`)
    }
    if (u.pathname === '/made') {
      if (u.searchParams.get('state') !== STATE || !u.searchParams.get('code')) return html('That link is old', '<p>Go back to the first page and start again.</p>', 400)
      app = await api('POST', `/app-manifests/${encodeURIComponent(u.searchParams.get('code'))}/conversions`)
      save(`${app.id}:${Buffer.from(app.pem).toString('base64')}`)
      console.log(`Made the app "${app.name}" and saved its key ${google ? `in Secret Manager as ${SECRET}` : 'in feedback-github.env'}.`)
      const to = repoId ? `https://github.com/apps/${app.slug}/installations/new/permissions?target_id=${account.id}&repository_ids[]=${repoId}` : `https://github.com/apps/${app.slug}/installations/new`
      return r.writeHead(302, { location: to }).end()
    }
    if (u.pathname === '/installed') {
      if (!app) return html('Start from the first page', `<p><a href="/">Open it</a></p>`, 400)
      const notes = await check()
      html(notes.length ? 'Connected, with something to fix' : 'Connected', `${notes.map(n => `<p>${esc(n)}</p>`).join('')}<p>You can close this page.</p>`)
      return done(notes.length ? 2 : 0, notes.length ? notes.join('\n') : `Connected to ${repo}. ${google ? `Now tell the server:\n  gcloud compute instances add-metadata readiness-hub --project=${google} --zone=ZONE --metadata=hub-feedback-repo=${repo}${assign ? `,hub-feedback-assign=${assign}` : ''}` : 'Add the lines in feedback-github.env to the server’s settings file, delete feedback-github.env, and restart the Hub.'}`)
    }
    return html('Not here', '', 404)
  } catch (e) { console.error(e.message); html('That didn’t work', `<p>${esc(e.message)}</p><p>Nothing was sent. You can <a href="/">try again</a>.</p>`, 500) }
})
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Open ${HOME} and follow the two steps. This waits for an hour.`)
  if (!quiet) spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [HOME], { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
})
setTimeout(() => done(1, 'Nobody finished the steps, so nothing is connected. Run it again when you’re ready.'), 60 * 60_000).unref()
