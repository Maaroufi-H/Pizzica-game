/**
 * Pizzica Master — Cloudflare Pages («advanced mode», file _worker.js)
 *
 * Fa su Cloudflare quello che deploy/server.mjs fa su un server Node:
 *  - i file del gioco sono serviti da Pages (env.ASSETS) senza passare di qui: vedi _routes.json,
 *    arrivano al Worker solo /api/*, /dance-config.json, /index.html, /admin.html e i file audio/video
 *    (*.mp3, *.mp4: per le richieste «Range», che Pages da solo non onora);
 *  - i dati condivisi e modificabili (matrice dei movimenti + storico, giocatori) stanno in una
 *    base D1 (SQLite di Cloudflare), binding «DB». D1 e non KV: dopo «APPLICA» l'amministrazione
 *    rilegge subito la matrice, e D1 restituisce sempre l'ultima scrittura.
 *  Senza binding «DB» il gioco funziona lo stesso: matrice di default, progressi sul dispositivo.
 *
 * Il file distribuito e' prodotto da cloudflare/build.mjs, che sostituisce la riga SEED qui sotto
 * con la matrice di partenza (cloudflare/seed/*.json), scritta nella base solo se e' vuota.
 */

const SEED = null; /*__SEED__*/
// dimensione in byte dei file audio/video, scritta da build.mjs: serve per rispondere alle richieste «Range»
const MEDIA = {}; /*__MEDIA__*/

const HEADERS_TEXT = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' };
const HEADERS_JSON = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const text = (status, body) => new Response(body, { status, headers: HEADERS_TEXT });
const json = (body, status = 200) =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: HEADERS_JSON });

const MAX_PLAYERS = 2000;   // tetto di sicurezza: il piano gratuito non deve riempirsi di nomi a caso

// tabelle create al primo uso (una volta per istanza del Worker), come faceva server.mjs con Postgres
let schemaReady = null;
function database(env) {
    if (!env.DB) return Promise.resolve(null);
    if (!schemaReady) {
        const now = new Date().toISOString();
        const stmts = [
            env.DB.prepare(`create table if not exists players (
                key text primary key, name text not null,
                level integer not null default 1, best_level integer not null default 1,
                games integer not null default 0, score real not null default 0, best_score real not null default 0,
                created_at text not null, updated_at text not null)`),
            env.DB.prepare(`create table if not exists docs (
                name text primary key, body text not null, updated_at text not null)`),
        ];
        if (SEED && SEED.config) stmts.push(env.DB.prepare('insert or ignore into docs (name, body, updated_at) values (?1, ?2, ?3)')
            .bind('dance-config', JSON.stringify(SEED.config, null, 2), now));
        if (SEED && Array.isArray(SEED.history)) stmts.push(env.DB.prepare('insert or ignore into docs (name, body, updated_at) values (?1, ?2, ?3)')
            .bind('dance-history', JSON.stringify(SEED.history, null, 1), now));
        schemaReady = env.DB.batch(stmts).then(() => ensureScoreColumns(env.DB)).then(() => env.DB);
        schemaReady.catch(() => { schemaReady = null; });
    }
    return schemaReady;
}

// V44: la tabella «players» nata prima della classifica riceve le due colonne del punteggio (una volta sola)
async function ensureScoreColumns(db) {
    const probe = () => db.prepare('select score, best_score from players limit 1').first();
    try { await probe(); return; } catch (e) { /* colonne assenti: si aggiungono qui sotto */ }
    try {
        await db.batch([
            db.prepare('alter table players add column score real not null default 0'),
            db.prepare('alter table players add column best_score real not null default 0'),
        ]);
    } catch (e) { await probe(); }     // un'altra istanza le ha appena aggiunte: se adesso ci sono, va bene
}

const docGet = (db, name) => db.prepare('select body from docs where name = ?1').bind(name).first('body');
const docPut = (db, name, body, now) =>
    db.prepare(`insert into docs (name, body, updated_at) values (?1, ?2, ?3)
                on conflict (name) do update set body = excluded.body, updated_at = excluded.updated_at`).bind(name, body, now);

// ---- matrice dei movimenti (amministrazione) ---------------------------------------------------
async function danceConfigGet(env) {
    const db = await database(env);
    const body = db ? await docGet(db, 'dance-config') : null;
    return body ? json(body) : text(404, 'Not found');   // senza matrice salvata il gioco usa i default
}

