// What can a signed-in visitor's browser reach? Run: node --test tests/exposure.test.cjs
const { test } = require('node:test'); const assert = require('node:assert'); const vm = require('node:vm'); const fs = require('node:fs')
const src = fs.readFileSync(`${__dirname}/../Code.gs`, 'utf8')
const OWNER = 'owner@wing.example', SECRETS = { GITHUB_TOKEN: 'tok-secret', CHATBOT_API_KEY: 'key-secret', APP_NAME: 'Hub', SOURCE_FOLDER_ID: 'folder', DB_SPREADSHEET_ID: 'sheet', CAPWATCH_ORGID: '1' }
function run(caller) {
  const did = [], logs = []
  const touch = name => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => name : k === 'then' ? undefined : touch(`${name}.${String(k)}`)), apply: () => { did.push(name); throw new Error(`REACHED ${name}`) } })
  const g = {
    Logger: { log: m => logs.push(String(m)) }, console, JSON, Date, Math, Object, String, Number, Array,
    Session: { getActiveUser: () => ({ getEmail: () => caller }), getEffectiveUser: () => ({ getEmail: () => OWNER }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => SECRETS[k] ?? null, getProperties: () => ({ ...SECRETS }), setProperty: k => did.push(`set ${k}`) }), getUserProperties: () => ({ getProperty: () => 'eservices-login', setProperty: () => did.push('set login') }) },
    ScriptApp: { getProjectTriggers: () => [{ getUniqueId: () => 'real-trigger', getHandlerFunction: () => 'x' }], newTrigger: () => { did.push('newTrigger'); throw new Error('REACHED newTrigger') } },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() { did.push('cache.remove') } }) },
    AdminDirectory: touch('AdminDirectory'), AdminReports: touch('AdminReports'), DriveApp: touch('DriveApp'), SpreadsheetApp: touch('SpreadsheetApp'), UrlFetchApp: touch('UrlFetchApp'), Browser: touch('Browser'), HtmlService: touch('HtmlService'), Utilities: touch('Utilities'), ContentService: touch('ContentService'),
  }
  const ctx = vm.createContext(g); vm.runInContext(src, ctx)
  const names = [...src.matchAll(/^function (\w+)\(/gm)].map(m => m[1])
  return { ctx, did, logs, open: names.filter(n => !n.endsWith('_')), names }
}
const call = (r, fn, ...a) => { r.did.length = 0; try { return { out: r.ctx[fn](...a) } } catch (e) { return { err: e.message } } }
const FOR_EVERYONE = ['doGet', 'getAppConfig', 'getAppData', 'createGitHubIssue', 'include']

test('a visitor can reach only the five functions the page uses', () => {
  const r = run('visitor@wing.example')
  for (const fn of r.open.filter(n => !FOR_EVERYONE.includes(n))) for (const arg of [undefined, 'GITHUB_TOKEN', { triggerUid: 'guess' }]) {
    const x = call(r, fn, arg)
    assert.match(x.err ?? `returned ${JSON.stringify(x.out)}`, /Only the Readiness Hub administrator/, fn)
    assert.deepEqual(r.did, [], `${fn} did something before refusing`)
  }
  assert.deepEqual(FOR_EVERYONE.filter(n => !r.open.includes(n)), [])
})
test('no public function hands back a secret, even to the owner', () => {
  for (const who of ['visitor@wing.example', OWNER]) { const r = run(who); for (const fn of r.open) { const x = call(r, fn, 'GITHUB_TOKEN'); assert.doesNotMatch(JSON.stringify(x) ?? '', /secret|eservices-login/, `${who} ${fn}`) } assert.doesNotMatch(r.logs.join('\n'), /tok-secret|key-secret|eservices-login/) }
})
test('an unidentified caller is refused unless it is a real trigger of this project', () => {
  const r = run('')
  assert.match(call(r, 'downloadAndSync').err, /Only the/); assert.match(call(r, 'downloadAndSync', { triggerUid: 'guess' }).err, /Only the/)
  for (const fn of ['downloadAndSync', 'syncDriveToSheet', 'collectGoogleAdoptionData', 'getCapwatch']) assert.doesNotMatch(call(r, fn, { triggerUid: 'real-trigger' }).err ?? '', /Only the/, fn)
})
test('the owner can still run every job, and triggers keep their names', () => {
  const r = run(OWNER)
  for (const fn of ['syncDriveToSheet', 'getCapwatch', 'downloadAndSync', 'collectGoogleAdoptionData', 'setupCapwatchTrigger', 'setupGoogleAdoptionTrigger', 'showCurrentConfig']) assert.doesNotMatch(call(r, fn).err ?? '', /Only the|is not defined/, fn)
  for (const h of ['downloadAndSync', 'collectGoogleAdoptionData']) assert.ok(src.includes(`newTrigger('${h}')`) && r.open.includes(h))
})
test('nothing calls a helper by its old name', () => {
  const r = run(OWNER); const hidden = r.names.filter(n => n.endsWith('_')).map(n => n.slice(0, -1)).filter(n => !r.open.includes(n))
  const page = fs.readFileSync(`${__dirname}/../Index.html`, 'utf8').match(/<\?[\s\S]*?\?>/g).join('\n')
  for (const n of hidden) assert.doesNotMatch(src + page, new RegExp(`\\b${n}\\(`), n)
})
test('saving the eServices login works from the editor and leaves no copy in Script Properties', () => {
  const r = run(OWNER), script = { ESERVICES_USERNAME: ' 123456 ', ESERVICES_PASSWORD: 'p$ss word' }, user = {}
  r.ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: k => script[k] ?? null, deleteProperty: k => delete script[k] }), getUserProperties: () => ({ setProperty: (k, v) => { user[k] = v } }) }
  r.ctx.Utilities = { base64Encode: v => Buffer.from(v).toString('base64') }
  assert.equal(call(r, 'setCapwatchAuthorization').err, undefined)
  assert.equal(Buffer.from(user.CAPWATCH_AUTHORIZATION, 'base64').toString(), '123456:p$ss word'); assert.deepEqual(script, {})
  assert.match(call(r, 'setCapwatchAuthorization').err, /ESERVICES_USERNAME/)
  assert.doesNotMatch(src, /Browser\./)
})
