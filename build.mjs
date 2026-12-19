import { build } from 'esbuild';
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import vm from 'node:vm';

// Functions that google.script.run or Apps Script triggers call by name.
const SERVER_GLOBALS = [
  'doGet',
  'submitOrder',
  'onOpen',
  'postaviTablicu',
  'osvjeziCjenik',
  'izveziKatalog',
  'ponoviNeuspjele',
  'ukljuciAutomatskePonude',
  'retryFailed',
];

await rm('dist', { recursive: true, force: true });
await mkdir('dist');

// Apps Script and google.script.run only see top-level function declarations, so the bundle's
// exports are forwarded by a footer.
const server = await build({
  entryPoints: ['src/server/main.ts'],
  bundle: true,
  format: 'iife',
  globalName: '__app',
  target: 'es2020',
  platform: 'neutral',
  minify: false,
  write: false,
  outfile: 'dist/Code.js',
});
const footer = SERVER_GLOBALS.map(
  (name) => `function ${name}(...args) { return __app.${name}(...args); }`,
).join('\n');
const serverCode = `${server.outputFiles[0].text}\n${footer}\n`;

const sandbox = {};
vm.createContext(sandbox);
try {
  vm.runInContext(serverCode, sandbox);
} catch (error) {
  throw new Error(
    `Build failed: the server bundle threw when loaded. Server modules must not call Apps Script services at load time, only inside functions. Original error: ${error instanceof Error ? error.message : String(error)}`,
    { cause: error },
  );
}
for (const name of SERVER_GLOBALS) {
  if (typeof sandbox.__app?.[name] !== 'function') {
    throw new Error(`Build failed: "${name}" is listed in SERVER_GLOBALS but is not exported from src/server/main.ts`);
  }
}
await writeFile('dist/Code.js', serverCode);

const page = await build({
  entryPoints: ['src/page/page.ts'],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  write: false,
  outfile: 'page.js',
});
const js = page.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = (await readFile('src/page/page.css', 'utf8')).replace(/<\/style/gi, '<\\/style');
let html = await readFile('src/page/index.html', 'utf8');
for (const placeholder of ['<!-- PAGE_CSS -->', '<!-- PAGE_JS -->', '<!-- LOGO -->']) {
  if (!html.includes(placeholder)) {
    throw new Error(`Build failed: src/page/index.html has no ${placeholder}`);
  }
}
const logoFile = await readFile('src/page/logo.png');
if (logoFile.length > 20 * 1024) {
  throw new Error(`Build failed: src/page/logo.png is ${String(logoFile.length)} bytes; it must stay under 20 KB because it is inlined in every page load.`);
}
const logo = `data:image/png;base64,${logoFile.toString('base64')}`;
html = html
  .replace('<!-- LOGO -->', () => logo)
  .replace('<!-- PAGE_CSS -->', () => `<style>${css}</style>`)
  .replace('<!-- PAGE_JS -->', () => `<script>${js}</script>`);
const dataElement = '<script type="application/json" id="podaci"><?!= podaci ?></script>';
if (!html.includes(dataElement)) {
  throw new Error('Build failed: dist/Index.html lacks the podaci data element.');
}
// HtmlService would read a "<?" or "?>" inside the inlined code as a template scriptlet.
if (js.includes('<?') || js.includes('?>') || css.includes('<?') || css.includes('?>')) {
  throw new Error('Build failed: the inlined page JS or CSS contains "<?" or "?>".');
}
if (html.split('<?').length !== 2 || html.split('?>').length !== 2) {
  throw new Error('Build failed: dist/Index.html has a scriptlet besides the podaci element.');
}
await writeFile('dist/Index.html', html);

await copyFile('appsscript.json', 'dist/appsscript.json');
// Opened by izveziKatalog through HtmlService.createTemplateFromFile; not part of the bundle.
await copyFile('src/server/exportDialog.html', 'dist/exportDialog.html');

for (const file of ['Code.js', 'Index.html', 'exportDialog.html', 'appsscript.json']) {
  console.log(`dist/${file}: ${(await stat(`dist/${file}`)).size} bytes`);
}