// V31: salvataggio SENZA token, fino a nuovo ordine dell'owner (10/12/2026) — stesse regole di server.mjs
async function danceConfigSave(request, env) {
    const db = await database(env);
    if (!db) return text(503, 'base dati non configurata');
    const raw = await request.text();
    let cfg;
    try { if (raw.length > 20000) throw new Error('troppo lungo'); cfg = JSON.parse(raw); } catch (e) { return text(400, 'JSON non valido'); }
    if (!cfg || typeof cfg !== 'object') return text(400, 'JSON non valido');
    const clean = { man: {}, woman: {} };
    for (const role of ['man', 'woman']) {
        for (const [k, v] of Object.entries(cfg[role] || {})) {
            if (/^[A-Z_]{1,8}$/.test(k) && /^[mw]\d{1,2}$/.test(String(v))) clean[role][k] = String(v);
            // V34: scarpe di lui ('sb' bianche / 'sn' nere), solo questa chiave e solo questi due valori
            else if (role === 'man' && k === 'SHOES' && /^s[bn]$/.test(String(v))) clean[role][k] = String(v);
        }
    }
    // V21: storico delle matrici salvate (nome, data, contenuto), ultime 60
    const name = String(cfg.name || '').replace(/[^\w\s\-.àèéìòù]/g, '').slice(0, 40).trim() || 'senza nome';
    const now = new Date().toISOString();
    let hist = [];
    try { hist = JSON.parse((await docGet(db, 'dance-history')) || '[]'); } catch (e) { hist = []; }
    if (!Array.isArray(hist)) hist = [];
    hist.unshift({ name, at: now, man: clean.man, woman: clean.woman });
    await db.batch([
        docPut(db, 'dance-config', JSON.stringify(clean, null, 2), now),
        docPut(db, 'dance-history', JSON.stringify(hist.slice(0, 60), null, 1), now),
    ]);
    return json(clean);
}

async function danceHistoryGet(env) {
    const db = await database(env);
    return json((db && await docGet(db, 'dance-history')) || '[]');
}

// ---- giocatori: nome, livello da riprendere, record --------------------------------------------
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
const PLAYER_COLS = 'name, level, best_level, games, score, best_score';

