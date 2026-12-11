/* Pizzica Master — V33: ASPETTO dei personaggi, UN SOLO posto per la corrispondenza fra lo sprite
   dell'aspetto 1 («Attuale») e quello dell'aspetto 2 («Nuovo»). Usato da game.js e da admin.html.

   - passi «a tempo» (f…v, file «…c»): aspetto 2 = «…d» (V26), es. m21c@96.webp -> m21d@96.webp
   - passi a–e (motion capture CMU, un solo file): aspetto 2 = «…e» (V33), es. m9b.webp -> m9e.webp
   Se un movimento non avesse una versione per l'aspetto 2, si usa l'immagine dell'aspetto 1
   (mai un'immagine rotta). */
(function (root) {
    'use strict';
    // sprite fissi (non a tempo): aspetto 1 -> aspetto 2 (tools/v33_aspetto2_cmu.py)
    var FIXED = {
        'm9b.webp': 'm9e.webp', 'm10c.webp': 'm10e.webp', 'm11c.webp': 'm11e.webp', 'm12c.webp': 'm12e.webp', 'm13b.webp': 'm13e.webp',
        'w4b.webp': 'w4e.webp', 'w5c.webp': 'w5e.webp', 'w6c.webp': 'w6e.webp', 'w7c.webp': 'w7e.webp'
    };
    // base del file (senza «@tempo») di uno sprite a tempo nell'aspetto 2, o null se non esiste
    function tempoBase2(base) { return /c$/.test(base) ? base.slice(0, -1) + 'd' : null; }
    // il movimento «m» (voce di MOVES) ha una versione per l'aspetto 2?
    function has2(m) { return m.tempo ? !!tempoBase2(m.file || m.id) : !!FIXED[m.img]; }
    // nome del file da mostrare per il movimento «m», nell'aspetto «look» ('1' | '2'), al tempo «tag» (96, 99, 129, 144)
    function file(m, look, tag) {
        if (m.tempo) {
            var base = m.file || m.id;
            if (look === '2') base = tempoBase2(base) || base;
            return base + '@' + tag + '.webp';
        }
        return (look === '2' && FIXED[m.img]) || m.img;
    }
    root.PIZZICA_LOOK = { file: file, has2: has2, FIXED: FIXED };
})(typeof window !== 'undefined' ? window : globalThis);
