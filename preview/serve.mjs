// Local preview of the order page: builds dist/Index.html, fills the podaci scriptlet from
// preview/fixture.json and injects a stub google.script.run. The stub is added only to the served
// copy; dist/ is never touched by it.
import { build } from 'esbuild';
import { Buffer } from 'node:buffer';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import process from 'node:process';
import { promisify } from 'node:util';

const HOST = '127.0.0.1';
const PORT = 4390;
const SCRIPTLET = '<?!= podaci ?>';

const STUB = `<script>
function total(payload) {
  var data = JSON.parse(document.getElementById('podaci').textContent);
  var sum = 0;
  data.proizvodi.forEach(function (p) { sum += (payload.kolicine[p.sifra] || 0) * p.cijenaCenti; });
  var s = data.postavke;
  var c = s.drzave.filter(function (d) { return d.naziv === payload.drzava; })[0];
  var free = c.besplatnaDostavaOdCenti !== null && sum >= c.besplatnaDostavaOdCenti;
  var cod = payload.nacinPlacanja === 'pouzece' && payload.drzava === 'Hrvatska' ? s.pouzeceCenti : 0;
  return sum + (free ? 0 : c.dostavaCenti) + cod;
}
window.google = { script: { run: (function make(success, failure) {
  return {
    withSuccessHandler: function (fn) { return make(fn, failure); },
    withFailureHandler: function (fn) { return make(success, fn); },
    submitOrder: function (payload) {
      console.log('submitOrder', payload);
      setTimeout(function () {
        if (payload.ime === 'greška') { if (failure) failure(new Error('stub failure')); return; }
        if (!success) return;
        if (payload.ime === 'poruka') {
          success({ ok: false, poruka: 'Stranica je istekla. Osvježite je i pošaljite narudžbu ponovno.' });
        } else {
          success({ ok: true, broj: 27, ukupnoCenti: total(payload), email: payload.email, poslano: payload.ime !== 'čeka' });
        }
      }, 1000);
    }
  };
})() } };
</script>`;

async function loadJsonForHtml() {
  const out = await build({
    entryPoints: ['src/server/pageData.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  });
  const code = Buffer.from(out.outputFiles[0].text).toString('base64');
  return (await import(`data:text/javascript;base64,${code}`)).jsonForHtml;
}

const run = promisify(execFile);
let queue = Promise.resolve();

async function render() {
  await run(process.execPath, ['build.mjs']);
  const jsonForHtml = await loadJsonForHtml();
  const fixture = JSON.parse(await readFile('preview/fixture.json', 'utf8'));
  fixture.token = `preview.${Date.now()}`;
  const html = await readFile('dist/Index.html', 'utf8');
  if (!html.includes(SCRIPTLET)) throw new Error(`dist/Index.html lacks ${SCRIPTLET}`);
  return html
    .replace(SCRIPTLET, () => jsonForHtml(fixture))
    .replace('</head>', () => `<meta name="viewport" content="width=device-width, initial-scale=1">${STUB}</head>`);
}

createServer((req, res) => {
  if (req.method !== 'GET' || (req.url ?? '').split('?')[0] !== '/') {
    res.writeHead(404).end('Not found');
    return;
  }
  // Rebuilding on every load keeps the preview current; requests are serialised because the build clears dist/.
  const job = queue.then(render);
  queue = job.then(() => undefined, () => undefined);
  job.then(
    (html) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html),
    (error) => res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(String(error)),
  );
}).listen(PORT, HOST, () => {
  process.stdout.write(`Preview: http://${HOST}:${PORT}/\n`);
});
