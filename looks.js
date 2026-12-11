/* Pizzica Master — ASPETTO dei personaggi: UN SOLO posto per scegliere il file di uno sprite.
   Usato da game.js e da admin.html.

   - aspetto 1 («Attuale»): il file di MOVES
   - aspetto 2 («Nuovo»): passi «a tempo» (f…v, «…c») -> «…d» (V26), es. m21c@96.webp -> m21d@96.webp;
     passi a–e (CMU, un solo file) -> «…e» (V33), es. m9b.webp -> m9e.webp
   - solo lui, solo aspetto 2: capelli LUNGHI (V38), scarpe nere o bianche (disegno V35):
       nere   -> «h»    m21dh@96   m9eh
       bianche-> «wh»   m21dwh@96  m9ewh
     (sul disco, non usati: capelli corti «…d»/«…dw2», V34 «…dw», prototipo lisci «…ds»/«…dws»)
   Senza versione 2 resta l'aspetto 1; mai un'immagine rotta. */
(function (root) {
    'use strict';
    // sprite fissi (non a tempo): aspetto 1 -> aspetto 2 (tools/v33_aspetto2_cmu.py)
    var FIXED = {
        'm9b.webp': 'm9e.webp', 'm10c.webp': 'm10e.webp', 'm11c.webp': 'm11e.webp', 'm12c.webp': 'm12e.webp', 'm13b.webp': 'm13e.webp',
        'w4b.webp': 'w4e.webp', 'w5c.webp': 'w5e.webp', 'w6c.webp': 'w6e.webp', 'w7c.webp': 'w7e.webp'
    };
    // nomi (senza estensione e senza «@tempo») di lui nell'aspetto 2 che hanno tutte le varianti scarpe/capelli
    var VARIANT_STEM = /^m(1[4-9]|2\d|30)d$|^m(9|1[0-3])e$/;
    // V38: lui, aspetto 2, ha SEMPRE i capelli lunghi: nere -> «h», bianche -> «wh». I nomi fuori da VARIANT_STEM
    // (lei, o un passo senza queste versioni) restano sul file dell'aspetto 2 senza variante.
    function variant(shoes) { return shoes === 'w' ? 'wh' : 'h'; }
    function tempoBase2(base) { return /c$/.test(base) ? base.slice(0, -1) + 'd' : null; }
    function has2(m) { return m.tempo ? !!tempoBase2(m.file || m.id) : !!FIXED[m.img]; }
    function stem2(m) {
        if (m.tempo) return tempoBase2(m.file || m.id);
        var f = FIXED[m.img]; return f ? f.replace(/\.webp$/, '') : null;
    }
    function hasVariants(m) { var s = stem2(m); return !!(s && VARIANT_STEM.test(s)); }
    // nome del file per il movimento «m», aspetto «look» ('1' | '2'), tempo «tag» (96, 99, 129, 144),
    // scarpe «shoes» ('n' | 'w'): conta solo per lui nell'aspetto 2 (sempre coi capelli lunghi)
    function file(m, look, tag, shoes) {
        var stem = look === '2' ? stem2(m) : null;
        if (!stem) return m.tempo ? (m.file || m.id) + '@' + tag + '.webp' : m.img;
        if (VARIANT_STEM.test(stem)) stem += variant(shoes);
        return m.tempo ? stem + '@' + tag + '.webp' : stem + '.webp';
    }
    root.PIZZICA_LOOK = { file: file, has2: has2, hasWhite: hasVariants, hasVariants: hasVariants, FIXED: FIXED };
})(typeof window !== 'undefined' ? window : globalThis);
