/* ============================================================================
   PIZZICA MASTER — V42 EDIZIONE DI NATALE (solo veste grafica)

   Questo file veste il gioco per Natale: cielo d'inverno, neve che cade, pupazzo di neve,
   abete con le luci, Babbo Natale dietro la pista, ghirlanda di luci. NON tocca le regole,
   le sequenze, i tempi, il punteggio, i ballerini o le musiche: disegna soltanto uno strato
   sotto l'interfaccia (che non riceve mai i tocchi) e dice al foglio natale.css quale
   schermo è aperto.

   SPEGNERE IL TEMA
     - per tutti:        ENABLED = false qui sotto (il gioco torna esattamente la V41);
     - per una sessione: aprire il gioco con ?natale=0 (e ?natale=1 per riaccenderlo).
   ============================================================================ */
(() => {
    'use strict';

    // ---------------------------------------------------------------- INTERRUTTORE
    const ENABLED = true;

    let on = ENABLED;
    try {
        const m = /[?&]natale=([01])(?:&|$)/.exec(location.search);
        if (m) sessionStorage.setItem('pizzicaNatale', m[1]);
        const saved = sessionStorage.getItem('pizzicaNatale');
        if (saved === '0') on = false;
        if (saved === '1') on = true;
    } catch (e) { /* memoria di sessione non disponibile: resta ENABLED */ }
    window.PIZZICA_NATALE = on;
    if (!on) return;                     // tema spento: non succede nient'altro

    const root = document.documentElement;
    root.classList.add('natale');        // prima del primo disegno: natale.css si applica subito

    const byId = (id) => document.getElementById(id);
    const px = (v) => Math.round(v * 10) / 10 + 'px';
    const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

    // ---------------------------------------------------------------- VIDEO ESTIVO
    // Con il paesaggio di Natale il video di sfondo non si vede più: lo si toglie per non
    // scaricarlo né decodificarlo (game.js lo gestisce già: se manca non fa nulla).
    let video = null;
    function dropVideo() {
        const v = video || byId('bg-video');
        if (!v) return;
        video = v;
        try { v.pause(); } catch (e) { /* niente */ }
        v.removeAttribute('autoplay');
        v.removeAttribute('src');
        while (v.firstChild) v.removeChild(v.firstChild);
        try { v.load(); } catch (e) { /* niente */ }
        if (v.parentNode) v.parentNode.removeChild(v);
    }

    // ---------------------------------------------------------------- COSTRUZIONE DELLA SCENA
    let scene = null, snowCanvas = null, garland = null, peekEl = null;
    const items = [];                    // elementi che il programma dispone: { key, el, rect }
    const twinkles = [];
    const TREE = 240 / 330, SANTA = 280 / 340, SNOWMAN = 220 / 290, PEEK = 150 / 131, PEEK_CUT = 0.885;

    function add(tag, cls, parent) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        (parent || scene).appendChild(e);
        return e;
    }
    function pic(file, cls, parent) {
        const i = add('img', cls, parent);
        i.alt = ''; i.draggable = false; i.decoding = 'async';
        i.src = 'natale/' + file;
        return i;
    }
    function item(key, cls, files, parent) {
        const el = add('div', cls, parent);
        files.forEach((f, n) => pic(f, n === 1 ? 'nat-glow-a' : n === 2 ? 'nat-glow-b' : '', el));
        const it = { key, el, rect: null };
        items.push(it);
        return it;
    }

    // scintille del cielo: posizione (% dello schermo), misura, ritardo
    const TW = [[6, 12, 13, 0], [17, 30, 9, 1.3], [27, 8, 11, 2.2], [38, 22, 8, 0.6], [49, 13, 12, 1.8], [58, 31, 8, 2.9],
        [67, 9, 10, 0.3], [76, 24, 13, 1.1], [86, 15, 9, 2.5], [94, 33, 11, 0.9], [11, 44, 8, 1.6], [90, 47, 9, 2.0],
        [33, 39, 8, 3.1], [70, 41, 8, 0.2]];
    // punti dove può stare un personaggino (stellina o fiocco), in % dello schermo: ai bordi, mai al centro
    const SPOTS = [[7, 31], [93, 27], [6, 57], [94, 53], [16, 16], [84, 15], [5, 79], [95, 76], [50, 91], [27, 93], [73, 93], [3, 43], [97, 64]];
    const CHARS = ['stellina.svg', 'fiocchetto.svg', 'stellina-semplice.svg', 'fiocchetto.svg', 'stellina.svg', 'fiocco.svg'];
    const PENDS = ['pallina-rossa.svg', 'stella-appesa.svg', 'pallina-oro.svg', 'pallina-verde.svg', 'pallina-rossa.svg', 'stella-appesa.svg'];
    let tree, tree2, snowman, santa, peek;
    const chars = [], pends = [];

    function build() {
        if (scene || !document.body) return;
        scene = document.createElement('div');
        scene.id = 'natale-scene';
        scene.setAttribute('aria-hidden', 'true');
        document.body.insertBefore(scene, document.body.firstChild);
        add('div', 'nat-sky');
        add('div', 'nat-moon');
        const sky = add('div', 'nat-twinkles');
        TW.forEach(([x, y, s, d]) => {
            const t = add('span', 'nat-tw', sky);
            t.style.cssText = `left:${x}%;top:${y}%;width:${s}px;height:${s}px;animation-delay:${-d}s`;
            twinkles.push({ el: t, x, y, s });
        });
        add('div', 'nat-hills');
        add('div', 'nat-village');
        add('div', 'nat-ground');
        tree2 = item('abete2', 'nat-prop nat-tree2', ['abete.svg']);
        tree = item('abete', 'nat-prop nat-tree', ['abete.svg', 'abete-luci-a.svg', 'abete-luci-b.svg']);
        // lucine calde intorno all'albero (si muovono con lui)
        [[4, 20, 0], [88, 30, 0.9], [-4, 55, 1.7], [96, 62, 0.4], [20, 2, 2.2], [74, 6, 1.3]].forEach(([x, y, d]) => {
            const s = add('span', 'nat-spark', tree.el);
            s.style.cssText = `display:block;position:absolute;left:${x}%;top:${y}%;width:9%;height:6.6%;animation-delay:${-d}s`;
        });
        snowman = item('pupazzo', 'nat-prop nat-snowman', ['pupazzo.svg']);
        santa = item('babbo', 'nat-prop nat-santa', ['babbo.svg']);
        CHARS.forEach((f, n) => {
            const it = item('personaggio' + n, 'nat-char', []);
            pic(f, '', it.el).style.cssText = 'width:100%;height:100%;display:block';
            it.el.style.animationDelay = (-n * 0.7) + 's';
            if (f === 'fiocco.svg') it.el.style.opacity = '0.85';
            chars.push(it);
        });
        snowCanvas = add('canvas', 'nat-snow');
        garland = add('div', 'nat-garland');
        ['g0', 'ga', 'gb'].forEach((c) => add('i', c, garland));
        PENDS.forEach((f, n) => {
            const it = item('appeso' + n, 'nat-pend', [f]);
            it.el.style.animationDelay = (-n * 0.9) + 's';
            pends.push(it);
        });
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', '#0a2458');
        startSnow();
    }
    // il cappello di Babbo Natale sulla «P» del titolo: la prima lettera viene avvolta (il testo non cambia)
    function capTitles() {
        document.querySelectorAll('#start-box h1, #game-header h1').forEach((h) => {
            const t = h.firstChild;
            if (!t || t.nodeType !== 3 || !t.nodeValue.trim() || h.querySelector('.nat-cap')) return;
            const s = t.nodeValue, i = s.search(/\S/);
            const cap = document.createElement('span');
            cap.className = 'nat-cap';
            cap.textContent = s.charAt(i);
            h.insertBefore(document.createTextNode(s.slice(0, i)), t);
            h.insertBefore(cap, t);
            t.nodeValue = s.slice(i + 1);
        });
    }

    // ---------------------------------------------------------------- QUALE SCHERMO È APERTO
    const SCREENS = ['start-screen', 'intro', 'home-screen', 'tutorial-screen', 'game-screen', 'demo-overlay', 'comparison-overlay', 'interlude'];
    let sceneName = '';
    function shown(id) {
        const e = byId(id);
        return !!e && getComputedStyle(e).display !== 'none';
    }
    function detect() {
        if (shown('comparison-overlay')) return 'compare';
        if (shown('interlude')) return 'interlude';
        if (shown('start-screen')) return 'start';
        if (shown('intro')) return 'intro';
        if (shown('demo-overlay')) return 'demo';
        if (shown('tutorial-screen')) return 'tutorial';
        if (shown('game-screen')) return 'game';
        return 'home';
    }
    function refreshScene() {
        const sc = detect();
        if (sc !== sceneName) {
            sceneName = sc;
            root.setAttribute('data-nat-scene', sc);
            root.classList.add('nat-switching');     // le decorazioni spariscono, poi tornano al posto giusto
        }
        schedule();
    }

    // ---------------------------------------------------------------- DOVE C'È POSTO
    // Le decorazioni non coprono mai l'interfaccia: per ogni schermo si misurano gli elementi
    // visibili (titoli, tessere, bottoni, testi) e ogni decorazione va solo dove resta posto.
    const OBST = {
        start: ['#start-box'],
        intro: ['#intro-box', '#intro-menu'],
        interlude: ['#interlude-box'],
        home: ['#game-header h1', '#level-display', '#music-info', '#demo-preview', '#status-text', '#player-box', '#admin-panel',
            '#btn-play', '#btn-tutorial', '#btn-rules', '#btn-board', '#btn-newgame', '#credits'],
        tutorial: ['#tutorial-title', '#tutorial-text', '#tutorial-stage', '#tutorial-nav', '#tut-close'],
        demo: ['#demo-overlay h2', '#demo-timer', '#demo-level-info', '#demo-stage', '#demo-progress', '#btn-replay', '#btn-review-back'],
        game: ['#game-ui-small h2', '#level-display-game', '#dance-floor', '#game-status', '#btn-review'],
        compare: ['#comparison-overlay h2', '.comparison-side', '#divergence-notice', '#comparison-message', '#btn-comparison-replay',
            '#btn-comparison-retry']
    };
    const BOXED_TAG = { BUTTON: 1, INPUT: 1, SELECT: 1, IMG: 1, CANVAS: 1 };
    const BOXED_ID = { 'start-box': 1, 'intro-box': 1, 'interlude-box': 1, 'dance-floor': 1, 'admin-panel': 1, 'tutorial-text': 1,
        'credits': 1, 'score-display': 1, 'demo-progress': 1, 'divergence-notice': 1, 'game-status': 1 };
    let W = 0, H = 0, groundH = 100, groundPad = 20, garlandH = 36, tileW = 130;

    function rectOf(e) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') return null;
        let r;
        if (BOXED_TAG[e.tagName] || BOXED_ID[e.id] || e.classList.contains('tile')) {
            r = e.getBoundingClientRect();
        } else {                          // testo: il riquadro stretto delle righe, non tutta la larghezza del blocco
            const range = document.createRange();
            range.selectNodeContents(e);
            r = range.getBoundingClientRect();
            if (r.width < 1 && r.height < 1) r = e.getBoundingClientRect();
        }
        if (r.width < 2 || r.height < 2) return null;
        return { l: r.left, t: r.top, r: r.right, b: r.bottom, id: e.id || e.tagName };
    }
    function collect(sc) {
        const out = [];
        (OBST[sc] || []).concat(['#score-display', '#btn-admin-skip', '#btn-pause']).forEach((sel) => document.querySelectorAll(sel).forEach((e) => {
            const r = rectOf(e);
            if (r) out.push(r);
        }));
        if (sc === 'game') {              // posto tenuto libero sotto la pista per «CLICCA…» e «RIVEDI LA SEQUENZA»
            const f = out.find((o) => o.id === 'dance-floor');
            if (f) out.push({ l: (f.l + f.r) / 2 - 150, r: (f.l + f.r) / 2 + 150, t: f.b, b: Math.min(H, f.b + 74), id: 'riserva' });
        }
        return out;
    }
    function free(a, obs, pad, skip) {
        if (a.l < 2 || a.t < 2 || a.r > W - 2 || a.b > H) return false;
        for (let i = 0; i < obs.length; i++) {
            const o = obs[i];
            if (o.id !== skip && a.l < o.r + pad && a.r > o.l - pad && a.t < o.b + pad && a.b > o.t - pad) return false;
        }
        return true;
    }
    function place(it, r) {
        it.rect = r || null;
        const s = it.el.style;
        if (!r) { s.display = 'none'; return; }
        s.display = 'block';
        s.left = px(r.l); s.top = px(r.t); s.width = px(r.r - r.l); s.height = px(r.b - r.t);
    }

    // il più grande riquadro libero appoggiato sulla neve, partendo da un lato dello schermo
    // (i piedi stanno in basso; se lì non c'è posto, un po' più su, sempre sul terreno innevato)
    function fitGround(side, aspect, minH, maxH, obs, inset) {
        const step = Math.max(6, Math.round(W / 80));
        let best = null;
        [H - groundPad, H - groundH * 0.5, H - groundH * 0.76].forEach((base, n) => {
            const at = (off, h) => {
                const w = h * aspect, l = side === 'L' ? off : W - off - w;
                return { l, t: base - h, r: l + w, b: base };
            };
            for (let off = 4; off <= Math.max(4, W * inset); off += step) {
                if (!free(at(off, minH), obs, 8)) continue;
                let lo = minH, hi = maxH;
                if (free(at(off, hi), obs, 8)) lo = hi;
                else for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (free(at(off, mid), obs, 8)) lo = mid; else hi = mid; }
                if (!best || lo > best.h * (n ? 1.25 : 1.12)) best = { h: lo, rect: at(off, lo) };
                if (lo >= maxH) break;
            }
        });
        return best ? best.rect : null;
    }
    function fitEither(first, aspect, minH, maxH, obs, inset) {
        const a = fitGround(first, aspect, minH, maxH, obs, inset);
        const b = fitGround(first === 'L' ? 'R' : 'L', aspect, minH, maxH, obs, inset);
        if (!a) return b;
        if (!b) return a;
        return (b.b - b.t) > (a.b - a.t) * 1.35 ? b : a;      // l'altro lato solo se è nettamente più grande
    }
    // Babbo Natale che sbircia da sopra il bordo della pista (quando intero non ci sta)
    function fitPeek(obs) {
        const f = obs.find((o) => o.id === 'dance-floor');
        if (!f) return null;
        for (const side of ['R', 'L']) {
            for (let h = 78; h >= 40; h -= 3) {
                const w = h * PEEK, top = f.t + h * (1 - PEEK_CUT) - h;
                const l = side === 'R' ? f.r - w - 10 : f.l + 10;
                const r = { l, t: top, r: l + w, b: top + h };
                if (free(r, obs, 3, 'dance-floor')) return r;
            }
        }
        return null;
    }
    const usedSpots = new Set();
    function fitChar(n, size, obs) {
        for (let k = 0; k < SPOTS.length; k++) {
            const idx = (k + n) % SPOTS.length;
            if (usedSpots.has(idx)) continue;
            for (let s = size; s >= 20; s -= 4) {
                const cx = Math.min(W - s / 2 - 4, Math.max(s / 2 + 4, W * SPOTS[idx][0] / 100));
                const cy = Math.min(H - s / 2 - 4, Math.max(garlandH + s / 2 + 6, H * SPOTS[idx][1] / 100));
                const r = { l: cx - s / 2, t: cy - s / 2, r: cx + s / 2, b: cy + s / 2, spot: idx };
                if (free(r, obs, 6)) { usedSpots.add(idx); return r; }
            }
        }
        return null;
    }
    function fitPend(n, obs) {
        const count = Math.round(W / tileW);
        const order = [];
        for (let i = 0; i < count; i++) order.push(i % 2 ? count - 1 - (i - 1) / 2 : i / 2);     // dai lati verso il centro
        const k = order[n];
        if (k === undefined) return null;
        const big = W < 600 ? 26 : W < 1100 ? 34 : 42;
        const w = big * [1, 0.86, 0.92, 0.8, 1, 0.84][n % 6];
        const star = PENDS[n].indexOf('stella') === 0;
        const hImg = w * (star ? 78 / 70 : 72 / 60);
        const cx = (k + 0.5) * tileW, top = garlandH * 0.46;
        for (let th = [30, 62, 44, 78, 52, 36][n % 6] * (W < 600 ? 0.55 : 1); th >= 8; th -= 6) {
            const r = { l: cx - w / 2, t: top, r: cx + w / 2, b: top + th + hImg, th };
            if (free({ l: r.l, t: 2, r: r.r, b: r.b }, obs, 6)) return r;
        }
        return null;
    }

    // ---------------------------------------------------------------- DISPOSIZIONE
    let lastSig = '';
    function layout() {
        if (!scene) return;
        W = window.innerWidth; H = window.innerHeight;
        const sc = sceneName || detect();
        const sig = sc + '|' + W + '|' + H;
        const full = sig !== lastSig;          // schermo o misura cambiati: si ridispone tutto
        lastSig = sig;

        groundH = Math.max(60, Math.min(150, H * 0.13));
        groundPad = groundH * 0.24;
        root.style.setProperty('--nat-ground', px(groundH));
        tileW = W / Math.max(2, Math.round(W / (W < 600 ? 130 : 172)));
        garlandH = tileW * 64 / 240;
        garland.style.height = px(garlandH);
        for (const i of garland.children) i.style.backgroundSize = px(tileW) + ' ' + px(garlandH);

        // «Edizione di Natale» sotto il titolo del menu: solo se la colonna del menu ci sta ancora tutta
        // nello schermo (altrimenti il menu resta alto esattamente come prima)
        const main = byId('home-main');
        if (main && shown('home-screen')) {
            root.classList.add('nat-roomy');
            if (main.getBoundingClientRect().height > H - 6) root.classList.remove('nat-roomy');
        }
        const obs = collect(sc);
        // la ghirlanda si interrompe dove c'è un testo in alto (titolo, punteggio)
        const gaps = obs.filter((o) => o.t < garlandH + 4).map((o) => [o.l - 10, o.r + 10]).sort((a, b) => a[0] - b[0]);
        let mask = 'none';
        if (gaps.length) {
            const merged = [];
            gaps.forEach((g) => { const m = merged[merged.length - 1]; if (m && g[0] <= m[1] + 24) m[1] = Math.max(m[1], g[1]); else merged.push(g.slice()); });
            const stops = ['#000 0'];
            merged.forEach(([a, b]) => stops.push(`#000 ${px(a - 14)}`, `transparent ${px(a)}`, `transparent ${px(b)}`, `#000 ${px(b + 14)}`));
            mask = `linear-gradient(90deg, ${stops.join(', ')})`;
        }
        garland.style.webkitMaskImage = mask; garland.style.maskImage = mask;
        twinkles.forEach((t) => {
            const cx = W * t.x / 100, cy = H * t.y / 100;
            t.el.style.display = free({ l: cx, t: Math.max(3, cy), r: cx + t.s, b: Math.max(3, cy) + t.s }, obs, 3) ? '' : 'none';
        });

        // cosa mettere in questo schermo, in ordine d'importanza
        const dance = sc === 'demo' || sc === 'game' || sc === 'compare';
        const wide = W >= 900;
        const plan = [];
        if (dance) {
            // la scena dei ballerini: Babbo Natale e l'albero illuminato dietro la pista
            // (sul telefono, durante la scelta, intero sarebbe minuscolo: allora sbircia da sopra il bordo della pista)
            let peekRect = null;
            plan.push([santa, (o) => {
                const r = fitEither('L', SANTA, 64, Math.min(H * 0.58, 440), o, 0.3);
                peekRect = (sc === 'game' && (!r || r.b - r.t < 110)) ? fitPeek(o) : null;
                return peekRect ? null : r;
            }]);
            if (sc === 'game') plan.push([peek, () => (santa.rect ? null : peekRect), 3, 'dance-floor']);
            plan.push([tree, (o) => fitEither('R', TREE, 56, Math.min(H * 0.62, 480), o, 0.3)]);
            if (wide) plan.push([snowman, (o) => fitEither('R', SNOWMAN, 70, Math.min(H * 0.26, 210), o, 0.42)]);
        } else {
            // accoglienza, introduzione, tutorial: il pupazzo di neve e gli abeti
            plan.push([snowman, (o) => fitEither('L', SNOWMAN, 56, Math.min(H * 0.42, 340), o, 0.3)]);
            plan.push([tree, (o) => fitEither('R', TREE, 56, Math.min(H * 0.6, 470), o, 0.3)]);
            if (wide) plan.push([tree2, (o) => fitEither('L', TREE, 70, Math.min(H * 0.32, 250), o, 0.45)]);
        }
        const nPend = W < 600 ? 2 : W < 1100 ? 4 : 6;
        pends.slice(0, nPend).forEach((it, n) => plan.push([it, (o) => fitPend(n, o), 6]));
        const nChar = W < 600 ? 3 : W < 1100 ? 4 : 6;
        const cSize = W < 600 ? 32 : W < 1100 ? 42 : 50;
        chars.slice(0, nChar).forEach((it, n) => plan.push([it, (o) => fitChar(n * 2 + (dance ? 1 : 0), cSize, o), 6]));

        if (full) usedSpots.clear();
        const big = new Set([santa, tree, tree2, snowman]);
        const inPlan = new Set(plan.map((p) => p[0]));
        items.forEach((it) => { if (!inPlan.has(it)) { if (it.rect && it.rect.spot !== undefined) usedSpots.delete(it.rect.spot); place(it, null); } });
        const used = obs.slice();
        plan.forEach(([it, fit, pad, skip]) => {
            let keep = !full && it.rect;
            if (keep) {
                const r = it.rect, probe = it.el.className === 'nat-pend' ? { l: r.l, t: 2, r: r.r, b: r.b } : r;
                keep = free(probe, used, pad === undefined ? 8 : pad, skip);
                if (it === peek && santa.rect) keep = false;
                if (it === santa && peek && peek.rect) keep = false;
            }
            if (!keep) {
                if (it.rect && it.rect.spot !== undefined) usedSpots.delete(it.rect.spot);
                place(it, fit(used));
                if (it.rect && it.rect.th !== undefined) it.el.style.setProperty('--th', px(it.rect.th));
            } else if (big.has(it)) {
                // c'è ancora posto: il disegno resta dov'è, salvo se ora può essere nettamente più grande
                const r = fit(used);
                if (r && (r.b - r.t) > (it.rect.b - it.rect.t) * 1.25) place(it, r);
            }
            if (it.rect) used.push({ l: it.rect.l, t: it.rect.t, r: it.rect.r, b: it.rect.b, id: it.key });
        });
        if (root.classList.contains('nat-switching')) requestAnimationFrame(() => root.classList.remove('nat-switching'));
    }
    let timer = 0, timer2 = 0;
    function schedule() {
        if (!timer) timer = setTimeout(() => { timer = 0; layout(); }, 50);
        clearTimeout(timer2);
        timer2 = setTimeout(layout, 650);      // ripasso a transizioni finite (le decorazioni restano dove sono se c'è ancora posto)
    }

    // ---------------------------------------------------------------- NEVE (una sola tela)
    let ctx = null, flakes = [], sprites = [], raf = 0, lastT = 0, snowW = 0, snowH = 0, flakesW = 0, flakesH = 0;
    function softSprite(r, alpha, scale) {
        const c = document.createElement('canvas');
        const s = Math.ceil((r * 2 + 2) * scale);
        c.width = c.height = s;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        gr.addColorStop(0, `rgba(255,255,255,${alpha})`);
        gr.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.85})`);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, s, s);
        return c;
    }
    function starSprite(r, scale) {       // fiocco a sei punte per i fiocchi più vicini
        const c = document.createElement('canvas');
        const s = Math.ceil((r * 2 + 2) * scale);
        c.width = c.height = s;
        const g = c.getContext('2d');
        g.translate(s / 2, s / 2);
        g.strokeStyle = 'rgba(255,255,255,0.95)';
        g.lineWidth = Math.max(1, r * 0.2 * scale);
        g.lineCap = 'round';
        const L = r * scale;
        for (let k = 0; k < 6; k++) {
            g.rotate(Math.PI / 3);
            g.beginPath();
            g.moveTo(0, 0); g.lineTo(0, -L);
            g.moveTo(0, -L * 0.55); g.lineTo(L * 0.28, -L * 0.8);
            g.moveTo(0, -L * 0.55); g.lineTo(-L * 0.28, -L * 0.8);
            g.stroke();
        }
        return c;
    }
    function sizeSnow() {
        if (!snowCanvas) return;
        snowW = window.innerWidth; snowH = window.innerHeight;
        // tela mai più grande di ~1,6 milioni di punti: la neve è morbida, non serve la piena risoluzione
        const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1.6e6 / Math.max(1, snowW * snowH)));
        snowCanvas.width = Math.max(1, Math.round(snowW * scale));
        snowCanvas.height = Math.max(1, Math.round(snowH * scale));
        ctx = snowCanvas.getContext('2d');
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        sprites = [softSprite(1.6, 0.6, scale), softSprite(2.6, 0.85, scale), softSprite(3.8, 0.95, scale), starSprite(6.5, scale)];
        const n = Math.max(36, Math.min(110, Math.round(snowW * snowH / 9500)));
        const speed = Math.max(0.8, Math.min(1.4, snowH / 800));
        if (flakes.length && flakesW && flakesH) {            // stessa nevicata, adattata alla nuova misura
            flakes.forEach((f) => { f.x *= snowW / flakesW; f.y *= snowH / flakesH; });
            flakes.length = Math.min(flakes.length, n);
        }
        flakesW = snowW; flakesH = snowH;
        for (let i = flakes.length; i < n; i++) {
            const depth = i % 10 < 4 ? 0 : i % 10 < 8 ? 1 : 2;           // lontani, medi, vicini
            const star = depth === 2 && i % 20 === 9;
            const r = star ? 5.5 + Math.random() * 2 : [1.1, 1.9, 2.9][depth] + Math.random() * [0.7, 0.9, 1.2][depth];
            flakes.push({
                x: Math.random() * snowW, y: Math.random() * snowH, r,
                vy: ([15, 26, 42][depth] + Math.random() * [9, 14, 20][depth]) * speed * (star ? 0.8 : 1),
                amp: [6, 11, 17][depth] * (0.6 + Math.random() * 0.8), fr: 0.4 + Math.random() * 0.7, ph: Math.random() * 6.283,
                k: star ? 3 : depth
            });
        }
        drawSnow(0);
    }
    function drawSnow(dt) {
        if (!ctx) return;
        ctx.clearRect(0, 0, snowW, snowH);
        for (let i = 0; i < flakes.length; i++) {
            const f = flakes[i];
            f.y += f.vy * dt;
            f.ph += f.fr * dt;
            if (f.y - f.r > snowH) { f.y = -f.r * 2; f.x = Math.random() * snowW; }
            const x = f.x + Math.sin(f.ph) * f.amp;
            ctx.drawImage(sprites[f.k], x - f.r, f.y - f.r, f.r * 2, f.r * 2);
        }
    }
    function snowFrame(t) {
        raf = requestAnimationFrame(snowFrame);
        const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0;
        lastT = t;
        drawSnow(dt);
    }
    function runSnow() {                  // fermo se la scheda è nascosta o se è chiesto meno movimento
        cancelAnimationFrame(raf); raf = 0; lastT = 0;
        if (document.hidden || reduceMotion.matches) { drawSnow(0); return; }
        raf = requestAnimationFrame(snowFrame);
    }
    function startSnow() {
        sizeSnow();
        runSnow();
        document.addEventListener('visibilitychange', runSnow);
        if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', runSnow);
    }

    // ---------------------------------------------------------------- AVVIO
    // appena il corpo della pagina esiste si posa lo sfondo (niente lampo del vecchio fondo)
    const early = new MutationObserver(() => {
        if (document.body) build();
        if (byId('bg-video')) dropVideo();
    });
    early.observe(root, { childList: true, subtree: true });

    document.addEventListener('DOMContentLoaded', () => {
        early.disconnect();
        build();
        dropVideo();
        capTitles();
        // Babbo Natale che sbircia: sopra il bordo della pista, sotto ogni pannello, mai toccabile
        peekEl = document.createElement('div');
        peekEl.id = 'natale-peek';
        peekEl.setAttribute('aria-hidden', 'true');
        document.body.appendChild(peekEl);
        pic('babbo-sbircia.svg', '', peekEl).style.cssText = 'width:100%;height:100%;display:block';
        peek = { key: 'sbircia', el: peekEl, rect: null };
        items.push(peek);

        // gli schermi del gioco si aprono e si chiudono cambiando «display»: lo si osserva, senza toccare game.js
        const screens = new MutationObserver(refreshScene);
        SCREENS.forEach((id) => { const e = byId(id); if (e) screens.observe(e, { attributes: true, attributeFilter: ['style', 'class'] }); });
        const details = new MutationObserver(schedule);
        ['btn-review', 'btn-admin-skip', 'btn-replay', 'btn-review-back', 'admin-panel', 'intro-stage', 'intro-name', 'divergence-notice',
            'btn-comparison-replay', 'dance-floor'].forEach((id) => {
            const e = byId(id);
            if (e) details.observe(e, { attributes: true, attributeFilter: ['style', 'class'], childList: id === 'dance-floor' });
        });
        ['level-display', 'music-info', 'status-text', 'player-info', 'intro-text', 'tutorial-text', 'game-status', 'level-display-game',
            'demo-level-info', 'comparison-message', 'interlude-text'].forEach((id) => {
            const e = byId(id);
            if (e) details.observe(e, { childList: true, characterData: true, subtree: true });
        });
        const cmp = byId('comparison-overlay');
        if (cmp) cmp.addEventListener('scroll', schedule, { passive: true });
        let resizeT = 0;
        window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(sizeSnow, 160); schedule(); });
        window.addEventListener('load', schedule);
        refreshScene();
        layout();
    });
})();
