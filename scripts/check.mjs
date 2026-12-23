import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'public/index.html','public/day.html','public/admin/index.html','public/assets/css/main.css','public/assets/css/admin.css',
  'public/assets/js/app.js','public/assets/js/day.js','public/assets/js/admin.js','functions/api/site.js','functions/api/day.js',
  'functions/api/media/[[path]].js','functions/api/admin/login.js','functions/api/admin/health.js','functions/api/admin/upload.js','functions/api/admin/contacts.js','functions/api/admin/media.js','functions/api/admin/subscribers.js','functions/api/admin/slides.js','functions/api/admin/thumbs.js','public/assets/css/refresh.css','public/assets/js/theme.js','migrations/0000_initial.sql','migrations/0002_communications_and_slides.sql'
];
let failed = false;
for (const file of required) {
  if (!existsSync(join(root,file))) { console.error(`Missing: ${file}`); failed = true; }
}
if (existsSync(join(root,'wrangler.jsonc')) || existsSync(join(root,'wrangler.toml'))) {
  console.error('Active Wrangler config found. Dashboard-first package must not include one.'); failed = true;
}
function walk(dir) {
  return readdirSync(dir).filter(name => !['node_modules','.git','.wrangler'].includes(name)).flatMap(name => {
    const path = join(dir,name); return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
for (const file of walk(root).filter(file => file.endsWith('.js') || file.endsWith('.mjs'))) {
  // Browser files are classic scripts; package.json marks the project as ES modules.
  const classic = file.includes(`${join('public','assets')}`);
  const result = classic
    ? spawnSync(process.execPath,['--input-type=commonjs','--check'],{encoding:'utf8',input:readFileSync(file,'utf8')})
    : spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  if (result.status !== 0) { console.error(`Syntax error: ${file}\n${result.stderr}`); failed = true; }
}
for (const file of ['package.json','public/manifest.webmanifest','public/_routes.json']) {
  try { JSON.parse(readFileSync(join(root,file),'utf8')); } catch (error) { console.error(`Invalid JSON: ${file}: ${error.message}`); failed = true; }
}
for (const file of walk(join(root,'functions')).filter(file => file.endsWith('.js'))) {
  const source = readFileSync(file,'utf8');
  for (const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const target = resolve(dirname(file),match[1]);
    if (!existsSync(target)) { console.error(`Broken import in ${file}: ${match[1]}`); failed = true; }
  }
}

const mediaRoute = readFileSync(join(root,'functions/api/media/[[path]].js'),'utf8');
for (const token of ['onRequestHead','accept-ranges','content-range','no-transform']) {
  if (!mediaRoute.includes(token)) { console.error(`Missing iPhone media-delivery requirement: ${token}`); failed = true; }
}
const publicVideoSources = ['public/assets/js/app.js','public/assets/js/day.js','public/assets/js/admin.js'].map(file => readFileSync(join(root,file),'utf8')).join('\n');
if (!publicVideoSources.includes('webkit-playsinline')) { console.error('Missing webkit-playsinline support.'); failed = true; }
const daySource = readFileSync(join(root,'public/assets/js/day.js'),'utf8');
if (!daySource.includes('video-thumbnail') || !daySource.includes('mountNativeVideo')) { console.error('Missing iPhone-safe gallery video mounting.'); failed = true; }

if (failed) process.exit(1);
console.log('V28 project checks passed.');
