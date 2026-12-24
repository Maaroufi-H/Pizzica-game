/**
 * Pizzica Master — prepara la cartella da pubblicare su Cloudflare Pages.
 *   node cloudflare/build.mjs            -> dist-cloudflare/
 * Dentro: i file del gioco seguiti da git (niente android/, tools/, docs/, deploy/, cloudflare/),
 * piu' _worker.js (API + base D1), _routes.json (solo le API passano dal Worker) e _headers (cache).
 * Nessuna dipendenza. La cartella dist-cloudflare/ non e' seguita da git.
 */
import { execFileSync } from 'node:child_process';
import { promises as fsp, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'dist-cloudflare');
const HERE = join(ROOT, 'cloudflare');

const EXCLUDED_DIRS = ['android/', 'tools/', 'docs/', 'deploy/', 'cloudflare/', '.github/'];
const EXCLUDED_FILES = new Set(['package.json', 'package-lock.json', 'render.yaml', '.gitignore', '.assetsignore', 'wrangler.jsonc']);
const MAX_FILES = 1000;                 // limite del caricamento dal cruscotto di Pages
const MAX_BYTES = 25 * 1024 * 1024;     // limite per file (25 MiB)

const tracked = execFileSync('git', ['-C', ROOT, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 })
    .split('\0').filter(Boolean);
const files = tracked.filter((f) =>
    !EXCLUDED_DIRS.some((d) => f.startsWith(d)) && !EXCLUDED_FILES.has(f) && !/\.md$/i.test(f));

await fsp.rm(OUT, { recursive: true, force: true });
let total = 0, biggest = ['', 0];
const media = {};   // '/nome.mp3' -> byte: il Worker ne ha bisogno per le richieste Range
for (const f of files) {
    const src = join(ROOT, f), dst = join(OUT, f);
    const st = await fsp.stat(src);
    if (st.size > MAX_BYTES) throw new Error(`${f}: ${st.size} byte, oltre il limite di 25 MiB`);
    await fsp.mkdir(dirname(dst), { recursive: true });
    await fsp.copyFile(src, dst);
    total += st.size; if (st.size > biggest[1]) biggest = [f, st.size];
    if (/\.(mp3|mp4)$/i.test(f)) media['/' + f] = st.size;
}

// matrice di partenza: scritta nella base D1 solo se e' vuota
let seed = 'null';
const seedCfg = join(HERE, 'seed', 'dance-config.json'), seedHist = join(HERE, 'seed', 'dance-history.json');
if (existsSync(seedCfg)) {
    seed = JSON.stringify({
        config: JSON.parse(await fsp.readFile(seedCfg, 'utf8')),
        history: existsSync(seedHist) ? JSON.parse(await fsp.readFile(seedHist, 'utf8')) : [],
    });
}
const worker = await fsp.readFile(join(HERE, '_worker.js'), 'utf8');
const MARK = 'const SEED = null; /*__SEED__*/';
if (!worker.includes(MARK)) throw new Error('riga SEED non trovata in cloudflare/_worker.js');
const MARK_MEDIA = 'const MEDIA = {}; /*__MEDIA__*/';
if (!worker.includes(MARK_MEDIA)) throw new Error('riga MEDIA non trovata in cloudflare/_worker.js');
await fsp.writeFile(join(OUT, '_worker.js'), worker
    .replace(MARK, () => `const SEED = ${seed};`)
    .replace(MARK_MEDIA, () => `const MEDIA = ${JSON.stringify(media)};`));

// con un 404.html alla radice Pages risponde 404 per un file che non esiste
// (senza, serve index.html con 200 a qualunque indirizzo: uno sprite mancante sembrerebbe una pagina)
await fsp.copyFile(join(HERE, '404.html'), join(OUT, '404.html'));

await fsp.writeFile(join(OUT, '_routes.json'), JSON.stringify({
    version: 1,
    include: ['/api/*', '/dance-config.json', '/index.html', '/admin.html', '/*.mp3', '/*.mp4'],
    exclude: [],
}, null, 2));

// stessa regola di deploy/server.mjs: media immutabili 24 h (uno sprite modificato cambia NOME),
// codice del gioco sempre rivalidato (comportamento di default di Pages)
const DAY = 'Cache-Control: public, max-age=86400';
await fsp.writeFile(join(OUT, '_headers'),
    ['webp', 'png', 'jpg', 'jpeg', 'mp3', 'mp4'].map((e) => `/*.${e}\n  ${DAY}\n`).join('') +
    // decorazioni di Natale: sempre rivalidate (possono essere ritoccate senza cambiare nome)
    '/natale/*\n  ! Cache-Control\n' +
    '/manifest.webmanifest\n  Content-Type: application/manifest+json; charset=utf-8\n' +
    '/*\n  X-Content-Type-Options: nosniff\n');

const count = files.length + 4;
if (count > MAX_FILES) throw new Error(`${count} file: oltre il limite di ${MAX_FILES} del caricamento dal cruscotto`);
console.log(`dist-cloudflare: ${count} file, ${(total / 1048576).toFixed(1)} MiB, il piu' grande ${biggest[0]} (${(biggest[1] / 1048576).toFixed(1)} MiB), seed ${seed === 'null' ? 'assente' : 'presente'}`);
