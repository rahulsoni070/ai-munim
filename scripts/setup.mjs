// One command that gets the app ready on a laptop:  npm run setup
// Safe to run again. It never prints a secret.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const step = (text) => console.log(`\n== ${text}`);
const stop = (text) => { console.error(`\n${text}\n`); process.exit(1); };
const run = (cmd, args) => {
  if (spawnSync(cmd, args, { stdio: 'inherit' }).status !== 0) stop('This step failed. Read the message above, fix it, and run "npm run setup" again.');
};

step('1. Settings (.env)');
if (!existsSync('.env')) copyFileSync('.env.example', '.env');
let env = readFileSync('.env', 'utf8');
const value = (key) => env.match(new RegExp(`^${key}=["']?([^"'\\r\\n]*)`, 'm'))?.[1] ?? null;
const set = (key, text) => {
  const line = `${key}="${text}"`;
  env = value(key) === null ? `${env.trimEnd()}\n${line}\n` : env.replace(new RegExp(`^${key}=.*$`, 'm'), () => line);
};

// An older .env may miss the newer lines. Add them with their normal values.
for (const [, key, text] of readFileSync('.env.example', 'utf8').matchAll(/^([A-Z_]+)=["']?([^"'\r\n]*)/gm)) {
  if (value(key) === null) set(key, text);
}
if (!value('JWT_SECRET')) set('JWT_SECRET', randomBytes(48).toString('base64url'));
if (!value('AI_SERVICE_SECRET')) set('AI_SERVICE_SECRET', randomBytes(48).toString('base64url'));
if (!value('LLM_API_KEY')) set('EMBED_MODEL', ''); // no key: search the GST list by spelling
writeFileSync('.env', env);

for (const key of ['DATABASE_URL', 'DATABASE_URL_POOLED']) {
  if (!value(key) || value(key).includes('USER:PASSWORD')) {
    stop(`Open the .env file, paste your Neon address in ${key}, save, and run "npm run setup" again.`);
  }
}
console.log(value('LLM_API_KEY') ? 'AI key found.' : 'No AI key: the app will use simple rules.');

step('2. Tables');
run('npx', ['dbmate', 'up']);

step('3. Python for the demo data');
const python = ['python3.13', 'python3.12', 'python3.11', 'python3'].find((p) => spawnSync(p, ['--version']).status === 0);
if (!python) stop('Python 3 is missing. Install it from python.org, then run "npm run setup" again.');
if (!existsSync('.venv')) run(python, ['-m', 'venv', '.venv']);
const venv = '.venv/bin/python';
run(venv, ['-m', 'pip', 'install', '-q', '-r', 'db/seeds/requirements.txt', '-r', 'db/gst/requirements.txt']);

step('4. Demo shop');
run(venv, ['db/seeds/seed.py']);

step('5. GST list');
if (spawnSync(venv, ['db/gst/ingest.py'], { stdio: 'inherit' }).status !== 0) {
  console.log('The GST list did not load. Everything else works. Try later: .venv/bin/python db/gst/ingest.py');
}

console.log('\nReady. Start it with:  npm run dev   then open http://localhost:5173\n');
