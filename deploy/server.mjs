/**
 * Pizzica Master - serveur statique minimal pour apps.marofai.site
 * - support des requetes Range (seek audio/mp4)
 * - aucun listing de repertoire, aucune donnee sensible
 * Lancement: PORT=3020 node deploy/server.mjs  (racine servie = dossier parent)
 * ROOT_DIR=/chemin  pour servir une autre racine (ex: multi-versions v1/v2/v3)
 */
import { createServer } from 'node:http';
import { promises as fsp, createReadStream } from 'node:fs';
import { join, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(process.env.ROOT_DIR || fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT || 3020);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
};

// cache long pour les gros medias immuables, court pour le code du jeu
function cacheControl(ext, name) {
    if (name === 'dance-config.json') return 'no-store';
    if (['.mp3', '.mp4', '.png', '.webp', '.jpg', '.jpeg'].includes(ext)) {
        return 'public, max-age=86400';
    }
    // V22: html/css/js/json sempre rivalidati (il browser mostrava per 5 min la vecchia versione)
    if (['.html', '.css', '.js', '.mjs', '.json', '.webmanifest'].includes(ext)) return 'no-cache';
    return 'public, max-age=300';
}

// V22: pool Postgres (Railway) creato al primo uso; senza variabili o senza modulo -> null (503)
let pgPool = null, pgTried = false;
async function getPool() {
    if (pgPool || pgTried) return pgPool;
    pgTried = true;
    const e = process.env;
    if (!e.RAILWAY_PG_PROXY || !e.POSTGRES_USER) return null;
    try {
        const pg = (await import('pg')).default;
        pgPool = new pg.Pool({ host: e.RAILWAY_PG_PROXY, port: +e.RAILWAY_PG_PROXY_PORT, user: e.POSTGRES_USER,
            password: e.RAILWAY_PG_PASSWORD, database: e.POSTGRES_DB, ssl: { rejectUnauthorized: false }, max: 3 });
        await pgPool.query(`create table if not exists pizzica_players (
            key text primary key, name text not null, level int not null default 1, best_level int not null default 1,
            games int not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`);
        // V44: punteggio della partita in corso e record (classifica)
        await pgPool.query('alter table pizzica_players add column if not exists score real not null default 0');
        await pgPool.query('alter table pizzica_players add column if not exists best_score real not null default 0');
    } catch (err) { console.error('postgres non disponibile:', err.message); pgPool = null; }
    return pgPool;
}

// V41: base LEGGERA in un file JSON (DATA_DIR/players.json), usata quando Postgres non e' configurato.
// Pochi giocatori: un documento per giocatore, scrittura atomica (file temporaneo + rename),
// scritture in coda una alla volta. Nessun modulo da installare.
const DATA_DIR = resolve(process.env.DATA_DIR || ROOT);
const PLAYERS_FILE = join(DATA_DIR, 'players.json');
let playersCache = null, writeChain = Promise.resolve();
async function loadPlayers() {
    if (playersCache) return playersCache;
    try { playersCache = JSON.parse(await fsp.readFile(PLAYERS_FILE, 'utf8')); } catch (e) { playersCache = {}; }
    if (!playersCache || typeof playersCache !== 'object' || Array.isArray(playersCache)) playersCache = {};
    return playersCache;
}
function savePlayers() {
    writeChain = writeChain.then(async () => {
        await fsp.mkdir(DATA_DIR, { recursive: true });
        const tmp = PLAYERS_FILE + '.tmp';
        await fsp.writeFile(tmp, JSON.stringify(playersCache, null, 1));
        await fsp.rename(tmp, PLAYERS_FILE);
    }).catch((e) => console.error('players.json:', e.message));
    return writeChain;
}
// V44: PUNTEGGIO e CLASSIFICA. Il gioco manda il punteggio della partita in corso a ogni livello superato:
// si conserva quello (per riprendere) e il migliore di sempre (per la classifica). Il valore e' dichiarato dal
// gioco: lo si accetta solo fra 0 e il numero di livelli superati (un punto al massimo per livello).
const MAX_SCORE = 15;              // un punto per livello: CONFIG.MAX_LEVEL di game.js
const BOARD_MAX = 100;             // righe della classifica
const ADMIN_KEY = 'hatem_admin';   // il profilo di prova non entra in classifica
function cleanScore(v, level, completed) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;      // versione vecchia del gioco: non lo manda
    const cap = completed ? MAX_SCORE : Math.min(MAX_SCORE, Math.max(0, level - 1));
    return Math.round(Math.max(0, Math.min(cap, v)) * 100) / 100;
}
const pub = (p) => ({ name: p.name, level: p.level, best_level: p.best_level, games: p.games, score: p.score || 0, best_score: p.best_score || 0 });
const fileStore = {
    async login(key, name) {
        const all = await loadPlayers(); const now = new Date().toISOString();
        if (!all[key]) all[key] = { name, level: 1, best_level: 1, games: 0, created_at: now, updated_at: now };
        else all[key].updated_at = now;
        await savePlayers(); return pub(all[key]);
    },
    async progress(key, level, best, games, score) {
        const all = await loadPlayers(); const p = all[key];
        if (!p) return null;
        p.level = level; p.best_level = Math.max(p.best_level, best); p.games += games; p.updated_at = new Date().toISOString();
        // V44: il record sale, il punteggio in corso segue la partita (finiti tutti i livelli riparte da 0)
        if (score !== null) { p.best_score = Math.max(p.best_score || 0, score); p.score = games ? 0 : score; }
        await savePlayers(); return pub(p);
    },
    // V44: classifica — il miglior punteggio di ogni giocatore che ha superato almeno un livello
    async board() {
        const all = await loadPlayers();
        return Object.entries(all).filter(([k, p]) => k !== ADMIN_KEY && (p.best_score || 0) > 0)
            .sort(([, a], [, b]) => (b.best_score - a.best_score) || String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()))
            .slice(0, BOARD_MAX).map(([, p]) => ({ name: p.name, score: p.best_score, best_level: p.best_level, games: p.games }));
    },
    async list() {
        const all = await loadPlayers();
        return Object.values(all).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 500);
    },
};