async function playerApi(request, env, isLogin) {
    const db = await database(env);
    if (!db) return text(503, 'base dati non configurata');   // il gioco prosegue coi progressi sul dispositivo
    const raw = await request.text();
    let data;
    try { if (raw.length > 2000) throw new Error('troppo lungo'); data = JSON.parse(raw || '{}'); } catch (e) { return text(400, 'JSON non valido'); }
    const name = String((data && data.name) || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!/^[\p{L}\p{N} _.'\-]{2,24}$/u.test(name)) return text(400, 'nome non valido');
    const key = name.toLowerCase();
    const now = new Date().toISOString();
    let row;
    if (isLogin) {
        row = await db.prepare(`update players set updated_at = ?2 where key = ?1 returning ${PLAYER_COLS}`).bind(key, now).first();
        if (!row) {
            const n = await db.prepare('select count(*) as n from players').first('n');
            if (n >= MAX_PLAYERS) return text(503, 'registro dei giocatori pieno');
            row = await db.prepare(`insert into players (key, name, created_at, updated_at) values (?1, ?2, ?3, ?3)
                                    on conflict (key) do update set updated_at = excluded.updated_at
                                    returning ${PLAYER_COLS}`).bind(key, name, now).first();
        }
    } else {
        const level = Math.max(1, Math.min(99, parseInt(data.level, 10) || 1));
        const completed = data.completed === true;
        const score = cleanScore(data.score, level, completed);          // V44: null = il gioco non lo manda
        row = await db.prepare(`update players set level = ?2, best_level = max(best_level, ?3), games = games + ?4, updated_at = ?5,
                                score = case when ?6 is null then score when ?4 > 0 then 0 else ?6 end,
                                best_score = max(best_score, coalesce(?6, 0))
                                where key = ?1 returning ${PLAYER_COLS}`)
            .bind(key, level, completed ? 99 : Math.max(1, level - 1), completed ? 1 : 0, now, score).first();
        if (!row) return text(404, 'giocatore sconosciuto');
    }
    return json(row);
}

// V41: elenco per l'amministrazione, senza token (come il salvataggio della matrice)
// V44: classifica — il miglior punteggio di ogni giocatore che ha superato almeno un livello
async function leaderboard(env) {
    const db = await database(env);
    if (!db) return text(503, 'base dati non configurata');
    const r = await db.prepare(`select name, best_score as score, best_level, games from players
                                where best_score > 0 and key <> ?1
                                order by best_score desc, name collate nocase asc limit ${BOARD_MAX}`).bind(ADMIN_KEY).all();
    return json(r.results || []);
}

async function playersList(env) {
    const db = await database(env);
    if (!db) return text(503, 'base dati non configurata');
    const r = await db.prepare(`select ${PLAYER_COLS}, created_at, updated_at from players order by updated_at desc limit 500`).all();
    return json(r.results || []);
}

// ---- audio e video «a pezzi» (richieste Range) -------------------------------------------------
// Pages risponde sempre col file intero (200) anche a una richiesta Range; server.mjs rispondeva 206.
// Safari su iPhone non riproduce audio/video senza 206, e il video parte prima se il browser puo'
// chiedere solo il pezzo che gli serve. Stessa regola di server.mjs.
async function media(request, env, url, size) {
    const range = request.headers.get('Range');
    if (!range || request.method !== 'GET') {
        const res = await env.ASSETS.fetch(request);
        const out = new Response(res.body, res);
        out.headers.set('Accept-Ranges', 'bytes');
        return out;
    }
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    let start, end;
    if (m && (m[1] !== '' || m[2] !== '')) {
        if (m[1] === '') {                       // bytes=-N : gli ultimi N byte
            start = Math.max(0, size - Number(m[2])); end = size - 1;
        } else {
            start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
        }
    }
    if (start === undefined || start >= size || start > end) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' } });
    }
    const res = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
    if (!res.ok || !res.body) return res;
    const headers = new Headers();
    for (const h of ['Content-Type', 'Cache-Control', 'ETag', 'X-Content-Type-Options']) {
        const v = res.headers.get(h); if (v) headers.set(h, v);
    }
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    if (start === 0 && end === size - 1) {       // «bytes=0-»: tutto il file, in streaming
        const fixed = new FixedLengthStream(size);
        res.body.pipeTo(fixed.writable).catch(() => {});
        return new Response(fixed.readable, { status: 206, headers });
    }
    const whole = await res.arrayBuffer();       // un pezzo: i file piu' grandi pesano 12 MiB
    return new Response(whole.slice(start, end + 1), { status: 206, headers });
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const path = url.pathname;
        const method = request.method;
        const read = method === 'GET' || method === 'HEAD';
        try {
            if (path === '/dance-config.json') return read ? await danceConfigGet(env) : text(405, 'Method not allowed');
            if (path.startsWith('/api/')) {
                if (path === '/api/dance-config') return method === 'POST' ? await danceConfigSave(request, env) : text(405, 'Method not allowed');
                if (path === '/api/dance-history') return read ? await danceHistoryGet(env) : text(405, 'Method not allowed');
                if (path === '/api/player/login' || path === '/api/player/progress') {
                    return method === 'POST' ? await playerApi(request, env, path === '/api/player/login') : text(405, 'Method not allowed');
                }
                if (path === '/api/players') return read ? await playersList(env) : text(405, 'Method not allowed');
                if (path === '/api/leaderboard') return read ? await leaderboard(env) : text(405, 'Method not allowed');
                return text(404, 'Not found');
            }
        } catch (e) {
            console.error('pizzica api:', (e && e.message) || e);
            return text(500, 'errore del server');
        }
        if (read) {
            let name = path;
            try { name = decodeURIComponent(path); } catch (e) { /* indirizzo malformato: lo gestisce Pages */ }
            if (Object.prototype.hasOwnProperty.call(MEDIA, name)) {
                try { return await media(request, env, url, MEDIA[name]); }
                catch (e) { console.error('pizzica media:', (e && e.message) || e); return env.ASSETS.fetch(request); }
            }
        }
        // Pages toglie «.html» con una redirezione; il service worker e i link del gioco chiedono i file
        // col loro nome: si risponde direttamente con la pagina, senza redirezione.
        if (path === '/index.html' || path === '/admin.html') {
            const target = new URL(url);
            target.pathname = path === '/index.html' ? '/' : '/admin';
            return env.ASSETS.fetch(new Request(target, request));
        }
        return env.ASSETS.fetch(request);
    },
};
