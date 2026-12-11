/* Pizzica Master — V33/V34: ASPETTO dei personaggi, UN SOLO posto per la corrispondenza fra lo sprite
   dell'aspetto 1 («Attuale») e quello dell'aspetto 2 («Nuovo»), e (V34) fra le scarpe di lui nell'aspetto 2:
   «nere» (sprite di sempre) / «bianche». Usato da game.js e da admin.html.

   - passi «a tempo» (f…v, file «…c»): aspetto 2 = «…d» (V26), es. m21c@96.webp -> m21d@96.webp
   - passi a–e (motion capture CMU, un solo file): aspetto 2 = «…e» (V33), es. m9b.webp -> m9e.webp
   - scarpe bianche di lui, solo aspetto 2: V36 «…dw2» / «…ew2» (disegno V35, es. m21dw2@96.webp, m9ew2.webp);
     le «…dw» / «…ew» V34 restano sul disco, non usate
   Se un movimento non avesse una versione per l'aspetto 2, si usa l'immagine dell'aspetto 1; se non avesse le
   scarpe bianche, si usano le nere (mai un'immagine rotta). */
(function (root) {
    'use strict';
    // sprite fissi (non a tempo): aspetto 1 -> aspetto 2 (tools/v33_aspetto2_cmu.py)
    var FIXED = {
        'm9b.webp': 'm9e.webp', 'm10c.webp': 'm10e.webp', 'm11c.webp': 'm11e.webp', 'm12c.webp': 'm12e.webp', 'm13b.webp': 'm13e.webp',
        'w4b.webp': 'w4e.webp', 'w5c.webp': 'w5e.webp', 'w6c.webp': 'w6e.webp', 'w7c.webp': 'w7e.webp'
    };
    // V36: sprite fissi di lui, aspetto 2, scarpe bianche ridisegnate (tools/v35_scarpe_bianche2.py)
    var FIXED_WHITE = { 'm9e.webp': 'm9ew2.webp', 'm10e.webp': 'm10ew2.webp', 'm11e.webp': 'm11ew2.webp', 'm12e.webp': 'm12ew2.webp', 'm13e.webp': 'm13ew2.webp' };
    // base del file (senza «@tempo») di uno sprite a tempo nell'aspetto 2, o null se non esiste
    function tempoBase2(base) { return /c$/.test(base) ? base.slice(0, -1) + 'd' : null; }
    // V34: le scarpe bianche esistono solo per lui (m…), aspetto 2
    function tempoBaseWhite(base2) { return /^m(1[4-9]|2\d|30)d$/.test(base2) ? base2 + 'w2' : null; }
    // il movimento «m» (voce di MOVES) ha una versione per l'aspetto 2?
    function has2(m) { return m.tempo ? !!tempoBase2(m.file || m.id) : !!FIXED[m.img]; }
    // il movimento «m» ha la versione con le scarpe bianche (aspetto 2)?
    function hasWhite(m) { return m.tempo ? !!(tempoBase2(m.file || m.id) && tempoBaseWhite(tempoBase2(m.file || m.id))) : !!(FIXED[m.img] && FIXED_WHITE[FIXED[m.img]]); }
    // nome del file da mostrare per il movimento «m», nell'aspetto «look» ('1' | '2'), al tempo «tag» (96, 99, 129, 144),
    // con le scarpe «shoes» ('n' nere, valore di base | 'w' bianche: conta solo per lui nell'aspetto 2)
    function file(m, look, tag, shoes) {
        var white = look === '2' && shoes === 'w';
        if (m.tempo) {
            var base = m.file || m.id;
            if (look === '2') base = tempoBase2(base) || base;
            if (white) base = tempoBaseWhite(base) || base;
            return base + '@' + tag + '.webp';
        }
        var img = (look === '2' && FIXED[m.img]) || m.img;
        if (white) img = FIXED_WHITE[img] || img;
        return img;
    }
    root.PIZZICA_LOOK = { file: file, has2: has2, hasWhite: hasWhite, FIXED: FIXED, FIXED_WHITE: FIXED_WHITE };
})(typeof window !== 'undefined' ? window : globalThis);