const server = createServer(async (req, res) => {
    try {
        // V22: giocatori — nome, livello da riprendere, record. Postgres Railway (la base di
        // marofai.site), variabili in /etc/pizzica-game/db.env; modulo 'pg' in app/node_modules.
        if (req.method === 'POST' && (req.url === '/api/player/login' || req.url === '/api/player/progress')) {
            let body = '';
            req.on('data', (c) => { body += c; if (body.length > 2000) req.destroy(); });
            req.on('end', async () => {
                try {
                    const pool = await getPool();
                    const data = JSON.parse(body || '{}');
                    const name = String(data.name || '').replace(/\s+/g, ' ').trim().slice(0, 24);
                    if (!/^[\p{L}\p{N} _.'\-]{2,24}$/u.test(name)) { res.writeHead(400, { 'Content-Type': 'text/plain' }).end('nome non valido'); return; }
                    const key = name.toLowerCase();
                    let row;
                    if (req.url === '/api/player/login') {
                        row = !pool ? await fileStore.login(key, name) : (await pool.query(
                            `insert into pizzica_players (key, name) values ($1, $2)
                             on conflict (key) do update set updated_at = now()
                             returning name, level, best_level, games, score, best_score`, [key, name])).rows[0];
                    } else {
                        const level = Math.max(1, Math.min(99, parseInt(data.level, 10) || 1));
                        const completed = data.completed === true;
                        const score = cleanScore(data.score, level, completed);          // V44
                        row = !pool ? await fileStore.progress(key, level, completed ? 99 : Math.max(1, level - 1), completed ? 1 : 0, score) : (await pool.query(
                            `update pizzica_players set level = $2, best_level = greatest(best_level, $3),
                             games = games + $4, updated_at = now(),
                             score = case when $5::real is null then score when $4 > 0 then 0 else $5::real end,
                             best_score = greatest(best_score, coalesce($5::real, 0)) where key = $1
                             returning name, level, best_level, games, score, best_score`, [key, level, completed ? 99 : Math.max(1, level - 1), completed ? 1 : 0, score])).rows[0];
                        if (!row) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('giocatore sconosciuto'); return; }
                    }
                    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(row));
                } catch (e) {
                    console.error('player api:', e.message);
                    res.writeHead(500, { 'Content-Type': 'text/plain' }).end('errore base dati');
                }
            });
            return;
        }
        if (/^\/(node_modules|package(-lock)?\.json|players\.json)(\/|$|\.)/.test(req.url)) { res.writeHead(404).end(); return; }
        // V20: la racine renvoie une redirection HTTP (302, jamais mise en cache) vers la
        // version courante lue dans <ROOT>/CURRENT — un cache (proxy, navigateur, app
        // Android) ne peut plus garder une vieille page d'accueil pointant sur une vieille version.
        if (req.url === '/' || req.url.startsWith('/?') || req.url === '/index.html') {
            let cur = '';
            try { cur = (await fsp.readFile(join(ROOT, 'CURRENT'), 'utf8')).trim(); } catch (e) { cur = ''; }
            if (/^v\d+$/.test(cur)) {
                res.writeHead(302, { Location: `/${cur}/`, 'Cache-Control': 'no-store' }).end();
                return;
            }
        }
        // V24: sauvegarde de la matrice des mouvements (admin), token obligatoire
        if (req.method === 'POST' && req.url === '/api/dance-config') {
            // V31: salvataggio SENZA token, fino a nuovo ordine dell'owner (10/12/2026)
            let body = '';
            req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
            req.on('end', async () => {
                try {
                    const cfg = JSON.parse(body);
                    const clean = { man: {}, woman: {} };
                    for (const role of ['man', 'woman']) {
                        for (const [k, v] of Object.entries(cfg[role] || {})) {
                            if (/^[A-Z_]{1,8}$/.test(k) && /^[mw]\d{1,2}$/.test(String(v))) clean[role][k] = String(v);
                            // V34: scarpe di lui ('sb' bianche / 'sn' nere), solo questa chiave e solo questi due valori
                            else if (role === 'man' && k === 'SHOES' && /^s[bn]$/.test(String(v))) clean[role][k] = String(v);
                        }
                    }
                    await fsp.writeFile(join(ROOT, 'dance-config.json'), JSON.stringify(clean, null, 2));
                    // V21: storico delle matrici salvate (nome, data, contenuto), ultime 60
                    const name = String(cfg.name || '').replace(/[^\w\s\-.àèéìòù]/g, '').slice(0, 40).trim() || 'senza nome';
                    let hist = [];
                    try { hist = JSON.parse(await fsp.readFile(join(ROOT, 'dance-history.json'), 'utf8')); } catch (e) { hist = []; }
                    if (!Array.isArray(hist)) hist = [];
                    hist.unshift({ name, at: new Date().toISOString(), man: clean.man, woman: clean.woman });
                    await fsp.writeFile(join(ROOT, 'dance-history.json'), JSON.stringify(hist.slice(0, 60), null, 1));
                    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(clean));
                } catch (e) {
                    res.writeHead(400, { 'Content-Type': 'text/plain' }).end('JSON non valido');
                }
            });
            return;
        }
        // V22: progresso dei giocatori per l'amministrazione (token obbligatorio)
        if (req.method === 'GET' && req.url.split('?')[0] === '/api/players') {
            // V41: senza token, come il salvataggio della matrice (ordine dell'owner del 10/12/2026)
            try {
                const pool = await getPool();
                const rows = !pool ? await fileStore.list()
                    : (await pool.query('select name, level, best_level, games, score, best_score, created_at, updated_at from pizzica_players order by updated_at desc limit 500')).rows;
                res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(rows));
            } catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain' }).end('errore base dati'); }
            return;
        }
        // V44: classifica (pubblica: nome e miglior punteggio di chi ha superato almeno un livello)
        if (req.method === 'GET' && req.url.split('?')[0] === '/api/leaderboard') {
            try {
                const pool = await getPool();
                const rows = !pool ? await fileStore.board()
                    : (await pool.query(`select name, best_score as score, best_level, games from pizzica_players
                        where best_score > 0 and key <> $1 order by best_score desc, lower(name) asc limit ${BOARD_MAX}`, [ADMIN_KEY])).rows;
                res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(rows));
            } catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain' }).end('errore base dati'); }
            return;
        }
        // V21: lettura dello storico (pubblico: contiene solo nomi di movimenti)
        if (req.method === 'GET' && req.url.split('?')[0] === '/api/dance-history') {
            let hist = '[]';
            try { hist = await fsp.readFile(join(ROOT, 'dance-history.json'), 'utf8'); } catch (e) { hist = '[]'; }
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(hist);
            return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405, { Allow: 'GET, HEAD, POST' }).end();
            return;
        }

        let pathname;
        try {
            pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        } catch {
            res.writeHead(400).end();
            return;
        }
        if (pathname.endsWith('/')) pathname += 'index.html';

        const filePath = resolve(join(ROOT, pathname));
        // anti path-traversal + jamais servir .git ni deploy/ (a n'importe
        // quelle profondeur: en multi-versions chaque checkout a les siens)
        const segments = filePath.split(sep);
        if (!filePath.startsWith(ROOT + sep) ||
            segments.includes('.git') ||
            segments.includes('deploy')) {
            res.writeHead(404).end('Not found');
            return;
        }

        let st;
        try {
            st = await fsp.stat(filePath);
        } catch {
            res.writeHead(404).end('Not found');
            return;
        }
        if (!st.isFile()) {
            res.writeHead(404).end('Not found');
            return;
        }

        const ext = extname(filePath).toLowerCase();
        const headers = {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Accept-Ranges': 'bytes',
            'Cache-Control': cacheControl(ext, filePath.split(sep).pop()),
        };

        const range = req.headers.range;
        if (range) {
            const m = /^bytes=(\d*)-(\d*)$/.exec(range);
            let start, end;
            if (m && (m[1] !== '' || m[2] !== '')) {
                if (m[1] === '') {           // bytes=-N : N derniers octets
                    const n = Number(m[2]);
                    start = Math.max(0, st.size - n);
                    end = st.size - 1;
                } else {
                    start = Number(m[1]);
                    end = m[2] === '' ? st.size - 1 : Math.min(Number(m[2]), st.size - 1);
                }
            }
            if (start === undefined || start >= st.size || start > end) {
                res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end();
                return;
            }
            headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
            headers['Content-Length'] = end - start + 1;
            res.writeHead(206, headers);
            if (req.method === 'HEAD') { res.end(); return; }
            createReadStream(filePath, { start, end }).pipe(res);
            return;
        }

        headers['Content-Length'] = st.size;
        res.writeHead(200, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        createReadStream(filePath).pipe(res);
    } catch (err) {
        console.error(err);
        if (!res.headersSent) res.writeHead(500);
        res.end();
    }
});

server.listen(PORT, HOST, () => {
    console.log(`Pizzica Master sert ${ROOT} sur http://${HOST}:${PORT}`);
});
