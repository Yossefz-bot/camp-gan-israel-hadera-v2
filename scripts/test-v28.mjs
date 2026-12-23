/* V28 regression tests. Uses an in-memory SQLite database that behaves like D1. Needs Node 22.5+. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { onRequestGet as site } from '../functions/api/site.js';
import { onRequestPost as lead } from '../functions/api/lead.js';
import { onRequestPost as adminLogin } from '../functions/api/admin/login.js';
import { onRequestPost as changePassword } from '../functions/api/admin/password.js';
import { onRequestPost as ops } from '../functions/api/admin/ops.js';
import { onRequestPost as agentLogin } from '../functions/api/callcenter/login.js';
import { onRequest as thumbs } from '../functions/api/admin/thumbs.js';
import { onRequestGet as media } from '../functions/api/media/[[path]].js';

const sqlite = new DatabaseSync(':memory:');
for (const file of ['0000_initial','0002_communications_and_slides','0003_management_upgrade','0008_crm_campaigns','0009_operations_v27'])
  sqlite.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'));
const statement = (sql, args = []) => ({
  bind: (...values) => statement(sql, values),
  first: async () => sqlite.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
  run: async () => ({ meta: { last_row_id: Number(sqlite.prepare(sql).run(...args).lastInsertRowid) } })
});
const store = new Map();
const object = (key, value) => ({ key, size: value.body.byteLength, httpEtag: `"${value.body.byteLength}"`, body: value.body, writeHttpMetadata: h => h.set('content-type', value.type) });
const env = {
  ADMIN_PASSWORD: 'first-password', SESSION_SECRET: 'x'.repeat(40),
  DB: { prepare: sql => statement(sql), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } },
  MEDIA: {
    get: async key => store.has(key) ? object(key, store.get(key)) : null,
    head: async key => store.has(key) ? object(key, store.get(key)) : null,
    put: async (key, body, o) => { store.set(key, { body, type: o.httpMetadata.contentType }); },
    list: async ({ prefix }) => ({ objects: [...store.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })), truncated: false })
  }
};
const post = (body, headers = {}, ip = '1.1.1.1') => new Request('https://camp.test/api', { method:'POST', headers:{ 'content-type':'application/json', 'CF-Connecting-IP':ip, ...headers }, body:JSON.stringify(body) });

const login = await adminLogin({ env, request: post({ password:'first-password' }) });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0] }, csrf = (await login.json()).csrf;

assert.equal((await changePassword({ env, request: post({ current_password:'first-password', new_password:'second-password', confirm_password:'second-password' }, { ...headers, 'x-csrf-token':csrf }) })).status, 200);
const salt = sqlite.prepare("SELECT value FROM settings WHERE key='admin_password_salt'").get().value;
assert.match(salt, /^i100000:/, 'iterations stay within the Cloudflare limit');
assert.equal((await adminLogin({ env, request: post({ password:'second-password' }) })).status, 200);
assert.equal((await adminLogin({ env, request: post({ password:'first-password' }) })).status, 401);
const publicText = await (await site({ env })).text();
assert.ok(!publicText.includes(salt) && !/admin_password/.test(publicText), 'credentials never reach the public API');
console.log('PASS admin password change, no public leak');

const newUser = { action:'user', name:'טלפן', username:'agent', password:'agent-pass' };
assert.equal((await ops({ env, request: post(newUser, headers) })).status, 403, 'CSRF token is required');
assert.equal((await ops({ env, request: post(newUser, { ...headers, 'x-csrf-token':csrf }) })).status, 200);
assert.equal((await agentLogin({ env, request: post({ username:'agent', password:'agent-pass' }) })).status, 200);
const oldHash = createHash('sha256').update('oldsalt:legacy-pass').digest('hex');
sqlite.prepare("INSERT INTO app_users(name,username,password_hash,password_salt) VALUES('ותיק','veteran',?,'oldsalt')").run(oldHash);
for (let i = 0; i < 2; i += 1) assert.equal((await agentLogin({ env, request: post({ username:'veteran', password:'legacy-pass' }) })).status, 200, 'existing users keep their password');
assert.match(sqlite.prepare("SELECT password_salt s FROM app_users WHERE username='veteran'").get().s, /^i100000:/);
const attempts = []; for (let i = 0; i < 25; i += 1) attempts.push((await agentLogin({ env, request: post({ username:'agent', password:`bad${i}` }, {}, '2.2.2.2') })).status);
assert.deepEqual([attempts.filter(s => s === 401).length, attempts.filter(s => s === 429).length], [20, 5]);
console.log('PASS call-center login, upgrade of old hashes, attempt limit');

const leads = []; for (let i = 0; i < 22; i += 1) leads.push((await lead({ env, request: post({ name:'הורה', phone:'0501234567', consent:true }, {}, '3.3.3.3') })).status);
assert.deepEqual([leads.filter(s => s === 200).length, leads.filter(s => s === 429).length], [20, 2]);
console.log('PASS updates form limit');

sqlite.exec("INSERT INTO days(id,slug,title,date,status,sort_order) VALUES(1,'a','יום ריק','2026-08-07','published',0),(2,'b','יום מלא','2026-08-05','published',5)");
sqlite.exec("INSERT INTO media(day_id,kind,object_key,mime_type,status) VALUES(2,'image','days/2/a.jpg','image/jpeg','published')");
assert.equal((await (await site({ env })).json()).latest_day.title, 'יום מלא');
console.log('PASS latest day skips empty galleries');

store.set('days/2/a.jpg', { body: new Uint8Array(5000), type:'image/jpeg' });
const load = w => media({ env, params:{ path:['days','2','a.jpg'] }, request: new Request(`https://camp.test/api/media/days/2/a.jpg${w}`) });
for (const w of [640, 1600]) { const r = await load(`?w=${w}`); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/api/media/days/2/a.jpg', 'every width falls back to the same original'); }
const put = (key, extra) => thumbs({ env, request: new Request(`https://camp.test/api/admin/thumbs?w=640&key=${key}`, { method:'PUT', headers:{ 'content-type':'image/webp', ...extra }, body:new Uint8Array(90) }) });
assert.equal((await put('days/2/a.jpg', {})).status, 401);
assert.equal((await put('missing.jpg', { ...headers, 'x-csrf-token':csrf })).status, 404);
assert.equal((await put('days/2/a.jpg', { ...headers, 'x-csrf-token':csrf })).status, 200);
assert.equal((await load('?w=640')).headers.get('content-type'), 'image/webp');
assert.equal((await load('')).headers.get('content-length'), '5000', 'the original is untouched');
console.log('PASS light image copies');
