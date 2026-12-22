// Builds, pushes and publishes the Apps Script project. It is a Node script rather than an npm
// one-liner because npm runs scripts in cmd.exe on Windows, where bash syntax does not work.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
// npm keeps a flag typed without `--` (npm run deploy --dry-run) for itself and only sets npm_config_dry_run.
const dryRun = args.includes('--dry-run') || process.env.npm_config_dry_run === 'true';
const unknown = args.filter((a) => a.startsWith('-') && a !== '--dry-run');
if (unknown.length > 0) {
  console.error(`Nepoznata opcija: ${unknown.join(' ')}. Dopušteno je samo --dry-run.`);
  console.error(`Unknown option: ${unknown.join(' ')}. Only --dry-run is allowed.`);
  process.exit(1);
}
const positional = args.find((a) => !a.startsWith('-'));

function readIdFile() {
  const file = join(root, 'deployment-id.txt');
  if (!existsSync(file)) return undefined;
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l !== '');
}

const sources = [
  { from: 'naredbeni redak / command line', value: positional },
  { from: 'varijabla DEPLOYMENT_ID / environment variable DEPLOYMENT_ID', value: process.env.DEPLOYMENT_ID || undefined },
  { from: 'deployment-id.txt', value: readIdFile() },
];
const source = sources.find((s) => s.value !== undefined);
const id = source?.value;

if (!id || !/^[A-Za-z0-9_-]{10,}$/.test(id)) {
  if (source) {
    console.error(`ID implementacije "${id}" iz izvora ${source.from} nije ispravan (invalid deployment ID).`);
  } else {
    console.error('Nedostaje ID implementacije (deployment ID).');
  }
  console.error('Upišite ga u datoteku deployment-id.txt u mapi projekta ili pokrenite: npm run deploy -- <ID>');
  console.error('Put the deployment ID in deployment-id.txt or run npm run deploy -- <ID>.');
  process.exit(1);
}

function describeVersion() {
  const r = spawnSync('git', ['describe', '--always', '--dirty'], { cwd: root, encoding: 'utf8' });
  const out = r.status === 0 && r.stdout ? r.stdout.trim() : '';
  if (out) return out;
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const version = describeVersion().replace(/[^A-Za-z0-9 :._-]/g, '-');
const steps = [
  { name: 'npm run push', cmd: 'npm run push' },
  {
    name: 'clasp update-deployment',
    cmd: `npx --no clasp update-deployment ${id} --description "${version}"`,
  },
];

for (const step of steps) {
  if (dryRun) {
    console.log(`[dry-run] ${step.cmd}`);
    continue;
  }
  const r = spawnSync(step.cmd, { cwd: root, shell: true, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`Korak nije uspio: ${step.name}`);
    console.error(`Step failed: ${step.name}`);
    process.exit(r.status ?? 1);
  }
}

if (!dryRun) console.log(`Stranica je ažurirana (deployment ${id}, ${version}).`);
