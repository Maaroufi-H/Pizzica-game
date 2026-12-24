/**
 * PIZZICA MASTER V6 PRO - Game Engine
 *
 * V6 PRO - VERSION RISQUEE avec danseurs dynamiques:
 * - Animations de bras et jambes plus fluides
 * - Mouvements de balancement rythmique
 * - Effets de pulsation au rythme de la musique
 * - Rotations plus expressives des danseurs
 */

// ============================================
// V43: OROLOGIO DEL GIOCO
// Tutti i timer del gioco (sequenze, conto alla rovescia, intermezzo, stelle) passano di qui:
// la PAUSA li ferma davvero e RIPRENDI li fa ripartire dal punto esatto, con il tempo che restava.
// gNow() e' il tempo di gioco (non avanza durante la pausa). Le animazioni e le transizioni CSS in
// corso vengono fermate e riprese con l'API Web Animations (senza quell'API restano fermi i timer).
// ============================================
const GameClock = (() => {
    const timers = new Map();          // id -> { fn, left, every, due, h }
    let seq = 0, paused = false, pausedAt = 0, pausedTotal = 0, frozen = [];
    const real = () => performance.now();
    const arm = (id, t) => { t.due = real() + t.left; t.h = window.setTimeout(() => fire(id), t.left); };
    function fire(id) {
        const t = timers.get(id);
        if (!t || paused) return;
        if (t.every === null) timers.delete(id);
        else { t.left = t.every; arm(id, t); }
        t.fn();
    }
    function add(fn, ms, every) {
        const id = ++seq;
        const t = { fn, left: Math.max(0, Number(ms) || 0), every, due: 0, h: null };
        timers.set(id, t);
        if (!paused) arm(id, t);
        return id;
    }
    return {
        setTimeout: (fn, ms) => add(fn, ms, null),
        setInterval: (fn, ms) => add(fn, ms, Math.max(1, Number(ms) || 0)),
        clear(id) { const t = timers.get(id); if (!t) return; window.clearTimeout(t.h); timers.delete(id); },
        now: () => (paused ? pausedAt : real()) - pausedTotal,
        isPaused: () => paused,
        pause() {
            if (paused) return;
            paused = true; pausedAt = real();
            timers.forEach(t => { window.clearTimeout(t.h); t.h = null; t.left = Math.max(0, t.due - pausedAt); });
            frozen = [];
            try {
                document.getAnimations().forEach(a => { if (a.playState === 'running') { a.pause(); frozen.push(a); } });
            } catch (e) { /* niente Web Animations: i timer restano fermi comunque */ }
        },
        resume() {
            if (!paused) return;
            pausedTotal += real() - pausedAt; paused = false;
            timers.forEach((t, id) => arm(id, t));
            frozen.forEach(a => { try { if (a.playState === 'paused') a.play(); } catch (e) { /* animazione sparita */ } });
            frozen = [];
        }
    };
})();
const gSetTimeout = GameClock.setTimeout, gSetInterval = GameClock.setInterval;
const gClearTimeout = GameClock.clear, gClearInterval = GameClock.clear, gNow = GameClock.now;
// ===== fine dell'orologio del gioco =====

// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
    SHOW_STARS: false,   // V40: niente stelle intorno ai ballerini
    // V6 PRO: Rayons ajustés pour suivre exactement les lignes du cercle guide
    RADIUS_FAR: 50,      // Cercle extérieur
    RADIUS_CLOSE: 25,    // Cercle intérieur
    // V6 PRO: Taille augmentee de 15% (40 * 1.15 = 46)
    DANCER_SIZE: 46,
    MOVE_DURATION: 2250,
    // V16: le demi-cercle est legerement plus lent que les translations
    CIRCLE_DURATION: 2700,
    // V23: quart de tour sur le cercle
    QUARTER_DURATION: 1700,
    THREE_QUARTER_DURATION: 4050,   // V22: 270° alla stessa velocita' angolare del mezzo giro (2700 ms / 180°)
    // V16: quand le sens de rotation s'inverse (A->B ou B->A), pivot fluide
    // de transition SANS etoiles - ce n'est PAS un etat de la sequence
    TURN_TRANSITION: 700,
    DANCE_FADE: 700,            // V20: duree du fondu enchaine entre deux danses
    // V24: VARIETA' — a ogni nuova figura (un giro sul cerchio, un'avanzata verso il centro) i danzatori
    // passano al passo successivo della «famiglia» del passo scelto nella matrice (DANCE_VARIANTS)
    DANCE_VARIETY: true,
    // V10: la rotation magique est TRES LENTE et fait UN SEUL tour complet
    // pendant toute la duree de l'etat — le joueur compte 1 unite, sans
    // ambiguite (avant: pirouette 1s en boucle infinie, impossible a compter)
    PAUSE_DURATION: 1500,       // V22: UNA sola piroetta (era una doppia rotazione di 3 s)
    // V8: croisement au centre - jamais figes.
    // Pirouette alternee (un danseur a la fois) et rotation croisee a deux,
    // legerement ralenties pour laisser le temps au joueur de les lire.
    CROSS_SPIN_DURATION: 1400,
    // V13: un seul croisement, suivi obligatoirement du retour en arriere
    // V12: pause au moment de la divergence (analyse d'erreur)
    DIVERGENCE_PAUSE: 2000,
    // V10: le nombre de carreaux depend du livello (2/3/4) — voir LEVELS
    TILE_COUNT: 4,
    MAX_LEVEL: 15,
    // V23: la sequence tiree ne depasse plus la duree cible du niveau de plus de 2,5 s (avant:
    // jusqu'a +8,8 s — un livello 1 « 8 s » pouvait durer 17 s, plus longtemps qu'un livello 4)
    MAX_OVERSHOOT: 2500,
    // V23: intermezzo entre deux niveaux — temps de lecture = base + par mot, borne
    INTERLUDE_BASE: 2500,
    INTERLUDE_PER_WORD: 330,
    INTERLUDE_MIN: 6000,
    INTERLUDE_MAX: 14000,
    // V23: « Ripeti l'errore » ramene d'abord les deux couples a leur point de depart
    REWIND_DURATION: 600
};

// ============================================
// V10: NIVEAUX PAR PALIERS (tiles = nb de carreaux)
// - Principiante: 3 sotto-livelli, SEMPRE 2 carreaux, duree 10 -> 15 -> 20s
//   (la duree qui augmente = plus de combinaisons a memoriser)
// - Intermedio:   3 sotto-livelli, 3 carreaux, meme echelle de durees
// - Avanzato:     3 sotto-livelli, 4 carreaux, meme echelle de durees
// ============================================
const LEVELS = {
    // V22: 15 livelli — 5 Principiante (2 tessere), 3 Intermedio (3), 5 Avanzato (4),
    // 2 Virtuoso (4 tessere, le sequenze piu' lunghe). Dai livelli a 4 tessere entrano i tre quarti di giro.
    // V43 (scelta dell'owner): Principiante IV e V piu' difficili — 4 secondi in piu' ciascuno (18 e 20 s)
    // e sosta fra due movimenti (la piroetta dello stato C) piu' corta del 25 %: «pause: 0.75» moltiplica
    // CONFIG.PAUSE_DURATION per quel livello. Dal livello 5 al 6 la durata non cresce quindi piu'.
    // Le 5 musiche ruotano: finito il quinto brano si riparte dal primo.
    1: { duration: 8, tiles: 2, name: 'Principiante I', music: 'Pizzicarella',                                  audioId: 'audio-level-1' },
    2: { duration: 10, tiles: 2, name: 'Principiante II',music: 'Beppe Junior - Pizzica Tarantata',              audioId: 'audio-level-2' },
    3: { duration: 12, tiles: 2, name: 'Principiante III',music: 'Pizzica Salento BTQ',                           audioId: 'audio-level-3' },
    4: { duration: 18, tiles: 2, pause: 0.75, name: 'Principiante IV',music: 'Tarantula Garganica - Rodianella di Carpino',   audioId: 'audio-level-4' },
    5: { duration: 20, tiles: 2, pause: 0.75, name: 'Principiante V', music: 'Tarantula Garganica - Alla rodianella',         audioId: 'audio-level-5' },
    6: { duration: 18, tiles: 3, name: 'Intermedio I',   music: 'Pizzicarella',                                  audioId: 'audio-level-1' },
    7: { duration: 20, tiles: 3, name: 'Intermedio II',  music: 'Beppe Junior - Pizzica Tarantata',              audioId: 'audio-level-2' },
    8: { duration: 22, tiles: 3, name: 'Intermedio III', music: 'Pizzica Salento BTQ',                           audioId: 'audio-level-3' },
    9: { duration: 24, tiles: 4, name: 'Avanzato I',     music: 'Tarantula Garganica - Rodianella di Carpino',   audioId: 'audio-level-4' },
    10: { duration: 26, tiles: 4, name: 'Avanzato II',    music: 'Tarantula Garganica - Alla rodianella',         audioId: 'audio-level-5' },
    11: { duration: 28, tiles: 4, name: 'Avanzato III',   music: 'Pizzicarella',                                  audioId: 'audio-level-1' },
    12: { duration: 30, tiles: 4, name: 'Avanzato IV',    music: 'Beppe Junior - Pizzica Tarantata',              audioId: 'audio-level-2' },
    13: { duration: 32, tiles: 4, name: 'Avanzato V',     music: 'Pizzica Salento BTQ',                           audioId: 'audio-level-3' },
    14: { duration: 35, tiles: 4, name: 'Virtuoso I',     music: 'Tarantula Garganica - Rodianella di Carpino',   audioId: 'audio-level-4' },
    15: { duration: 38, tiles: 4, name: 'Virtuoso II',    music: 'Tarantula Garganica - Alla rodianella',         audioId: 'audio-level-5' }
};



// V22: pagine del tutorial (la sola ballerina esegue in loop la sequenza della pagina)
const TUTORIAL_PAGES = [
    { title: 'Il quarto di giro', sequence: ['HUB_FAR', 'QUARTER_CW', 'HUB_FAR', 'QUARTER_CCW', 'HUB_FAR'],
      text: 'La ballerina parte da un <b>incrocio</b> (cerchio + linea). Prima fa la <b>piroetta</b>, poi un <b>quarto di giro</b> sul cerchio in senso orario, girando su se stessa. <br><b>Lo stesso passo si può fare all\'indietro</b> (antiorario): lo vedi subito dopo la piroetta. Ogni quarto di giro è <b>un movimento che conta</b>; la piroetta no.' },
    { title: 'Il mezzo giro', sequence: ['HUB_FAR', 'ROTATION_FORWARD', 'HUB_FAR', 'ROTATION_BACKWARD', 'HUB_FAR'],
      text: 'Dopo la piroetta la ballerina percorre <b>mezzo cerchio</b> in senso orario. <br>Anche il mezzo giro si può fare <b>all\'indietro</b> (antiorario): eccolo dopo la piroetta. Mezzo giro = <b>un movimento</b>, diverso dal quarto.' },
    { title: 'Le avanzate', sequence: ['HUB_FAR', 'TRANSLATE_FORWARD', 'CROSS_SPIN_ALTERNATE', 'TRANSLATE_BACKWARD', 'HUB_FAR', 'QUARTER_CW', 'HUB_FAR', 'TRANSLATE_FORWARD', 'CROSS_SPIN_ALTERNATE', 'TRANSLATE_BACKWARD', 'HUB_FAR', 'QUARTER_CCW', 'HUB_FAR'],   // V23: un quarto indietro riporta al punto di partenza (prima ogni giro della boucle partiva ruotato di 90°: la «verticale» del testo diventava orizzontale)
      text: 'Dall\'incrocio sul cerchio la ballerina <b>avanza verso il centro</b> lungo la linea <b>verticale</b>; al centro (incrocio delle due linee) fa la piroetta e poi <b>torna indietro</b>: il ritorno è obbligatorio. <br>Dopo un quarto di giro la stessa avanzata avviene in <b>orizzontale</b>. Avanzata e ritorno sono <b>due movimenti</b>.' },
    { title: 'La piroetta magica', sequence: ['HUB_FAR', 'HUB_FAR', 'HUB_FAR'],
      text: 'A <b>ogni incrocio</b> (fra due linee, o fra cerchio e linea) la ballerina fa <b>una</b> piroetta su se stessa prima del passo successivo. <br>Le <b>rotazioni su se stessi</b> (piroette) <b>non contano</b> nel calcolo, e nemmeno la <b>tipologia di danza</b> (i passi di gambe e braccia, i cambi di stile). Contano solo i movimenti che <b>spostano</b> i danzatori.' }
];

// ============================================
// V24: INTRODUZIONE — una indicazione per pagina, dopo START. «name» = pagina dello username.
const INTRO_PAGES = [
    // V28: una pagina per ogni movimento, con una breve animazione (~2 s, in loop) della ballerina.
    // anim.seq = stati eseguiti in loop; anim.angle = angolo di partenza sul cerchio (90 = linea orizzontale);
    // anim.both = anche il ballerino; anim.styles = cambi di danza sul posto (nessuno spostamento).
    { icon: '1', html: 'Guarda attentamente la <strong>sequenza modello</strong>, poi trova la coppia che la ripete <strong>uguale</strong>.' },
    { icon: '↻', html: '<strong>Quarto di giro</strong>: un quarto del cerchio, <em>in avanti</em> (senso orario) o <em>all\'indietro</em> (antiorario). <strong>Conta.</strong>',
      anim: { seq: ['QUARTER_CW', 'QUARTER_CCW'] } },
    { icon: '◐', html: '<strong>Mezzo giro</strong>: metà del cerchio, <em>in avanti</em> (orario) o <em>all\'indietro</em> (antiorario). <strong>Conta.</strong>',
      anim: { seq: ['ROTATION_FORWARD', 'ROTATION_BACKWARD'] } },
    { icon: '↕', html: '<strong>Movimento verticale</strong>: dall\'alto del cerchio verso il centro, sulla linea <em>verticale</em>. <strong>Conta.</strong>',
      anim: { seq: ['TRANSLATE_FORWARD', 'TRANSLATE_BACKWARD'] } },
    { icon: '↔', html: '<strong>Movimento orizzontale</strong>: lo stesso passo sulla linea <em>orizzontale</em> (dopo un quarto di giro). <strong>Conta.</strong>',
      anim: { seq: ['TRANSLATE_FORWARD', 'TRANSLATE_BACKWARD'], angle: 90 } },
    { icon: '⇅', html: '<strong>Avanti e indietro</strong>: l\'<em>avanzata</em> verso il centro e il <em>ritorno</em> sono <strong>due movimenti</strong>, e contano entrambi.',
      anim: { seq: ['TRANSLATE_FORWARD', 'TRANSLATE_BACKWARD'] } },
    { icon: '⟷', html: '<strong>Scarto</strong>: dal centro i due danzatori <em>si allontanano</em> l\'uno dall\'altra, ognuno verso il suo lato del cerchio. <strong>Conta</strong> (è il ritorno).',
      anim: { seq: ['TRANSLATE_FORWARD', 'TRANSLATE_BACKWARD'], both: true } },
    { icon: '!', warn: true, html: '<strong>NON contano</strong>: le <em>rotazioni su se stessi</em> (piroette) e i <em>cambi di danza o di stile</em>. Nessun punto in più, nessuno in meno.',
      anim: { seq: ['HUB_FAR'], styles: true } },
    // V39: la difficoltà cresce (fatti di LEVELS: durata sempre più lunga, 2 -> 3 -> 4 tessere, tre quarti di giro dai livelli a 4)
    { icon: '↗', html: 'Livello dopo livello la sfida <strong>cresce</strong>: la sequenza modello è sempre <em>più lunga</em> (più movimenti da ricordare), le coppie fra cui scegliere passano da <em>2 a 3 e poi a 4</em>, e negli ultimi livelli arrivano anche i <em>tre quarti di giro</em>.' },
    // V39: il punteggio
    { icon: '★', html: 'Ogni livello superato vale <strong>1 punto</strong>. Ogni errore in quel livello toglie <strong>0,25</strong>, ma al massimo perdi <strong>mezzo punto</strong> per livello. Il punteggio è in alto a sinistra.' },
    // V44: ultima pagina delle regole — la classifica generale
    { icon: '🏆', html: 'La <strong>classifica generale</strong>, con il nome e il punteggio di tutti i giocatori, si vede <strong>alla fine del gioco</strong>. Da quel momento resta <strong>sempre accessibile</strong> dal menu principale.' },
    { icon: '✎', name: true, account: true, html: 'Scrivi il tuo username' },
    { icon: '😉', account: true, score: true, html: 'Il livello raggiunto viene salvato e ripreso la prossima volta <strong>quando reinserisci lo stesso username</strong>. Ricordati bene il tuo username!' }
];

// V23: INTERMEZZI — le due righe mostrate dopo ogni livello superato, prima del successivo.
// UN solo elenco, facile da cambiare: la riga n (da 1 a 15) appare quando si supera il
// livello n; l'ultima, dopo il 15°, saluta chi ha finito. Due frasi al massimo.
// I fatti citati sono verificati (fonti in docs/INTERMEZZI.md); il resto sono immagini.
// ============================================
const INTERMEZZI = [
    /*  1 */ 'Il tamburello ha dato il primo colpo e la ronda ti ha fatto posto. Resta nel cerchio: la notte è appena cominciata.',
    /*  2 */ 'Sei nel Salento, il tacco d\'Italia, fra l\'Adriatico e lo Ionio. Qui d\'estate la musica non va mai a dormire.',
    /*  3 */ 'Un tempo bastava sventolare un fazzoletto per invitare qualcuno a ballare. Tu hai appena scelto la coppia giusta: il prossimo invito è per te.',
    /*  4 */ 'Si credeva che la musica e la danza guarissero dal morso della taranta. A te, per andare avanti, basta la memoria.',
    /*  5 */ 'Il primo giro di danze è tuo. Adesso nella ronda entra una coppia in più: tieni gli occhi su quella giusta.',
    /*  6 */ 'Nelle notti d\'agosto le piazze si riempiono di luci e i tamburelli non si fermano più. Nemmeno tu, a quanto pare.',
    /*  7 */ 'Ogni agosto la Notte della Taranta porta la pizzica di paese in paese, fino al grande concerto di Melpignano. Tu, intanto, sali di livello.',
    /*  8 */ 'Da qui la ronda si riempie: quattro coppie, e giri che sembrano non finire mai. Conta ogni piroetta, come il tamburello conta i suoi colpi.',
    /*  9 */ 'Avvicinarsi, incrociarsi, tornare indietro: nel cerchio ogni passo risponde a un altro passo. Tu li hai seguiti tutti.',
    /* 10 */ 'A Torrepaduli, la notte di Ferragosto, la pizzica si fa scherma: due sfidanti duellano con le dita tese al posto dei coltelli. La tua sfida, invece, è tutta di memoria.',
    /* 11 */ 'Fuori dal cerchio ci sono ulivi, muretti a secco e un vento che sa di mare. Dentro c\'è solo il ritmo: non perderlo adesso.',
    /* 12 */ 'Il tamburello non accompagna: comanda. Finché batte, nessuno lascia la ronda.',
    /* 13 */ 'Pochi arrivano fin qui, dove ogni passo pesa il doppio. Respira: ti restano due danze, quelle dei virtuosi.',
    /* 14 */ 'A Galatina, il 29 giugno, i tarantati andavano alla cappella di San Paolo a chiedere la guarigione. Di quel rito oggi resta la festa: una danza che non smette di girare.',
    /* 15 */ 'Hai ballato tutte e quindici le danze e la ronda ti saluta battendo le mani. Il cerchio però resta aperto: quando vuoi, si ricomincia.'
];

// V43: PROVERBI — uno per livello, tutti diversi: il proverbio n appare nell'intermezzo quando si supera
// il livello n (il 15°, alla fine). Sono proverbi italiani della tradizione, non testi scritti per il gioco.
const PROVERBI = [
    /*  1 */ 'Chi ben comincia è a metà dell\'opera.',
    /*  2 */ 'Non c\'è due senza tre.',
    /*  3 */ 'Quando si è in ballo, bisogna ballare.',
    /*  4 */ 'L\'appetito vien mangiando.',
    /*  5 */ 'Impara l\'arte e mettila da parte.',
    /*  6 */ 'Sbagliando s\'impara.',
    /*  7 */ 'Chi va piano va sano e va lontano.',
    /*  8 */ 'Quattro occhi vedono meglio di due.',
    /*  9 */ 'Chi la dura la vince.',
    /* 10 */ 'Batti il ferro finché è caldo.',
    /* 11 */ 'Canta che ti passa.',
    /* 12 */ 'Roma non fu fatta in un giorno.',
    /* 13 */ 'Volere è potere.',
    /* 14 */ 'Ride bene chi ride ultimo.',
    /* 15 */ 'Tutto è bene quel che finisce bene.'
];

// V39: PUNTEGGIO — 1 punto per livello superato, -0,25 per ogni errore in quel livello, al massimo -0,5
const SCORE_PER_LEVEL = 1, SCORE_PER_ERROR = 0.25, SCORE_MAX_PENALTY = 0.5;
function levelPoints(errors) { return SCORE_PER_LEVEL - Math.min(SCORE_MAX_PENALTY, SCORE_PER_ERROR * errors); }
function fmtScore(v) { return (Math.round(v * 100) / 100).toString().replace('.', ','); }
// V44: volume della musica del livello — pieno durante il modello, di sottofondo durante la scelta (-30 %),
// ancora piu' basso (ma mai fermo) quando arriva il risultato (-50 %)
const MUSIC_VOL = { full: 1, choice: 0.7, result: 0.5 };
// V44: una parola di festa per ogni livello superato; il nome del giocatore la segue, in evidenza
const COMPLIMENTI = ['CONGRATULAZIONI', 'COMPLIMENTI', 'CHE BRAVURA', 'GRANDE', 'FANTASTICO', 'EVVIVA', 'CHE SPETTACOLO', 'APPLAUSI',
    'AUGURI', 'CHE TALENTO', 'STRAORDINARIO', 'CHE MERAVIGLIA', 'TANTI COMPLIMENTI', 'CHE CLASSE', 'CONGRATULAZIONI'];

// V10: nombre de carreaux du niveau courant
function tilesForLevel(level) {
    return (LEVELS[level] && LEVELS[level].tiles) || CONFIG.TILE_COUNT;
}

// ============================================
// V14: LES DEUX DANSEURS (fixes, aucun choix possible)
// Sprites animes: lui = illustration plate dessinee pour le jeu, elle =
// emoji 💃 anime. Meme hauteur, pieds au bord bas de la boite.
// ============================================
const CHARACTERS = {
    man: [{ id: 'm9', img: 'm9b.webp', name: 'Ballerino di pizzica' }],
    woman: [{ id: 'w4', img: 'w4b.webp', name: 'Ballerina di pizzica' }]
};

function getChar(role) {
    return CHARACTERS[role][0];
}

// ============================================
// V24: MATRICE DES MOUVEMENTS — a chaque ETAT de la machine correspond un
// mouvement de danse (vraie capture de mouvement) pour lui et pour elle.
// La matrice est administrable (admin.html -> /dance-config.json); a defaut,
// tout le monde danse le mouvement de base.
// ============================================
// V24: gli sprite «a tempo» (f…l, lui e lei) sono rifatti dalle stesse catture con tools/v24_danza.py:
// spostamento laterale vero, gesti più ampi, saltello che stacca da terra, appoggio sul battito, ombra,
// gonna e capelli che seguono, stessa taglia per tutti i passi -> nomi nuovi «…c@tempo» (docs/DANZA.md §10).
// V23: tutti gli sprite di LUI sono stati ridisegnati (stessa motion capture, stessi istanti:
// maniche lunghe bianche, colletto, gambe a due toni, lembi della fascia simulati) e hanno un nome
// nuovo; gli sprite «a tempo» (lui e lei) durano ora ESATTAMENTE 4 battiti della musica (prima 40 ms
// fissi per immagine: fino a 1,2 % di scarto, mezzo battito in 30 s). `file` = nome senza «@tempo».
const MOVES = {
    man: [
        { id: 'm9',  img: 'm9b.webp',  name: 'a — whirl (CMU 55_01)' },
        { id: 'm10', img: 'm10c.webp', name: 'b — salsa lenta (CMU 61_02, ×0,5)' },
        { id: 'm11', img: 'm11c.webp', name: 'c — charleston lento (CMU 93_05, ×0,6)' },
        { id: 'm12', img: 'm12c.webp', name: 'd — salsa (CMU 60_01)' },
        { id: 'm13', img: 'm13b.webp', name: 'e — PIZZICA (saltelli CMU 49_02 + braccia alte CMU 55_01)' },
        { id: 'm14', tempo: true, file: 'm14c', name: 'f — pizzica: braccia al cielo (video, a tempo)' },
        { id: 'm15', tempo: true, file: 'm15c', name: 'g — pizzica: passo laterale (video, a tempo)' },
        { id: 'm16', tempo: true, file: 'm16c', name: 'h — pizzica: mani ai fianchi (video, a tempo)' },
        { id: 'm17', tempo: true, file: 'm17c', name: 'i — pizzica: fianchi e piede alzato (video, a tempo)' },
        { id: 'm18', tempo: true, file: 'm18c', name: 'j — pizzica: braccia alte, spostamento (video, a tempo)' },
        { id: 'm19', tempo: true, file: 'm19c', name: 'k — pizzica: saltello puntato (video, a tempo)' },
        { id: 'm20', tempo: true, file: 'm20c', name: 'l — pizzica: MEDLEY continuo dei 6 passi (48 temps)' },
        { id: 'm21', tempo: true, file: 'm21c', name: 'm — pizzica NUOVA: braccia aperte, passo incrociato (video, a tempo)' },
        { id: 'm22', tempo: true, file: 'm22c', name: 'n — pizzica NUOVA: un braccio al cielo, mano al fianco (video, a tempo)' },
        { id: 'm23', tempo: true, file: 'm23c', name: 'o — pizzica NUOVA: giro, braccia al cielo (video, a tempo)' },
        { id: 'm24', tempo: true, file: 'm24c', name: 'p — pizzica NUOVA: ginocchia alte, braccia al cielo (video, a tempo)' },
        { id: 'm25', tempo: true, file: 'm25c', name: 'q — pizzica NUOVA (passo 1 del tutorial): braccia al cielo, passi sul posto (video, a tempo)' },
        { id: 'm26', tempo: true, file: 'm26c', name: 'r — pizzica NUOVA (passo 2 del tutorial): mani ai fianchi, apertura laterale (video, a tempo)' },
        { id: 'm27', tempo: true, file: 'm27c', name: 's — pizzica NUOVA (passo 3 del tutorial): mani ai fianchi, passo in avanti (video, a tempo)' },
        { id: 'm28', tempo: true, file: 'm28c', name: 't — pizzica NUOVA (passo 4 del tutorial): braccia alte, spostamento (video, a tempo)' },
        { id: 'm29', tempo: true, file: 'm29c', name: 'u — pizzica NUOVA (passo 5 del tutorial): mani ai fianchi, saltello puntato (video, a tempo)' },
        { id: 'm30', tempo: true, file: 'm30c', name: 'v — pizzica NUOVA (passo 6 del tutorial): mani ai fianchi, busto che si avvita (video, a tempo)' }
    ],
    woman: [
        { id: 'w4', img: 'w4b.webp', name: 'a — whirl (CMU 55_01)' },
        { id: 'w5', img: 'w5c.webp', name: 'b — salsa lenta (CMU 61_02, ×0,5)' },
        { id: 'w6', img: 'w6c.webp', name: 'c — charleston lento (CMU 93_04, ×0,6)' },
        { id: 'w7', img: 'w7c.webp', name: 'e — PIZZICA (saltelli 49_02 + braccia alte 55_01)' },
        { id: 'w8',  tempo: true, file: 'w8c',  name: 'f — pizzica: braccia al cielo (video, a tempo)' },
        { id: 'w9',  tempo: true, file: 'w9c',  name: 'g — pizzica: passo laterale (video, a tempo)' },
        { id: 'w10', tempo: true, file: 'w10c', name: 'h — pizzica: mani ai fianchi (video, a tempo)' },
        { id: 'w11', tempo: true, file: 'w11c', name: 'i — pizzica: fianchi e piede alzato (video, a tempo)' },
        { id: 'w12', tempo: true, file: 'w12c', name: 'j — pizzica: braccia alte, spostamento (video, a tempo)' },
        { id: 'w13', tempo: true, file: 'w13c', name: 'k — pizzica: saltello puntato (video, a tempo)' },
        { id: 'w14', tempo: true, file: 'w14c', name: 'l — pizzica: MEDLEY continuo dei 6 passi (48 temps)' },
        { id: 'w15', tempo: true, file: 'w15c', name: 'm — pizzica NUOVA: braccia aperte, passo incrociato (video, a tempo)' },
        { id: 'w16', tempo: true, file: 'w16c', name: 'n — pizzica NUOVA: un braccio al cielo, mano al fianco (video, a tempo)' },
        { id: 'w17', tempo: true, file: 'w17c', name: 'o — pizzica NUOVA: giro, braccia al cielo (video, a tempo)' },
        { id: 'w18', tempo: true, file: 'w18c', name: 'p — pizzica NUOVA: ginocchia alte, braccia al cielo (video, a tempo)' },
        { id: 'w19', tempo: true, file: 'w19c', name: 'q — pizzica NUOVA (passo 1 del tutorial): braccia al cielo, passi sul posto (video, a tempo)' },
        { id: 'w20', tempo: true, file: 'w20c', name: 'r — pizzica NUOVA (passo 2 del tutorial): mani ai fianchi, apertura laterale (video, a tempo)' },
        { id: 'w21', tempo: true, file: 'w21c', name: 's — pizzica NUOVA (passo 3 del tutorial): mani ai fianchi, passo in avanti (video, a tempo)' },
        { id: 'w22', tempo: true, file: 'w22c', name: 't — pizzica NUOVA (passo 4 del tutorial): braccia alte, spostamento (video, a tempo)' },
        { id: 'w23', tempo: true, file: 'w23c', name: 'u — pizzica NUOVA (passo 5 del tutorial): mani ai fianchi, saltello puntato (video, a tempo)' },
        { id: 'w24', tempo: true, file: 'w24c', name: 'v — pizzica NUOVA (passo 6 del tutorial): mani ai fianchi, busto che si avvita (video, a tempo)' }
    ]
};
const DANCE_KEYS = ['REST', 'E_V', 'F_V', 'E_H', 'F_H', 'A', 'B', 'K', 'L', 'G', 'PIVOT', 'IDLE'];
// V23: la matrice di base non è più «whirl ovunque» (un movimento che non è pizzica e che non segue
// la musica) ma VERI PASSI DI PIZZICA, a tempo:
//   - sul cerchio (piroetta, mezzi giri, quarti di giro): braccia alte e aperte (j), per tutti e due;
//   - sulla linea (avvicinamento, incrocio, ritorno): lui saltello puntato, mani ai fianchi (k);
//     lei braccia al cielo col fazzoletto (f);
//   - in attesa (menu, conto alla rovescia, fine della sequenza): mani ai fianchi (h).
// Due soli cambi di passo per ogni avanzata, nessuno finché si resta sul cerchio. La matrice salvata
// dall'amministrazione (/dance-config.json), se esiste, ha sempre la precedenza su questi valori.
// V25: la matrice di base usa i PASSI NUOVI (stesso tutorial, altri momenti: sagome diverse e più movimento):
//   - sul cerchio: un braccio al cielo, mano al fianco (n), poi ginocchia alte (p);
//   - sulla linea: braccia aperte, passo incrociato (m), poi giro con le braccia al cielo (o);
//   - in attesa: mani ai fianchi (h), come prima. I passi f…k restano tutti disponibili nell'amministrazione.
const DANCE_DEFAULTS = {
    man:   { REST: 'm22', A: 'm22', B: 'm22', K: 'm22', L: 'm22', PIVOT: 'm22', E_V: 'm21', E_H: 'm21', F_V: 'm21', F_H: 'm21', G: 'm21', IDLE: 'm16' },
    woman: { REST: 'w16', A: 'w16', B: 'w16', K: 'w16', L: 'w16', PIVOT: 'w16', E_V: 'w15', E_H: 'w15', F_V: 'w15', F_H: 'w15', G: 'w15', IDLE: 'w10' }
};
// V24: VARIETA' — famiglie di passi. Se la matrice dà a uno stato il PRIMO passo di una famiglia, le
// figure successive dello stesso tipo usano a turno gli altri: sul cerchio braccia alte (j) poi passo
// laterale (g); sulla linea lui saltello puntato (k) poi fianchi e piede alzato (i), lei braccia al cielo
// (f) poi saltello puntato (k). Il turno dipende SOLO dal numero di figure già eseguite dalla coppia:
// due coppie che eseguono la stessa sequenza ballano gli stessi passi (modello, tessera giusta, confronto).
// La piroetta tiene il passo della figura precedente; attesa e pivot non variano.
const DANCE_VARIANTS = {
    man:   { m18: ['m18', 'm15'], m19: ['m19', 'm17'], m22: ['m22', 'm24'], m21: ['m21', 'm23'] },
    woman: { w12: ['w12', 'w9'],  w8:  ['w8', 'w13'],  w16: ['w16', 'w18'], w15: ['w15', 'w17'] }
};
const CIRCLE_KEYS = ['REST', 'A', 'B', 'K', 'L'];
const LINE_KEYS = ['E_V', 'E_H', 'F_V', 'F_H', 'G'];
const DANCE_MAP = { man: {}, woman: {} };
DANCE_KEYS.forEach(k => { DANCE_MAP.man[k] = DANCE_DEFAULTS.man[k]; DANCE_MAP.woman[k] = DANCE_DEFAULTS.woman[k]; });

// V21: tempo reale di ogni musica (misurato sul file audio) -> gli sprite "a tempo" esistono in
// due versioni, <id>@96.webp e <id>@99.webp (4 temps = 62 / 61 immagini a 25 img/s), e il cambio di
// danza viene fatto sul TEMPO successivo della musica in corso (beatDelayMs).
const TEMPO = {
    'audio-level-1': { bpm: 95.7, tag: 96, offset: 0.255 },   // Pizzicarella
    'audio-level-2': { bpm: 99.4, tag: 99, offset: 0.511 },   // Beppe Junior - Pizzica Tarantata
    'audio-level-3': { bpm: 95.7, tag: 96, offset: 0.325 },   // Pizzica Salento BTQ (dal secondo 7)
    'audio-level-4': { bpm: 129.2, tag: 129, offset: 0.209 },  // Tarantula Garganica - Rodianella di Carpino
    'audio-level-5': { bpm: 143.6, tag: 144, offset: 0.302 }   // Tarantula Garganica - Alla rodianella
};
function currentTempo() {
    const g = window.game; const lv = g && LEVELS[g.currentLevel];
    return (lv && TEMPO[lv.audioId]) || TEMPO['audio-level-1'];
}
function beatDelayMs() {
    const g = window.game; const lv = g && LEVELS[g.currentLevel]; const t = lv && TEMPO[lv.audioId];
    const audio = lv && document.getElementById(lv.audioId);
    if (!t || !audio || audio.paused || !isFinite(audio.currentTime)) return 0;
    const beat = 60 / t.bpm; const pos = audio.currentTime - t.offset;
    const d = (Math.ceil(pos / beat) * beat - pos) * 1000;
    return d < 30 ? 0 : Math.min(d, 700);
}
// turns = { circle, line }: numero d'ordine della figura in corso per questa coppia (V24, varietà)
function moveOf(role, key, turns) {
    let id = DANCE_MAP[role][key];
    const fam = CONFIG.DANCE_VARIETY && turns && DANCE_VARIANTS[role][id];
    if (fam) {
        const n = CIRCLE_KEYS.includes(key) ? turns.circle : LINE_KEYS.includes(key) ? turns.line : 0;
        id = fam[Math.max(0, n) % fam.length];
    }
    return MOVES[role].find(x => x.id === id) || MOVES[role][0];
}
// V26: ASPETTO dei personaggi. '1' = attuale (sprite «…c@…»), '2' = nuovo disegno (sprite «…d@…», stessi passi,
// stesse durate). Scelto separatamente per lui e per lei nell'amministrazione (chiave LOOK della matrice:
// 'm1'/'m2', 'w1'/'w2' in dance-config.json), oppure provato senza salvare con l'indirizzo:
//   ?look=2  tutti e due nuovi      ?look=21  lui nuovo, lei attuale      ?look=12  lui attuale, lei nuova
// L'indirizzo vince sulla matrice salvata. La matrice dei passi non dipende da questa scelta.
// V43: l'aspetto NUOVO e' quello ufficiale (valore di base '2') e si cambia SOLO dall'amministrazione
// (chiave LOOK della matrice). Il pulsante BALLERINI del menu del giocatore non esiste piu'.
const DANCE_LOOK = { man: '2', woman: '2' };
const LOOK_FROM_URL = (() => {
    try {
        const v = new URLSearchParams(location.search).get('look');
        if (!v || !/^[12]{1,2}$/.test(v)) return null;
        return { man: v[0], woman: v[v.length - 1] };
    } catch (e) { return null; }
})();
// V43: la scelta del giocatore (pulsante BALLERINI, V27-V30) e' tolta; si cancella anche quella rimasta
// nella sessione aperta, cosi' vale subito l'aspetto scelto nell'amministrazione.
try { sessionStorage.removeItem('pizzica-look'); } catch (e) { /* privato */ }
if (LOOK_FROM_URL) { DANCE_LOOK.man = LOOK_FROM_URL.man; DANCE_LOOK.woman = LOOK_FROM_URL.woman; }
// V34: SCARPE di lui nell'aspetto 2: 'n' nere (valore di base) | 'w' bianche. Chiave SHOES della matrice
// ('sn' / 'sb' in dance-config.json, salvata dall'amministrazione) oppure, senza salvare, l'indirizzo ?shoes=w
// (?shoes=n = nere). L'indirizzo vince sulla matrice. Non conta per lei né per l'aspetto 1.
const DANCE_SHOES = { man: 'n' };
const SHOES_FROM_URL = (() => {
    try { const v = new URLSearchParams(location.search).get('shoes'); return /^[wn]$/.test(v) ? v : null; } catch (e) { return null; }
})();
if (SHOES_FROM_URL) DANCE_SHOES.man = SHOES_FROM_URL;
// V33: la corrispondenza aspetto 1 -> aspetto 2 sta in UN solo posto, looks.js (PIZZICA_LOOK), condiviso con
// admin.html: passi a tempo «…c» -> «…d», passi a–e (CMU) «m9b» -> «m9e» ecc.; senza versione 2 resta l'immagine 1.
// V34: quarto argomento = scarpe («…dw» / «…ew» per lui, aspetto 2, bianche; senza quella versione restano le nere).
function moveFile(m, role) {
    return PIZZICA_LOOK.file(m, DANCE_LOOK[role], currentTempo().tag, role === 'man' ? DANCE_SHOES.man : 'n');
}
function moveImg(role, key, turns) {
    return moveFile(moveOf(role, key, turns), role);
}
// V23: gli sprite del livello vengono chiesti in anticipo (durante il menu o l'intermezzo): al primo
// cambio di passo sono già in memoria, il passo parte sul battito senza attendere il download
function preloadDances() {
    const seen = new Set();
    const ask = src => { if (!seen.has(src)) { seen.add(src); const im = new Image(); im.src = src; } };
    ['man', 'woman'].forEach(role => DANCE_KEYS.forEach(k => {
        ask(moveImg(role, k));
        // V24: anche gli altri passi della famiglia (varietà)
        const fam = CONFIG.DANCE_VARIETY && DANCE_VARIANTS[role][DANCE_MAP[role][k]];
        if (fam) fam.forEach(id => { const m = MOVES[role].find(x => x.id === id); if (m) ask(moveFile(m, role)); });
    }));
}

// charge la matrice administree (racine du site, partagee par les versions)
function loadDanceConfig() {
    return fetch('/dance-config.json', { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then(c => {
            if (!c) return;
            ['man', 'woman'].forEach(role => DANCE_KEYS.forEach(k => {
                if (c[role] && c[role][k] && MOVES[role].some(m => m.id === c[role][k])) DANCE_MAP[role][k] = c[role][k];
            }));
            // V26: aspetto scelto nell'amministrazione (l'indirizzo ?look= ha la precedenza)
            if (!LOOK_FROM_URL) ['man', 'woman'].forEach(role => {
                const v = c[role] && c[role].LOOK;
                if (typeof v === 'string' && /^[mw][12]$/.test(v)) DANCE_LOOK[role] = v[1];
            });
            // V34: scarpe di lui ('sb' bianche / 'sn' nere), come LOOK; l'indirizzo ?shoes= ha la precedenza
            if (!SHOES_FROM_URL) { const s = c.man && c.man.SHOES; if (s === 'sb' || s === 'sn') DANCE_SHOES.man = s === 'sb' ? 'w' : 'n'; }
        })
        .catch(() => {});
}

// ============================================
// DEFINITION DES ETATS
// ============================================
const STATE = {
    A: 'ROTATION_FORWARD',
    B: 'ROTATION_BACKWARD',
    C: 'HUB_FAR',
    D: 'POSITION_CLOSE',      // V8: obsolete (plus jamais figes au centre), garde pour compat
    E: 'TRANSLATE_FORWARD',
    F: 'TRANSLATE_BACKWARD',
    // V8: mouvements de CROISEMENT au centre (remplacent la pause D)
    // V13: UN SEUL croisement possible - pirouettes alternees sur place, sans
    // echange de positions. La manoeuvre "on se croise, on tourne et on
    // repart de l'autre cote" (ancien etat H) est SUPPRIMEE, ainsi que les
    // sorties perpendiculaires P/Q: apres un croisement le retour en arriere
    // est OBLIGATOIRE (chacun repart d'ou il est venu).
    G: 'CROSS_SPIN_ALTERNATE',
    // V23: QUARTS de tour sur le cercle (horaire / antihoraire). Apres un quart
    // de tour les danseurs sont sur la ligne HORIZONTALE: le rapprochement (E)
    // et le retour (F) se font alors horizontalement.
    K: 'QUARTER_CW',
    L: 'QUARTER_CCW',
    // V22: TRE QUARTI di giro (270°), solo nei livelli difficili; stessa danza del mezzo giro
    M: 'THREE_QUARTER_CW',
    N: 'THREE_QUARTER_CCW'
};

// sens de rotation d'un etat circulaire (+1 horaire, -1 antihoraire, 0 sinon)
function spinDir(st) {
    if (st === STATE.A || st === STATE.K || st === STATE.M) return 1;
    if (st === STATE.B || st === STATE.L || st === STATE.N) return -1;
    return 0;
}
// V22: ampiezza in gradi e durata di un giro sul cerchio
function arcDegrees(st) { return (st === STATE.A || st === STATE.B) ? 180 : (st === STATE.M || st === STATE.N) ? 270 : 90; }
function arcDuration(st) { return (st === STATE.A || st === STATE.B) ? CONFIG.CIRCLE_DURATION : (st === STATE.M || st === STATE.N) ? CONFIG.THREE_QUARTER_DURATION : CONFIG.QUARTER_DURATION; }

// V8: etat de croisement (au centre, avec etoiles scintillantes)
function isCrossState(s) {
    return s === STATE.G;
}

// V28: REGOLA DI VALUTAZIONE — le ROTAZIONI SU SE STESSI (piroetta C, piroetta al centro D,
// piroette alternate dell'incrocio G) e i cambi di danza/stile NON contano: non sono movimenti da
// riconoscere, non distinguono due sequenze e non entrano nella numerazione dei movimenti.
// Contano solo i movimenti con spostamento: quarti, mezzi e tre quarti di giro sul cerchio,
// avanzata verso il centro e ritorno (in verticale o in orizzontale).
// Nota: nella grammatica (VALID_TRANSITIONS) C e G sono obbligatori dopo ogni movimento, quindi
// due sequenze diverse lo sono sempre per un movimento che conta; la regola resta esplicita qui
// perche' il confronto e la numerazione non dipendano da quel dettaglio della grammatica.
function isSelfRotation(s) {
    return s === STATE.C || s === STATE.D || s === STATE.G;
}
function scoredMoves(seq) {
    return (seq || []).filter(s => !isSelfRotation(s));
}
// numero d'ordine (1, 2, ...) del movimento che conta all'indice i della sequenza
function moveNumber(seq, index) {
    let n = 0;
    for (let i = 0; i <= index && i < seq.length; i++) if (!isSelfRotation(seq[i])) n++;
    return n;
}

// ============================================
// TRANSITIONS VALIDES
// V8: E mene toujours au croisement, jamais a une pause figee.
// ============================================
// V13: apres le croisement au centre (G), l'etat suivant est NECESSAIREMENT
// le retour en arriere (F): chaque danseur repart dans le sens oppose a celui
// de son arrivee, jamais tout droit et jamais en perpendiculaire.
const VALID_TRANSITIONS = {
    [STATE.C]: [STATE.E, STATE.A, STATE.B, STATE.K, STATE.L],
    [STATE.E]: [STATE.G],
    [STATE.G]: [STATE.F],
    [STATE.D]: [STATE.F],
    [STATE.F]: [STATE.C],
    // V22: a OGNI incrocio (cerchio+linea o linea+linea) la piroetta e' obbligatoria
    // prima del passo successivo: nessun movimento fuori dagli stati della macchina,
    // nessun "tempo morto". Dopo A/B/K/L viene sempre C (il pivot di transizione
    // A<->B non esiste piu'); al centro la piroetta e' il croisement G (E -> G -> F).
    [STATE.A]: [STATE.C],
    [STATE.B]: [STATE.C],
    [STATE.K]: [STATE.C],
    [STATE.L]: [STATE.C],
    [STATE.M]: [STATE.C],
    [STATE.N]: [STATE.C]
};

const STATE_DURATION = {
    [STATE.C]: CONFIG.PAUSE_DURATION,
    [STATE.D]: CONFIG.PAUSE_DURATION,
    [STATE.E]: CONFIG.MOVE_DURATION,
    [STATE.F]: CONFIG.MOVE_DURATION,
    [STATE.A]: CONFIG.CIRCLE_DURATION,
    [STATE.B]: CONFIG.CIRCLE_DURATION,
    [STATE.K]: CONFIG.QUARTER_DURATION,
    [STATE.L]: CONFIG.QUARTER_DURATION,
    [STATE.M]: CONFIG.THREE_QUARTER_DURATION,
    [STATE.N]: CONFIG.THREE_QUARTER_DURATION,
    [STATE.G]: CONFIG.CROSS_SPIN_DURATION * 2
};

// V43: SOSTA del livello in corso. La piroetta fra due movimenti (stato C) dura CONFIG.PAUSE_DURATION,
// moltiplicata per «pause» del livello (LEVELS) quando c'e'. Tutti i calcoli di durata passano da stateMs().
let PAUSE_MS = CONFIG.PAUSE_DURATION;
function setLevelPace(level) {
    const f = (LEVELS[level] && LEVELS[level].pause) || 1;
    PAUSE_MS = Math.round(CONFIG.PAUSE_DURATION * f);
}
function stateMs(st) { return (st === STATE.C || st === STATE.D) ? PAUSE_MS : STATE_DURATION[st]; }

// V13: la matrice suffit desormais (E -> G -> F force le retour en arriere,
// et un seul croisement d'affilee est possible). La fonction reste le point
// d'entree unique du generateur pour pouvoir y ajouter des regles.
// V22: i tre quarti di giro (M/N) entrano in gioco solo dai livelli difficili
let HARD_MOVES = false;
function allowedNextStates(sequence, currentState) {
    const base = VALID_TRANSITIONS[currentState];
    if (currentState === STATE.C && HARD_MOVES) return [...base, STATE.M, STATE.N];
    return base;
}

// V17: duree reelle d'une sequence telle que la jouera Couple.transitionTo
// (memes regles: C apres D/F = pause, pivot de transition a chaque inversion
// A<->B). Sert a la minuterie de la demo pour qu'elle tombe a zero
// EXACTEMENT quand les danseurs s'arretent.
function sequenceDurationMs(sequence) {
    let total = 0;
    let prev = STATE.C;
    for (const st of sequence) {
        let d = CONFIG.MOVE_DURATION;
        if (st === STATE.C) d = PAUSE_MS;   // piroette lente sur toute la duree de la pause
        else if (st === STATE.D) d = PAUSE_MS;
        else if (st === STATE.G) d = CONFIG.CROSS_SPIN_DURATION * 2;
        else if (spinDir(st) !== 0) {
            d = arcDuration(st);
            if (spinDir(prev) === -spinDir(st)) d += CONFIG.TURN_TRANSITION;
        }
        total += d;
        prev = st;
    }
    return total;
}

// ============================================
// GENERATEUR DE SEQUENCES
// ============================================
function generateRandomSequence(targetDurationMs) {
    let sequence = [STATE.C];
    let totalDuration = stateMs(STATE.C);
    let currentState = STATE.C;

    while (totalDuration < targetDurationMs) {
        const validNextStates = allowedNextStates(sequence, currentState);
        const nextState = validNextStates[Math.floor(Math.random() * validNextStates.length)];
        sequence.push(nextState);
        totalDuration += stateMs(nextState);
        currentState = nextState;
    }

    while (currentState !== STATE.C) {
        const validNextStates = allowedNextStates(sequence, currentState);
        if (validNextStates.includes(STATE.C)) {
            sequence.push(STATE.C);
            currentState = STATE.C;
        } else {
            const nextState = validNextStates[0];
            sequence.push(nextState);
            currentState = nextState;
        }
    }

    return sequence;
}

function generateSequenceForLevel(level) {
    setLevelPace(level);                        // V43: sosta del livello (Principiante IV e V: -25 %)
    HARD_MOVES = LEVELS[level].tiles >= 4;      // V22: Avanzato -> tre quarti di giro possibili
    const targetDuration = LEVELS[level].duration * 1000;
    // V23: on retire jusqu'a obtenir une sequence dont la duree REELLE ne depasse pas la cible de
    // plus de MAX_OVERSHOOT (sinon la plus proche): la duree croit vraiment d'un niveau au suivant.
    let best = null, bestOver = Infinity;
    for (let i = 0; i < 80; i++) {
        const seq = generateRandomSequence(targetDuration);
        const over = sequenceDurationMs(seq) - targetDuration;
        if (over <= CONFIG.MAX_OVERSHOOT) return seq;
        if (over < bestOver) { best = seq; bestOver = over; }
    }
    return best;
}

// ============================================
// CLASSE COUPLE
// ============================================
class Couple {
    constructor(container, id, isDemo = false, level = 1) {
        this.container = container;
        this.id = id;
        this.isDemo = isDemo;
        this.level = level; // V6 PRO: Pour flip effect niveau 3+

        // V8: timers internes (phases de croisement, emission d'etoiles)
        this.internalTimers = [];
        this.internalIntervals = [];

        // V7: geometrie PROPORTIONNELLE a la taille du carreau.
        // Les danseurs grandissent avec le carreau et restent toujours
        // englobes dedans.
        this.computeGeometry();

        this.currentState = STATE.C;
        this.wheelAngle = 0;
        this.radius = this.radiusFar;
        // V24: numero d'ordine delle figure (giri sul cerchio / avanzate) -> varietà dei passi
        this.danceTurns = { circle: -1, line: -1 };

        this.wheel = null;
        this.manWrapper = null;
        this.womanWrapper = null;

        this.createDOM();
        this.applyPosition(true);
    }

    // V24: le mouvement de danse depend de l'ETAT (matrice administrable)
    // V20: le changement de danse est un FONDU ENCHAINE (jamais de coupure brusque):
    // l'ancien mouvement reste affiche en fantome et s'estompe pendant que le
    // nouveau apparait. Identique dans les 4 tuiles (meme instant, meme duree).
    applyDance(key) {
        if (this.danceSwapTimer) { gClearTimeout(this.danceSwapTimer); this.danceSwapTimer = null; }
        const tempoMove = moveOf('man', key, this.danceTurns).tempo || moveOf('woman', key, this.danceTurns).tempo;
        const delay = tempoMove ? beatDelayMs() : 0;
        if (delay > 0) {
            // V21: si parte sul battito: il fondu comincia sul tempo successivo della musica
            this.danceSwapTimer = gSetTimeout(() => { this.danceSwapTimer = null; this.applyDanceNow(key); }, delay);
            return;
        }
        this.applyDanceNow(key);
    }

    applyDanceNow(key) {
        [['man', this.manWrapper], ['woman', this.womanWrapper]].forEach(([role, w]) => {
            if (!w) return;
            const img = w.querySelector('img.dancer:not(.dancer-ghost)');
            if (!img) return;
            const src = moveImg(role, key, this.danceTurns);
            if (img.getAttribute('src') === src) return;
            w.querySelectorAll('img.dancer-ghost').forEach(g => g.remove());
            const ghost = img.cloneNode(false);
            ghost.classList.add('dancer-ghost');
            ghost.alt = '';
            w.appendChild(ghost);
            img.classList.add('appearing');
            img.setAttribute('src', src);
            // deux frames plus tard: les deux opacites glissent en sens inverse
            requestAnimationFrame(() => requestAnimationFrame(() => {
                ghost.classList.add('fading');
                img.classList.remove('appearing');
            }));
            gSetTimeout(() => ghost.remove(), CONFIG.DANCE_FADE + 150);
        });
    }

    // cle de la matrice pour un etat, selon l'orientation courante de la roue
    danceKeyFor(state) {
        const horiz = ((Math.round(this.wheelAngle) % 180) + 180) % 180 === 90;
        if (state === STATE.E) return horiz ? 'E_H' : 'E_V';
        if (state === STATE.F) return horiz ? 'F_H' : 'F_V';
        if (state === STATE.C || state === STATE.D) return 'REST';
        if (state === STATE.A || state === STATE.M) return 'A';   // V22: i tre quarti ballano come il mezzo giro
        if (state === STATE.B || state === STATE.N) return 'B';
        if (state === STATE.K) return 'K';
        if (state === STATE.L) return 'L';
        if (state === STATE.G) return 'G';
        return 'REST';
    }

    computeGeometry() {
        const w = this.container.clientWidth || 200;
        const h = this.container.clientHeight || 200;
        const tileSize = Math.min(w, h) || 200;
        this.dancerSize = Math.round(tileSize * 0.22);

        // V13: cercle AGRANDI DE 25% (0.26 -> 0.325 du carreau) quand la
        // geometrie le permet. Les pieds sont sur le cercle et le corps monte
        // de dancerSize au-dessus: on borne donc le rayon pour que le danseur
        // reste entierement dans le cadre, en haut comme sur les cotes.
        const d = this.dancerSize;
        const margin = 3;
        const maxByHeight = h / 2 - d - margin;      // danseur en haut du cercle
        const maxByWidth = w / 2 - d / 2 - margin;   // danseur sur les cotes
        this.radiusFar = Math.max(
            tileSize * 0.12,
            Math.min(tileSize * 0.345, maxByHeight, maxByWidth)
        );
        // le petit cercle du croisement garde la meme proportion qu'avant
        this.radiusClose = this.radiusFar * 0.442;

        this.container.style.setProperty('--dancer-size', this.dancerSize + 'px');
        this.updateGuide();
    }

    // V8: guide dessine par le jeu lui-meme — cercle exterieur au rayon EXACT
    // de l'orbite des pieds, petit cercle du croisement, axes vertical et
    // horizontal. Les chaussures des danseurs (ancrees bas-centre) sont donc
    // toujours en contact avec le cercle ou les lignes.
    updateGuide() {
        const w = this.container.clientWidth || 200;
        const h = this.container.clientHeight || 200;
        const cx = w / 2;
        const cy = h / 2;
        const R = this.radiusFar;
        const r = this.radiusClose;

        let svg = this.container.querySelector(':scope > svg.guide-svg');
        if (!svg) {
            const NS = 'http://www.w3.org/2000/svg';
            svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('class', 'guide-svg');
            ['g-outer', 'g-inner'].forEach(cls => {
                const c = document.createElementNS(NS, 'circle');
                c.setAttribute('class', cls);
                svg.appendChild(c);
            });
            ['g-v', 'g-h'].forEach(cls => {
                const l = document.createElementNS(NS, 'line');
                l.setAttribute('class', cls);
                svg.appendChild(l);
            });
            this.container.insertBefore(svg, this.container.firstChild);
        }

        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        const set = (sel, attrs) => {
            const el = svg.querySelector(sel);
            for (const k in attrs) el.setAttribute(k, attrs[k]);
        };
        set('.g-outer', { cx, cy, r: R });
        set('.g-inner', { cx, cy, r });
        set('.g-v', { x1: cx, y1: cy - R, x2: cx, y2: cy + R });
        set('.g-h', { x1: cx - R, y1: cy, x2: cx + R, y2: cy });
        this.updateSpectators(w, h, cx, cy, R);
    }

    /**
     * V19: le public - des gens vus d'en haut qui applaudissent tout autour du
     * cercle, tournes vers le centre, melanges (6 variantes non synchronisees).
     * Places sur un anneau juste au-dela de la portee des danseurs; une place
     * n'est occupee que si elle tient entierement dans le carreau.
     */
    updateSpectators(w, h, cx, cy, R) {
        const d = this.dancerSize;
        const size = Math.max(14, Math.round(Math.min(w, h) * 0.105));
        const half = size * 0.72;                           // demi-diagonale (sprite tourne)
        // anneau elliptique: le plus large possible sans sortir du carreau,
        // mais jamais sur les danseurs (ils passent devant de toute facon)
        const minRing = R + d * 0.30 + size * 0.5;
        const want = R + d * 0.62 + size * 0.55;
        const rx = Math.max(minRing, Math.min(want + w * 0.08, w / 2 - half - 2));
        const ry = Math.max(minRing, Math.min(want + h * 0.08, h / 2 - half - 2));
        const n = 16;
        const existing = this.container.querySelectorAll(':scope > .spectator');
        const need = existing.length !== n;
        if (need) existing.forEach(e => e.remove());
        const wheel = this.container.querySelector(':scope > .couple-wheel');
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + 0.18 * Math.sin(i * 7.3);
            const x = cx + rx * Math.sin(a);
            const y = cy - ry * Math.cos(a);
            let el = need ? null : existing[i];
            if (!el) {
                el = document.createElement('img');
                el.className = 'spectator';
                el.src = `spect${(i * 5 + 1) % 6}.webp`;
                el.alt = '';
                if (wheel) this.container.insertBefore(el, wheel); else this.container.appendChild(el);
            }
            el.style.setProperty('--sp-size', size + 'px');
            el.style.left = x + 'px';
            el.style.top = y + 'px';
            el.style.transform = `rotate(${a * 180 / Math.PI + 180}deg)`;
            const fits = x - half >= 0 && x + half <= w && y - half >= 0 && y + half <= h;
            el.style.display = fits ? 'block' : 'none';
        }
        this.updateTorches(w, h, cx, cy, rx, ry, size);
    }

    /**
     * V20: flambeaux de feu poses a cote et DERRIERE le public, repartis de
     * facon heterogene (angles irreguliers, un peu au-dela de l'anneau).
     */
    updateTorches(w, h, cx, cy, rx, ry, spSize) {
        // moins de flambeaux, TOUS derriere le public et jamais colles a lui
        const slots = [1, 4, 7, 9, 12, 15];
        const n = 16;
        const tsize = Math.max(12, Math.round(spSize * 0.7));
        const existing = this.container.querySelectorAll(':scope > .torch');
        const need = existing.length !== slots.length;
        if (need) existing.forEach(e => e.remove());
        const wheel = this.container.querySelector(':scope > .couple-wheel');
        const spect = [...this.container.querySelectorAll(':scope > .spectator')]
            .filter(e => e.style.display !== 'none')
            .map(e => [parseFloat(e.style.left), parseFloat(e.style.top)]);
        const minDist = (spSize + tsize) * 0.5;      // jamais colle a un spectateur
        const fits = (x, y) => x - tsize * 0.6 >= 0 && x + tsize * 0.6 <= w && y - tsize * 1.15 >= 0 && y + tsize * 0.5 <= h
            && spect.every(([sx, sy]) => Math.hypot(sx - x, sy - y) >= minDist);
        slots.forEach((si, i) => {
            const a = ((si + 0.5) / n) * Math.PI * 2 + 0.10 * Math.sin(i * 3.1);
            let el = need ? null : existing[i];
            if (!el) {
                el = document.createElement('span');
                el.className = 'torch';
                el.style.animationDelay = (-i * 0.37) + 's';
                const fl = document.createElement('i');
                fl.className = 'flame';
                fl.style.animationDelay = (-i * 0.23) + 's';
                el.appendChild(fl);
                if (wheel) this.container.insertBefore(el, wheel); else this.container.appendChild(el);
            }
            let placed = false;
            for (const k of [1.30, 1.20, 1.10, 1.0]) {        // derriere si possible, sinon dans un creux de l'anneau
                const x = cx + rx * k * Math.sin(a);
                const y = cy - ry * k * Math.cos(a);
                if (fits(x, y)) {
                    el.style.left = x + 'px'; el.style.top = y + 'px'; placed = true; break;
                }
            }
            el.style.setProperty('--t-size', tsize + 'px');
            el.style.display = placed ? 'block' : 'none';
        });
    }

    // V7: re-mesurer apres resize/rotation d'ecran, sinon la geometrie
    // figee a la creation rogne les danseurs (les carreaux suivent le viewport)
    remeasure() {
        if (!this.wheel || !this.wheel.isConnected) return;
        // V23: un carreau cache mesure 0 x 0 -> on GARDE la geometrie (avant: repli sur 200 px,
        // et au retour les pieds n'etaient plus sur le cercle); il sera re-mesure a l'affichage
        if (!this.container.clientWidth || !this.container.clientHeight) return;
        this.computeGeometry();
        const closeStates = [STATE.D, STATE.E, STATE.G];
        this.radius = closeStates.includes(this.currentState)
            ? this.radiusClose : this.radiusFar;
        this.applyPosition(true);
    }

    createDOM() {
        this.wheel = document.createElement('div');
        this.wheel.className = 'couple-wheel';

        // V9: personnages selectionnes, chacun avec sa propre danse
        const manChar = getChar('man');
        const womanChar = getChar('woman');

        this.manWrapper = document.createElement('div');
        this.manWrapper.className = `dancer-wrapper man-wrapper char-${manChar.id}`;
        const manImg = document.createElement('img');
        manImg.src = moveImg('man', 'IDLE');         // V23: nasce col passo di attesa della matrice (prima: sempre il whirl)
        manImg.className = 'dancer';
        manImg.alt = manChar.name;
        this.manWrapper.appendChild(manImg);

        this.womanWrapper = document.createElement('div');
        this.womanWrapper.className = `dancer-wrapper woman-wrapper char-${womanChar.id}`;
        const womanImg = document.createElement('img');
        womanImg.src = moveImg('woman', 'IDLE');
        womanImg.className = 'dancer';
        womanImg.alt = womanChar.name;
        this.womanWrapper.appendChild(womanImg);

        this.wheel.appendChild(this.manWrapper);
        this.wheel.appendChild(this.womanWrapper);
        this.container.appendChild(this.wheel);
    }

    applyPosition(instant = false, durationMs = CONFIG.MOVE_DURATION) {
        const duration = instant ? '0ms' : `${durationMs}ms`;

        this.wheel.style.transitionDuration = duration;
        this.wheel.style.transform = `rotate(${this.wheelAngle}deg)`;

        const counterRotation = -this.wheelAngle;

        this.manWrapper.style.transitionDuration = duration;
        this.womanWrapper.style.transitionDuration = duration;

        this.manWrapper.style.transform =
            `rotate(180deg) translateY(${this.radius}px) rotate(${counterRotation - 180}deg)`;
        this.womanWrapper.style.transform =
            `rotate(0deg) translateY(${this.radius}px) rotate(${counterRotation}deg)`;
    }

    transitionTo(newState) {
        const prevState = this.currentState;
        this.currentState = newState;

        let duration = CONFIG.MOVE_DURATION;
        let moveMs = CONFIG.MOVE_DURATION;   // duree du deplacement CSS
        let deferred = false;                // position deja appliquee / differee

        // V24 (varietà): una nuova figura comincia -> passo successivo della famiglia
        if (spinDir(newState) !== 0) this.danceTurns.circle++;
        else if (newState === STATE.E) this.danceTurns.line++;

        // V6 PRO: Reset animation classes
        this.clearAnimationClasses();
        // V24: mouvement de danse de l'etat (avant tout changement d'angle)
        this.applyDance(this.danceKeyFor(newState));

        switch(newState) {
            case STATE.C:
                this.radius = this.radiusFar;
                // V10: la rotation magique dure TOUJOURS PAUSE_DURATION et
                // fait UN SEUL tour lent (voir setMagicSpin) — le joueur
                // compte sans ambiguite: 1 rotation = 1 unite de la matrice
                duration = PAUSE_MS;
                this.setMagicSpin(duration);
                this.startStars(this.manWrapper, duration, 2);
                this.startStars(this.womanWrapper, duration, 2);
                break;

            case STATE.D:
                this.radius = this.radiusClose;
                duration = PAUSE_MS;
                // V9: idem - rotation magique sur place (etat legacy)
                this.setMagicSpin(duration);
                this.startStars(this.manWrapper, duration, 2);
                this.startStars(this.womanWrapper, duration, 2);
                break;

            case STATE.E:
                this.radius = this.radiusClose;
                // V6 PRO: Animation translation - pas de danse
                this.setAnimationClass('translating');
                break;

            case STATE.F:
                this.radius = this.radiusFar;
                // V6 PRO: Animation translation - pas de danse
                this.setAnimationClass('translating');
                break;

            case STATE.A:
            case STATE.B:
            case STATE.K:
            case STATE.L:
            case STATE.M:
            case STATE.N: {
                const dir = spinDir(newState);
                const degrees = arcDegrees(newState);
                const arcMs = arcDuration(newState);
                const reversing = spinDir(prevState) === -dir;
                moveMs = arcMs;
                duration = arcMs;
                const go = () => {
                    this.wheelAngle += dir * degrees;
                    this.clearAnimationClasses();
                    this.applyDance(this.danceKeyFor(newState));
                    this.setSpinDuration(arcMs);
                    this.setAnimationClass('rotating');
                    // V15: trainee d'etoiles derriere les danseurs sur le cercle
                    this.startTrail(arcMs);
                    this.applyPosition(false, arcMs);
                };
                if (reversing) {
                    // V16: on ne repart pas brusquement en sens inverse - les
                    // danseurs s'arretent et font un pivot fluide de transition
                    // (rotation standard, SANS etoiles, hors sequence), puis
                    // seulement ensuite le demi-cercle retour.
                    duration += CONFIG.TURN_TRANSITION;
                    this.setSpinDuration(CONFIG.TURN_TRANSITION);
                    this.setAnimationClass('turn-settle');
                    this.applyDance('PIVOT');
                    const tGo = gSetTimeout(go, CONFIG.TURN_TRANSITION);
                    this.internalTimers.push(tGo);
                    deferred = true;
                } else {
                    go();
                    deferred = true;
                }
                break;
            }

            // V8: CROISEMENT - pirouettes alternees. L'homme tourne sur lui-meme
            // (etoiles), la femme attend, puis echange. Personne n'est fige.
            case STATE.G: {
                this.radius = this.radiusClose;
                duration = CONFIG.CROSS_SPIN_DURATION * 2;
                // V9: celui qui ne pirouette pas DANSE sur place (jambes qui
                // travaillent) - personne n'est jamais immobile
                this.manWrapper.classList.add('cross-spinning');
                this.womanWrapper.classList.add('dance-step');
                this.startStars(this.manWrapper, CONFIG.CROSS_SPIN_DURATION);
                const swap = gSetTimeout(() => {
                    this.manWrapper.classList.remove('cross-spinning');
                    this.manWrapper.classList.add('dance-step');
                    this.womanWrapper.classList.remove('dance-step');
                    this.womanWrapper.classList.add('cross-spinning');
                    this.startStars(this.womanWrapper, CONFIG.CROSS_SPIN_DURATION);
                }, CONFIG.CROSS_SPIN_DURATION);
                this.internalTimers.push(swap);
                break;
            }

        }

        if (!deferred) this.applyPosition(false, moveMs);
        return duration;
    }

    // V8: emission continue de petites etoiles scintillantes pendant une
    // rotation de croisement; elles s'estompent d'elles-memes (starPop)
    startStars(wrapper, totalMs, perBurst = 3) {
        if (!CONFIG.SHOW_STARS) return;     // V40: stelle tolte (owner, 16/12/2026)
        const spawn = () => {
            for (let i = 0; i < perBurst; i++) {
                const s = document.createElement('span');
                s.className = 'cross-star';
                s.textContent = '✦';
                s.style.left = (Math.random() * 85) + '%';
                s.style.top = (Math.random() * 85) + '%';
                s.style.setProperty('--sx', (Math.random() * 44 - 22) + 'px');
                s.style.setProperty('--sy', (-8 - Math.random() * 30) + 'px');
                s.style.animationDuration = (450 + Math.random() * 350) + 'ms';
                wrapper.appendChild(s);
                const rm = gSetTimeout(() => s.remove(), 900);
                this.internalTimers.push(rm);
            }
        };
        spawn();
        const iv = gSetInterval(spawn, 240);
        this.internalIntervals.push(iv);
        const stop = gSetTimeout(() => gClearInterval(iv), Math.max(0, totalMs - 150));
        this.internalTimers.push(stop);
    }

    /**
     * V15: pendant le tour du cercle, chaque danseur seme de petites etoiles
     * sur son passage. Les etoiles sont posees DANS le carreau (pas dans le
     * wrapper) pour rester en place et dessiner la trainee, puis s'estompent.
     */
    startTrail(totalMs) {
        if (!CONFIG.SHOW_STARS) return;     // V40: scia di stelle tolta
        const tile = this.container;
        const spawn = () => {
            const tr = tile.getBoundingClientRect();
            if (!tr.width) return;
            [this.manWrapper, this.womanWrapper].forEach(w => {
                const wr = w.getBoundingClientRect();
                const st = document.createElement('span');
                st.className = 'trail-star';
                st.textContent = '✦';
                st.style.left = (wr.left + wr.width / 2 - tr.left) + 'px';
                st.style.top = (wr.bottom - tr.top - wr.height * 0.15) + 'px';
                st.style.setProperty('--tsz', (0.55 + Math.random() * 0.6).toFixed(2));
                st.style.animationDuration = (760 + Math.random() * 320) + 'ms';
                tile.appendChild(st);
                const rm = gSetTimeout(() => st.remove(), 1150);
                this.internalTimers.push(rm);
            });
        };
        spawn();
        const iv = gSetInterval(spawn, 80);
        this.internalIntervals.push(iv);
        const stop = gSetTimeout(() => gClearInterval(iv), Math.max(0, totalMs - 60));
        this.internalTimers.push(stop);
    }

    clearInternalTimers() {
        this.internalTimers.forEach(t => gClearTimeout(t));
        this.internalIntervals.forEach(i => gClearInterval(i));
        this.internalTimers = [];
        this.internalIntervals = [];
        [this.manWrapper, this.womanWrapper].forEach(w => {
            if (w) w.querySelectorAll('.cross-star').forEach(s => s.remove());
        });
        // V15: enlever aussi les etoiles de trainee posees dans le carreau
        if (this.container) {
            this.container.querySelectorAll(':scope > .trail-star').forEach(s => s.remove());
        }
    }

    // V6 PRO: Methodes pour gerer les animations dynamiques
    clearAnimationClasses() {
        // V8: stopper aussi les phases de croisement et l'emission d'etoiles
        this.clearInternalTimers();
        const classes = ['dancing', 'rotating', 'translating', 'close', 'flip',
            'static-state', 'cross-spinning', 'magic-spinning', 'dance-step', 'turn-settle'];
        classes.forEach(cls => {
            this.manWrapper.classList.remove(cls);
            this.womanWrapper.classList.remove(cls);
        });
    }

    // V10: rotation magique = UN SEUL tour complet, tres lent, etale sur
    // toute la duree de l'etat. L'animation CSS lit --magic-dur et ne joue
    // qu'UNE iteration: impossible de confondre 1 rotation avec un cycle.
    setMagicSpin(durationMs) {
        [this.manWrapper, this.womanWrapper].forEach(w => {
            w.style.setProperty('--magic-dur', durationMs + 'ms');
        });
        this.setAnimationClass('magic-spinning');
    }

    // V10.1: cale la duree du tour sur soi sur celle du mouvement circulaire
    // (un quart/demi-tour sur le cercle = un tour complet sur soi)
    setSpinDuration(ms) {
        this.manWrapper.style.setProperty('--spin-dur', ms + 'ms');
        this.womanWrapper.style.setProperty('--spin-dur', ms + 'ms');
    }

    setAnimationClass(className) {
        this.manWrapper.classList.add(className);
        this.womanWrapper.classList.add(className);

        // V6 PRO: Ajouter effet FLIP a TOUS les niveaux pendant rotations
        if (className === 'rotating') {
            this.manWrapper.classList.add('flip');
            this.womanWrapper.classList.add('flip');
        }
    }

    reset() {
        this.currentState = STATE.C;
        this.wheelAngle = 0;
        this.radius = this.radiusFar;
        this.danceTurns = { circle: -1, line: -1 };
        this.applyPosition(true);
        // V6 PRO: Reset et activer animation de base
        this.clearAnimationClasses();
        this.setAnimationClass('dancing');
    }

    // V6 PRO: Arreter toutes les animations
    stopAnimations() {
        this.clearAnimationClasses();
    }
}

// ============================================
// CLASSE GAME
// ============================================
class PizzicaGame {
    constructor() {
        this.couples = [];
        this.demoCouple = null;
        this.previewCouple = null;
        this.correctTileId = -1;
        this.isGameActive = false;
        this.currentLevel = 1;
        this.currentSequence = [];
        this.currentAudio = null;
        this.isPlaying = false;

        // V6 PRO: Timeouts pour annuler les sequences en cours
        this.sequenceTimeouts = [];

        // Elements DOM
        this.homeScreen = null;
        this.gameScreen = null;
        this.demoPreview = null;
        this.danceFloor = null;
        this.demoOverlay = null;
        this.demoStage = null;
        this.countdown = null;
        this.result = null;
        this.statusText = null;
        this.levelDisplay = null;
        this.levelDisplayGame = null;
        this.musicInfo = null;
        this.demoLevelInfo = null;
        this.btnPlay = null;
        this.btnReplay = null;
        this.btnRestart = null;
        this.btnRetryDemo = null;
        this.btnNextLevel = null;
        this.progressBar = null;
        this.gameStatus = null;

        // V6 PRO: Timer countdown interval
        this.demoTimerInterval = null;
        this.demoTimer = null;

        this.init();
    }

    init() {
        // Ecrans
        this.homeScreen = document.getElementById('home-screen');
        this.gameScreen = document.getElementById('game-screen');
        this.demoPreview = document.getElementById('demo-preview');

        // Elements de jeu
        this.danceFloor = document.getElementById('dance-floor');
        this.demoOverlay = document.getElementById('demo-overlay');
        this.demoStage = document.getElementById('demo-stage');
        this.countdown = document.getElementById('countdown');
        this.goMessage = document.getElementById('go-message');
        this.eccoMessage = document.getElementById('ecco-message');
        this.result = document.getElementById('result');
        this.statusText = document.getElementById('status-text');
        this.levelDisplay = document.getElementById('level-display');
        this.levelDisplayGame = document.getElementById('level-display-game');
        this.musicInfo = document.getElementById('music-info');
        this.demoLevelInfo = document.getElementById('demo-level-info');
        this.btnPlay = document.getElementById('btn-play');
        this.btnReplay = document.getElementById('btn-replay');
        this.btnRestart = document.getElementById('btn-restart');
        this.btnRetryDemo = document.getElementById('btn-retry-demo');
        this.btnNextLevel = document.getElementById('btn-next-level');
        this.btnShowError = document.getElementById('btn-show-error');
        this.progressBar = document.getElementById('bar');
        this.gameStatus = document.getElementById('game-status');
        this.demoTimer = document.getElementById('demo-timer');

        // Comparison overlay elements
        this.comparisonOverlay = document.getElementById('comparison-overlay');
        this.comparisonDemo = document.getElementById('comparison-demo');
        this.comparisonUser = document.getElementById('comparison-user');
        this.comparisonMessage = document.getElementById('comparison-message');
        this.btnComparisonRetry = document.getElementById('btn-comparison-retry');
        this.btnComparisonReplay = document.getElementById('btn-comparison-replay');
        this.divergenceNotice = document.getElementById('divergence-notice');

        // Track user selection for error analysis
        this.userSelectedTileId = null;
        this.allSequences = null;
        this.divergenceData = null; // Store divergence info for replay

        // Event listeners
        // V22: il giocatore si presenta con il suo nome; il progresso e' salvato in DB
        // (Railway, la stessa base di marofai.site) e ripreso alla visita successiva.
        this.playerInput = document.getElementById('player-name');
        this.playerInfo = document.getElementById('player-info');
        this.playerName = ''; this.playerLogged = false;
        try { this.playerName = localStorage.getItem('pizzica-player') || ''; } catch (e) { this.playerName = ''; }
        this.playerInput.value = this.playerName;
        const syncPlay = () => { this.playerName = this.playerInput.value.replace(/\s+/g, ' ').trim(); this.btnPlay.disabled = this.playerName.length < 2; };
        this.playerInput.addEventListener('input', () => { this.playerLogged = false; syncPlay(); this.updateAdminUI(); this.showPlayerScore(); });
        // V43: nome confermato nel menu (Invio o uscita dal campo): login subito, cosi' si vede il punteggio
        this.playerInput.addEventListener('change', () => {
            if (this.introPage >= 0 || this.playerLogged || this.playerName.length < 2 || this.isAdminPlayer()) return;
            this.loginPlayer();
        });
        // V22: profilo di debug «hatem_admin»: scelta libera del livello e salto
        // del livello senza indovinare, per provare i livelli avanzati.
        this.adminPanel = document.getElementById('admin-panel');
        this.btnAdminSkip = document.getElementById('btn-admin-skip');
        const sel = document.getElementById('admin-level');
        Object.keys(LEVELS).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = `${k} — ${LEVELS[k].name} (${LEVELS[k].tiles} tessere, ${LEVELS[k].duration}s)`; sel.appendChild(o); });
        document.getElementById('btn-admin-go').addEventListener('click', () => {
            if (!this.isAdminPlayer()) return;
            this.currentLevel = Math.max(1, Math.min(CONFIG.MAX_LEVEL, parseInt(sel.value, 10) || 1));
            this.playerLogged = true; this.updateLevelDisplay();
            this.playerInfo.textContent = `Modalità admin: livello ${this.currentLevel} pronto (premi PLAY)`;
        });
        this.btnAdminSkip.addEventListener('click', () => this.adminSkip());
        this.updateAdminUI();
        this.playerInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !(this.introPage >= 0) && !this.btnPlay.disabled) this.beginPlay(); });
        syncPlay();
        this.btnPlay.addEventListener('click', () => this.beginPlay());
        // V22: musica di accoglienza (menu, tutorial, nome): parte al primo gesto
        // dell'utente (i browser bloccano l'audio automatico) e finisce quando inizia il livello.
        this.homeMusic = document.getElementById('audio-home');
        // I browser vietano il suono prima del primo gesto dell'utente: lo schermo
        // d'ingresso «START PIZZICA GAME» raccoglie quel gesto, la musica di accoglienza
        // parte all'istante e si entra nel menu (continua nel tutorial, finisce col livello).
        this.startScreen = document.getElementById('start-screen');
        document.getElementById('btn-start').addEventListener('click', () => {
            this.homeMusic.muted = false;
            this.playHomeMusic();
            this.startScreen.style.display = 'none';
            this.showIntro(false);
        });
        // V24: introduzione a pagine (un tocco = pagina successiva)
        this.intro = document.getElementById('intro');
        this.introPage = -1; this.introPages = []; this.introBusy = false; this.introShownAt = 0;
        this.introTimers = []; this.introCouple = null;
        this.intro.addEventListener('click', (e) => { if (!e.target.closest('#intro-name') && !e.target.closest('#intro-back')) this.nextIntro(); });
        document.getElementById('intro-ok').addEventListener('click', () => this.nextIntro(true));
        // V29: pagina precedente (bottone, o freccia sinistra / Backspace fuori dal campo del nome)
        document.getElementById('intro-back').addEventListener('click', (e) => { e.stopPropagation(); this.prevIntro(); });
        document.addEventListener('keydown', (e) => {
            if (this.introPage < 0 || (e.key !== 'ArrowLeft' && e.key !== 'Backspace') || e.target === this.playerInput) return;
            e.preventDefault(); this.prevIntro();
        });
        document.addEventListener('keydown', (e) => {
            if (this.introPage < 0 || (e.key !== 'Enter' && e.key !== ' ')) return;
            const onName = !!this.introPages[this.introPage].name;
            if (onName && e.key === ' ') return;            // lo spazio si scrive nello username
            e.preventDefault(); this.nextIntro(onName);
        });
        this.playerInput.addEventListener('input', () => { document.getElementById('intro-ok').disabled = this.playerName.length < 2; });
        document.getElementById('btn-rules').addEventListener('click', () => this.showIntro(true));
        // V43: dalle REGOLE aperte dal menu si torna al menu in ogni momento — V44: «SALTA TUTORIAL», anche
        // alla prima apertura (vedi skipIntro)
        this.introRulesOnly = false;
        document.getElementById('intro-menu').addEventListener('click', (e) => { e.stopPropagation(); this.skipIntro(); });
        // V43: PAUSA (pulsante in alto a sinistra durante il gioco)
        this.paused = false; this.pausedAudio = [];
        this.pauseOverlay = document.getElementById('pause-overlay');
        document.getElementById('btn-pause').addEventListener('click', () => this.pauseGame());
        document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
        document.getElementById('btn-quit').addEventListener('click', () => this.quitToMenu());
        // V44: classifica e nuova partita
        this.boardOverlay = document.getElementById('board-overlay');
        this.confirmOverlay = document.getElementById('confirm-overlay');
        this.btnBoard = document.getElementById('btn-board');
        this.btnNewGame = document.getElementById('btn-newgame');
        this.btnResultBoard = document.getElementById('btn-result-board');
        this.bestScore = 0; this.gamesDone = 0; this.boardUnlocked = false; this.lastSave = null; this.boardRun = null;
        this.fireworks = null; this.fadeTimer = null;
        this.booTried = false; this.booCtx = null; this.booBuffer = null; this.booSource = null;
        this.btnBoard.addEventListener('click', () => this.openBoard());
        this.btnResultBoard.addEventListener('click', () => this.openBoard());
        this.btnNewGame.addEventListener('click', () => this.askNewGame());
        document.getElementById('btn-board-close').addEventListener('click', () => this.closeBoard());
        document.getElementById('btn-board-retry').addEventListener('click', () => this.loadBoard());
        document.getElementById('btn-confirm-yes').addEventListener('click', () => this.confirmNewGame());
        document.getElementById('btn-confirm-no').addEventListener('click', () => this.closeConfirm());
        this.boardOverlay.addEventListener('click', (e) => { if (e.target === this.boardOverlay) this.closeBoard(); });
        this.confirmOverlay.addEventListener('click', (e) => { if (e.target === this.confirmOverlay) this.closeConfirm(); });
        // a gioco fermo nessuna scorciatoia del gioco agisce (Invio e Spazio restano ai due pulsanti); Esc = riprendi
        window.addEventListener('keydown', (e) => {
            // V44: lo stesso per la classifica e per la conferma della nuova partita (Esc = chiudi)
            const modal = this.confirmOverlay.style.display !== 'none' ? 'confirm' : (this.boardOverlay.style.display !== 'none' ? 'board' : '');
            if (modal) {
                e.stopPropagation();
                if (e.key === 'Escape') { e.preventDefault(); if (modal === 'confirm') this.closeConfirm(); else this.closeBoard(); }
                return;
            }
            if (!this.paused) return;
            e.stopPropagation();
            if (e.key === 'Escape') { e.preventDefault(); this.resumeGame(); }
        }, true);
        // V23: quand l'application passe a l'arriere-plan la musique se met en pause (avant, elle
        // continuait de jouer telephone verrouille) et reprend au retour
        this.pausedByHide = [];
        document.addEventListener('visibilitychange', () => this.onVisibilityChange());
        // V23: intermezzo entre deux niveaux (un toucher, Entree ou Espace pour passer)
        this.interlude = document.getElementById('interlude');
        this.interludeTimer = null; this.interludeDone = null; this.interludeMs = 0; this.interludeShownAt = 0;
        this.countdownIntervals = [];
        if (this.interlude) {
            this.interlude.addEventListener('click', () => this.skipInterlude());
            document.addEventListener('keydown', (e) => {
                if (this.interludeDone && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); this.skipInterlude(); }
            });
        }
        // V22: tutorial con la sola ballerina
        this.tutorialScreen = document.getElementById('tutorial-screen');
        this.tutorialPage = 0; this.tutorialCouple = null; this.tutorialOpen = false;
        document.getElementById('btn-tutorial').addEventListener('click', () => this.openTutorial(0));
        document.getElementById('tut-prev').addEventListener('click', () => this.openTutorial(this.tutorialPage - 1));
        document.getElementById('tut-next').addEventListener('click', () => this.openTutorial(this.tutorialPage + 1));
        document.getElementById('tut-close').addEventListener('click', () => this.closeTutorial());
        this.btnReplay.addEventListener('click', () => this.replayDemo());
        // V28: rivedere la sequenza modello dallo schermo della scelta, senza rispondere
        this.btnReview = document.getElementById('btn-review');
        this.btnReviewBack = document.getElementById('btn-review-back');
        this.reviewing = false;
        if (this.btnReview) this.btnReview.addEventListener('click', () => this.openReview());
        if (this.btnReviewBack) this.btnReviewBack.addEventListener('click', () => this.closeReview());
        // V44: «RICOMINCIA» dopo una vittoria chiede conferma (si lascia il livello raggiunto); dopo
        // l'ultimo livello («GIOCA ANCORA») non c'e' niente da perdere
        this.btnRestart.addEventListener('click', () => { if (this.result.className === 'complete') this.restartGame(); else this.askNewGame(); });
        this.btnRetryDemo.addEventListener('click', () => this.retryWithDemo());
        this.btnNextLevel.addEventListener('click', () => this.nextLevel());
        this.btnShowError.addEventListener('click', () => this.showErrorComparison());
        this.btnComparisonRetry.addEventListener('click', () => this.closeComparisonAndRetry());
        this.btnComparisonReplay.addEventListener('click', () => this.replayDivergence());

        // Initialisation
        this.updateLevelDisplay();
        this.createPreviewCouple();

        // V7: re-mesurer la geometrie de tous les couples vivants
        // apres resize / rotation d'ecran (debounce 150ms)
        let resizeTimer = null;
        const onViewportChange = () => {
            window.clearTimeout(resizeTimer);       // timer del browser: lo schermo puo' girare anche in pausa
            resizeTimer = window.setTimeout(() => this.remeasureAllCouples(), 150);
        };
        window.addEventListener('resize', onViewportChange);
        window.addEventListener('orientationchange', onViewportChange);

        // V24: matrice des mouvements administree (racine du site)
        loadDanceConfig().then(() => {
            if (this.previewCouple) this.previewCouple.applyDance('IDLE'); preloadDances();
        });
    }

    remeasureAllCouples() {
        const all = [
            this.previewCouple,
            this.demoCouple,
            this.comparisonDemoCouple,
            this.comparisonUserCouple,
            this.tutorialCouple,          // V23: il manquait (carreau du tutoriel fige apres une rotation d'ecran)
            this.introCouple,             // V28: animazione dell'introduzione
            ...this.couples
        ];
        all.forEach(c => { if (c) c.remeasure(); });
    }

    // ========================================
    // GESTION DES PROJECTEURS
    // ========================================
    activateSpotlights() {
        document.querySelectorAll('.spotlight').forEach(s => s.classList.add('active'));
    }

    deactivateSpotlights() {
        document.querySelectorAll('.spotlight').forEach(s => s.classList.remove('active'));
    }

    // ========================================
    // V6 PRO: GESTION TIMER DEMO
    // ========================================
    startDemoTimer(durationMs) {
        // V17: minuterie calee sur l'horloge reelle -> zero pile a la fin
        if (this.demoTimerInterval) {
            gClearInterval(this.demoTimerInterval);
        }
        const end = gNow() + durationMs;
        const tick = () => {
            const left = Math.max(0, Math.ceil((end - gNow()) / 1000));
            if (String(left) !== this.demoTimer.textContent) {
                this.demoTimer.textContent = left;
                this.demoTimer.classList.remove('pop'); void this.demoTimer.offsetWidth; this.demoTimer.classList.add('pop');
            }
            if (left <= 0) {
                gClearInterval(this.demoTimerInterval);
                this.demoTimerInterval = null;
            }
        };
        tick();
        this.demoTimerInterval = gSetInterval(tick, 200);
    }

    // V22: ogni cifra del conto alla rovescia «scoppia» (giallo, zoom + dissolvenza): mai statico
    setCountdownNumber(n) {
        const el = this.countdown;
        el.textContent = n;
        el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }

    stopDemoTimer() {
        if (this.demoTimerInterval) {
            gClearInterval(this.demoTimerInterval);
            this.demoTimerInterval = null;
        }
        // V17: la sequence est finie -> le compte a rebours affiche 0, pile
        if (this.demoTimer) this.demoTimer.textContent = '0';
    }

    // ========================================
    // GESTION AUDIO
    // ========================================
    getAudioForLevel(level) {
        const levelConfig = LEVELS[level];
        return document.getElementById(levelConfig.audioId);
    }

    // V23: lecture « sure » — rien ne demarre tant que la page est cachee (on s'en souvient pour
    // le retour), et ce que le jeu arrete lui-meme ne repartira pas au retour.
    safePlay(audio, onBlocked) {
        if (!audio) return;
        if (document.hidden) { if (!this.pausedByHide.includes(audio)) this.pausedByHide.push(audio); return; }
        const p = audio.play();
        if (p && p.catch) p.catch(() => { if (onBlocked) onBlocked(); });
    }

    forgetHidden(audio) {
        this.pausedByHide = this.pausedByHide.filter(a => a !== audio);
    }

    onVisibilityChange() {
        if (document.hidden) {
            this.stopBoo();                     // V44
            document.querySelectorAll('audio').forEach(a => {
                if (!a.paused) { a.pause(); if (!this.pausedByHide.includes(a)) this.pausedByHide.push(a); }
            });
            // l'intermezzo attend le retour du joueur (il ne lance pas la demo dans son dos)
            if (this.interludeDone && this.interludeTimer) { gClearTimeout(this.interludeTimer); this.interludeTimer = null; }
            return;
        }
        const back = this.pausedByHide; this.pausedByHide = [];
        // V43: a gioco in pausa niente riparte da solo (lo fara' RIPRENDI)
        if (this.paused) { back.forEach(a => { if (!this.pausedAudio.includes(a)) this.pausedAudio.push(a); }); return; }
        back.forEach(a => this.safePlay(a));
        if (this.interludeDone && !this.interludeTimer) this.armInterlude();
        // la musique d'accueil ne (re)part que sur le menu ou dans le tutoriel
        const onMenu = this.tutorialOpen || this.homeScreen.style.display !== 'none';
        if (this.startScreen.style.display === 'none' && onMenu && !back.length) this.playHomeMusic();
    }

    playHomeMusic() {
        if (!this.homeMusic || this.isPlaying || this.gameScreen.style.display === 'flex') return;
        if (!this.homeMusic.paused) return;
        this.homeMusic.volume = 0.8;
        this.safePlay(this.homeMusic);          // prima del primo gesto: si riprova al tocco
    }

    stopHomeMusic() {
        if (!this.homeMusic) return;
        this.forgetHidden(this.homeMusic);
        if (!this.homeMusic.paused) { this.homeMusic.pause(); this.homeMusic.currentTime = 0; }
    }

    stopAllAudio() {
        // V22: 5 pistes a rotazione per i 15 livelli
        document.querySelectorAll('audio[id^="audio-level-"]').forEach(audio => {
            this.forgetHidden(audio);
            audio.pause();
            audio.currentTime = 0;
        });
        this.resetMusicVolume();       // V44: la prossima musica riparte a volume pieno
        this.stopBoo();
    }

    // V44: la musica non si ferma piu' di colpo: scende di volume, in mezzo secondo (scelta: 70 %,
    // risultato: 50 %). Dove il volume di una pagina non si puo' cambiare (iPhone) continua com'era.
    fadeMusic(target, ms = 500) {
        const a = this.currentAudio; if (!a) return;
        if (this.fadeTimer) { gClearInterval(this.fadeTimer); this.fadeTimer = null; }
        const from = a.volume, steps = Math.max(1, Math.round(ms / 50));
        let i = 0;
        this.fadeTimer = gSetInterval(() => {
            i++;
            try { a.volume = Math.max(0, Math.min(1, from + (target - from) * (i / steps))); } catch (e) { /* volume fisso */ }
            if (i >= steps) { gClearInterval(this.fadeTimer); this.fadeTimer = null; }
        }, 50);
    }

    resetMusicVolume() {
        if (this.fadeTimer) { gClearInterval(this.fadeTimer); this.fadeTimer = null; }
        document.querySelectorAll('audio[id^="audio-level-"]').forEach(a => { try { a.volume = MUSIC_VOL.full; } catch (e) { /* volume fisso */ } });
    }

    // V44: il pubblico fischia la risposta sbagliata (registrazione libera, vedi docs/CREDITI.md).
    // Deve partire nell'istante del tocco: un elemento <audio> rimasto fermo per piu' di qualche secondo
    // riparte in ritardo (il browser lo mette a riposo), quindi il file e' decodificato una volta sola in
    // memoria (Web Audio) al primo PLAY. Se il browser non lo permette resta l'elemento <audio>.
    prepareBoo() {
        if (this.booTried) return;
        this.booTried = true;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC || !window.fetch) return;
        let ctx;
        try { ctx = new AC(); } catch (e) { return; }
        fetch('buu-pubblico.mp3')
            .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
            .then(data => new Promise((done, fail) => { const pr = ctx.decodeAudioData(data, done, fail); if (pr && pr.catch) pr.catch(fail); }))
            .then(buf => { this.booCtx = ctx; this.booBuffer = buf; })
            .catch(() => { try { ctx.close(); } catch (e) { /* niente */ } });
    }

    playBoo() {
        this.stopBoo();
        if (document.hidden) return;
        const ctx = this.booCtx, buf = this.booBuffer;
        if (ctx && buf) {
            try {
                if (ctx.state === 'suspended') ctx.resume();
                const src = ctx.createBufferSource(), gain = ctx.createGain();
                src.buffer = buf; gain.gain.value = 0.9;
                src.connect(gain); gain.connect(ctx.destination);
                src.onended = () => { if (this.booSource === src) this.booSource = null; };
                src.start();
                this.booSource = src;
                return;
            } catch (e) { this.booSource = null; }      // si ripiega sull'elemento <audio>
        }
        const a = document.getElementById('audio-boo'); if (!a) return;
        try { a.currentTime = 0; a.volume = 0.9; } catch (e) { /* non ancora caricato */ }
        this.safePlay(a);
    }

    // i fischi durano tre secondi: una pausa, un'uscita dalla pagina o un nuovo modello li tagliano
    stopBoo() {
        if (this.booSource) { const s = this.booSource; this.booSource = null; try { s.stop(); } catch (e) { /* gia' finito */ } }
        const a = document.getElementById('audio-boo'); if (!a) return;
        this.forgetHidden(a);
        if (!a.paused) a.pause();
    }

    playLevelMusic() {
        this.stopHomeMusic();          // V22: la musica di accoglienza finisce quando inizia il livello
        this.stopAllAudio();
        this.currentAudio = this.getAudioForLevel(this.currentLevel);
        if (this.currentAudio) {
            this.currentAudio.preload = 'auto';
            this.currentAudio.currentTime = 0;
            this.safePlay(this.currentAudio, () => console.log('Audio blocked'));
        }
        this.preloadLevelMusic(this.currentLevel + 1);
    }

    // V28: le musiche dei livelli 2-5 erano in preload="none": la prima volta che servivano (il
    // livello 2 per primo) il telefono scaricava il file (12 Mo a 320 kbit/s per il livello 2) e la
    // musica partiva solo dopo 2-3 s di silenzio. Ora la musica del livello successivo si carica
    // mentre si gioca quello in corso (e quella del livello ripreso, al login).
    preloadLevelMusic(level) {
        if (!LEVELS[level]) return;
        const a = this.getAudioForLevel(level);
        if (!a || a.preload === 'auto') return;
        a.preload = 'auto';
        try { a.load(); } catch (e) { /* niente */ }
    }

    pauseMusic() {
        if (this.currentAudio) {
            this.forgetHidden(this.currentAudio);
            this.currentAudio.pause();
        }
    }

    // ========================================
    // AFFICHAGE
    // ========================================
    updateScoreDisplay() {             // V39: «Score : 3,75» in alto a sinistra, solo durante il gioco
        const el = document.getElementById('score-display'); if (!el) return;
        el.textContent = 'Score : ' + fmtScore(this.score || 0);
    }

    updateLevelDisplay() {
        const levelInfo = LEVELS[this.currentLevel];
        const levelText = `LIVELLO ${this.currentLevel} - ${levelInfo.name.toUpperCase()}`;
        this.levelDisplay.textContent = levelText;
        if (this.levelDisplayGame) {
            this.levelDisplayGame.textContent = levelText;
        }
        this.musicInfo.textContent = `${levelInfo.music}`;
        this.demoLevelInfo.textContent = `Livello ${this.currentLevel} - Durata: ${levelInfo.duration}s`;   // V39: senza «N coppie»
        this.updateScoreDisplay();
    }

    // V43: il punteggio del giocatore si vede appena il nome e' confermato: nella pagina che segue lo
    // username e, in piccolo, in alto a sinistra nel menu (body.has-player), come poi durante il gioco.
    showPlayerScore() {
        this.updateMenuExtras();                  // V44
        document.body.classList.toggle('has-player', !!this.playerLogged);
        this.updateScoreDisplay();
        const el = document.getElementById('intro-score');
        if (el) el.textContent = this.playerLogged
            ? `${this.playerName} · Livello ${this.currentLevel} · Score : ${fmtScore(this.score || 0)}`
            : '…';
    }

    // ========================================
    // V43: PAUSA
    // Il pulsante in alto a sinistra ferma davvero il gioco: timer (GameClock), animazioni e musica.
    // RIPRENDI riparte dal punto esatto; TORNA AL MENU lascia la partita (livello e punteggio restano).
    // ========================================
    pauseGame() {
        if (this.paused || !document.body.classList.contains('in-game')) return;
        this.paused = true;
        this.stopBoo();                         // V44
        this.pausedAudio = [];
        document.querySelectorAll('audio').forEach(a => { if (!a.paused) { a.pause(); this.pausedAudio.push(a); } });
        GameClock.pause();
        this.pauseOverlay.style.display = 'flex';
        document.getElementById('btn-resume').focus();
    }

    resumeGame() {
        if (!this.paused) return;
        this.paused = false;
        this.pauseOverlay.style.display = 'none';
        GameClock.resume();
        const back = this.pausedAudio; this.pausedAudio = [];
        back.forEach(a => this.safePlay(a));
        // un intermezzo fermato da un passaggio in secondo piano riparte qui
        if (this.interludeDone && !this.interludeTimer) this.armInterlude();
    }

    quitToMenu() {
        if (!this.paused) return;
        this.paused = false;
        this.pausedAudio = [];
        this.pauseOverlay.style.display = 'none';
        // un livello appena superato conta come fatto (il progresso e' gia' salvato): si riparte dal successivo
        const shown = this.result.style.display === 'block' ? this.result.className : '';
        GameClock.resume();              // i timer ripartono... e quelli della partita sono annullati qui sotto, subito
        this.cancelAllSequences();
        if (this.demoTimerInterval) { gClearInterval(this.demoTimerInterval); this.demoTimerInterval = null; }
        // intermezzo
        if (this.interludeTimer) gClearTimeout(this.interludeTimer);
        this.interludeTimer = null; this.interludeDone = null;
        if (this.interlude) this.interlude.style.display = 'none';
        document.getElementById('interlude-dancers').innerHTML = '';
        // revisione della sequenza
        this.reviewing = false;
        this.demoOverlay.classList.remove('reviewing');
        this.btnReplay.style.display = ''; this.btnReplay.disabled = false;
        if (this.btnReviewBack) this.btnReviewBack.style.display = 'none';
        if (this.btnReview) this.btnReview.style.display = 'none';
        // confronto dell'errore
        this.comparisonOverlay.style.display = 'none';
        if (this.divergenceNotice) this.divergenceNotice.style.display = 'none';
        if (this.comparisonDemoCouple) { this.comparisonDemoCouple.stopAnimations(); this.comparisonDemoCouple = null; }
        if (this.comparisonUserCouple) { this.comparisonUserCouple.stopAnimations(); this.comparisonUserCouple = null; }
        this.comparisonDemo.innerHTML = ''; this.comparisonUser.innerHTML = '';
        // fuochi d'artificio, messaggi, risultato
        this.stopFireworks(); this.stopBoo();
        this.goMessage.style.display = 'none'; this.eccoMessage.style.display = 'none';
        this.demoOverlay.style.display = 'none';
        this.result.style.display = 'none';
        this.btnNextLevel.style.display = 'none'; this.btnRetryDemo.style.display = 'none';
        this.btnAdminSkip.style.display = 'none';
        if (this.gameStatus) this.gameStatus.textContent = '';
        this.musicPrimed = false; this.adminSkipping = false;
        this.stopAllAudio();
        this.deactivateSpotlights();
        if (shown === 'complete') { this.restartGame(); return; }     // tutti i livelli finiti: come «GIOCA ANCORA»
        if (shown === 'win') this.currentLevel = Math.min(CONFIG.MAX_LEVEL, this.currentLevel + 1);
        this.gameScreen.style.display = 'none';
        this.homeScreen.style.display = 'flex';
        document.body.classList.remove('in-game');
        this.updateLevelDisplay();
        this.resetGameState();
        this.remeasureAllCouples();
        this.playHomeMusic();
        this.showPlayerScore();
    }

    // V43: chiude le REGOLE aperte dal menu (pulsante «TORNA AL MENU», sempre visibile)
    closeIntro() {
        if (this.introPage < 0) return;
        this.stopIntroAnim();
        this.introPage = -1; this.introBusy = false;
        this.intro.style.display = 'none';
        const box = document.getElementById('intro-box');
        box.classList.remove('out'); box.classList.remove('in');
        // il campo dello username, se era «prestato» all'introduzione, torna nel menu
        const pb = document.getElementById('player-box');
        if (this.playerInput.parentNode !== pb) pb.insertBefore(this.playerInput, this.playerInfo);
    }

    // V44: «SALTA TUTORIAL» (in basso a destra del riquadro). Dalle REGOLE aperte dal menu: ritorno al menu.
    // Alla prima apertura salta le pagine delle regole: chi ha gia' uno username arriva subito al menu (col
    // suo livello e il suo punteggio), gli altri alla pagina dove lo si scrive, perche' serve per giocare.
    skipIntro() {
        if (this.introPage < 0) return;
        const known = this.playerName.length >= 2;
        const namePage = this.introPages.findIndex(p => p.name);
        if (this.introRulesOnly || known || namePage < 0) {
            this.closeIntro();
            if (known && !this.playerLogged && !this.isAdminPlayer()) this.loginPlayer();
            this.updateAdminUI();
            return;
        }
        if (this.introBusy) { gSetTimeout(() => this.skipIntro(), 280); return; }     // cambio di pagina in corso
        if (this.introPage >= namePage) return;
        this.stopIntroAnim();
        this.introPage = namePage;
        this.renderIntro();
    }

    createPreviewCouple() {
        // Couple en position initiale sur l'ecran d'accueil
        const existingWheel = this.demoPreview.querySelector('.couple-wheel');
        if (existingWheel) existingWheel.remove();

        this.previewCouple = new Couple(this.demoPreview, 'preview', true, this.currentLevel);
        // V9: le preview danse tout de suite - c'est ici qu'on voit la danse
        // propre au personnage selectionne
        this.previewCouple.setAnimationClass('dancing');
    }

    createDanceFloor() {
        this.danceFloor.innerHTML = '';
        this.couples = [];

        // V10: 2 carreaux (Principiante), 3 (Intermedio) ou 4 (Avanzato).
        // La classe tiles-N pilote la grille CSS.
        const tileCount = tilesForLevel(this.currentLevel);
        this.danceFloor.classList.remove('tiles-2', 'tiles-3', 'tiles-4');
        this.danceFloor.classList.add(`tiles-${tileCount}`);

        for (let i = 0; i < tileCount; i++) {
            const tile = document.createElement('div');
            tile.className = 'tile';
            tile.id = `tile-${i}`;
            tile.dataset.index = i;
            tile.addEventListener('click', () => this.handleTileClick(i));

            this.danceFloor.appendChild(tile);

            // V6 PRO: Passer le niveau pour flip effect
            const couple = new Couple(tile, i, false, this.currentLevel);
            this.couples.push(couple);
        }
    }

    createDemoCouple() {
        const existingWheel = this.demoStage.querySelector('.couple-wheel');
        if (existingWheel) existingWheel.remove();

        this.demoCouple = new Couple(this.demoStage, 'demo', true, this.currentLevel);
    }

    // ========================================
    // PHASE DEMONSTRATION
    // ========================================
    // ============================================
    // V22: TUTORIAL - una sola ballerina, quattro pagine (frecce in basso)
    // ============================================
    openTutorial(page) {
        setLevelPace(0);                 // V43: nel tutorial la sosta e' sempre quella di base
        const pages = TUTORIAL_PAGES;
        this.tutorialPage = ((page % pages.length) + pages.length) % pages.length;
        this.cancelAllSequences();
        this.stopAllAudio();
        this.homeScreen.style.display = 'none';
        this.gameScreen.style.display = 'none';
        this.tutorialScreen.style.display = 'flex';
        this.tutorialOpen = true;
        const p = pages[this.tutorialPage];
        document.getElementById('tutorial-title').textContent = p.title;
        document.getElementById('tutorial-text').innerHTML = p.text;
        document.getElementById('tut-page').textContent = `${this.tutorialPage + 1} / ${pages.length}`;
        const stage = document.getElementById('tutorial-stage');
        stage.innerHTML = '';
        this.tutorialCouple = new Couple(stage, 'tutorial', true, 1);
        // solo la ballerina
        this.tutorialCouple.manWrapper.style.display = 'none';
        this.tutorialCouple.applyDance('IDLE');
        // V23: aux tours suivants la piroetta d'ouverture n'est pas rejouee (la sequence finit deja
        // par une piroetta: deux de suite contredisaient la regle « une sola piroetta »)
        let firstRound = true;
        const loop = () => {
            if (!this.tutorialOpen) return;
            const s = p.sequence;
            const seq = (!firstRound && s.length > 3 && s[0] === STATE.C && s[s.length - 1] === STATE.C) ? s.slice(1) : s;
            firstRound = false;
            this.runSequence(this.tutorialCouple, seq, 0, () => {
                const t = gSetTimeout(loop, 400); this.sequenceTimeouts.push(t);
            });
        };
        const t0 = gSetTimeout(loop, 600); this.sequenceTimeouts.push(t0);
    }

    closeTutorial() {
        this.tutorialOpen = false;
        this.cancelAllSequences();
        document.getElementById('tutorial-stage').innerHTML = '';
        this.tutorialCouple = null;
        this.tutorialScreen.style.display = 'none';
        this.homeScreen.style.display = 'flex';
        document.body.classList.remove('in-game');   // V39
        this.remeasureAllCouples();      // V23: si l'ecran a tourne pendant le tutoriel, le carreau du menu se recale
    }

    // V22: il solo nome «hatem_admin» attiva la modalita' di debug (scelta owner: semplice)
    isAdminPlayer() {
        return this.playerName.toLowerCase() === 'hatem_admin';
    }

    updateAdminUI() {
        const admin = this.isAdminPlayer();
        this.adminPanel.style.display = admin ? 'flex' : 'none';
        if (!admin) this.btnAdminSkip.style.display = 'none';
    }

    // salto del livello (solo admin): dalla demo o dalle tessere, direttamente alla vittoria
    adminSkip() {
        if (!this.isAdminPlayer() || !this.isPlaying) return;
        this.cancelAllSequences();       // V23: arrete aussi le compte a rebours en cours (sinon l'ancienne chaine continuait)
        this.stopDemoTimer();
        this.deactivateSpotlights();
        if (this.gameScreen.style.display !== 'flex') {
            this.demoOverlay.style.display = 'none';
            this.homeScreen.style.display = 'none';
            this.gameScreen.style.display = 'flex';
            this.countdown.style.display = 'none';
            this.createDanceFloor();
        }
        this.correctTileId = 0;
        this.isGameActive = true;
        this.adminSkipping = true;          // V39: il salto admin non dà punti
        this.handleTileClick(0);
    }

    // ========================================
    // V24: INTRODUZIONE a pagine
    // rulesOnly = riletta dal menu (bottone REGOLE): solo le regole, senza le pagine dello username
    // ========================================
    showIntro(rulesOnly) {
        setLevelPace(0);                 // V43: le animazioni delle regole hanno sempre la sosta di base
        this.introRulesOnly = !!rulesOnly;      // V44
        this.introPages = INTRO_PAGES.filter(p => !rulesOnly || !p.account);
        this.introPage = 0; this.introBusy = false;
        const dots = document.getElementById('intro-dots');
        dots.innerHTML = this.introPages.map(() => '<span></span>').join('');
        this.intro.style.display = 'flex';
        this.renderIntro();
    }

    renderIntro() {
        const p = this.introPages[this.introPage];
        const box = document.getElementById('intro-box');
        const icon = document.getElementById('intro-icon');
        icon.textContent = p.icon; icon.className = p.warn ? 'warn' : '';
        document.getElementById('intro-text').innerHTML = p.html;
        // V43: nella pagina che segue lo username, il punteggio del giocatore appena riconosciuto
        const sc = document.getElementById('intro-score');
        if (sc) { sc.style.display = (p.score && !this.isAdminPlayer()) ? 'block' : 'none'; if (p.score) this.showPlayerScore(); }
        const nameBox = document.getElementById('intro-name');
        nameBox.style.display = p.name ? 'flex' : 'none';
        document.getElementById('intro-hint').style.visibility = p.name ? 'hidden' : 'visible';
        this.intro.style.cursor = p.name ? 'default' : 'pointer';
        if (p.name) {       // il vero campo dello username viene «prestato» a questa pagina
            document.getElementById('intro-name-slot').appendChild(this.playerInput);
            document.getElementById('intro-ok').disabled = this.playerName.length < 2;
        }
        document.querySelectorAll('#intro-dots span').forEach((d, i) => d.classList.toggle('on', i === this.introPage));
        document.getElementById('intro-back').style.visibility = this.introPage > 0 ? 'visible' : 'hidden';
        // V44: «SALTA TUTORIAL» su tutte le pagine delle regole; nelle due pagine dello username non serve
        document.getElementById('intro-menu').style.display = (this.introRulesOnly || !p.account) ? '' : 'none';
        this.startIntroAnim(p.anim);
        box.classList.remove('out'); box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
        this.introShownAt = gNow();
    }

    // V29: torna alla pagina precedente (anche dalla pagina dello username, senza perdere il nome scritto)
    prevIntro() {
        if (this.introPage <= 0 || this.introBusy) return;
        if (gNow() - this.introShownAt < 350) return;
        const p = this.introPages[this.introPage];
        this.introBusy = true;
        const box = document.getElementById('intro-box');
        box.classList.remove('in'); box.classList.add('out');
        this.stopIntroAnim();
        gSetTimeout(() => {
            this.introBusy = false;
            if (this.introPage < 0) return;                 // V43: introduzione chiusa nel frattempo (TORNA AL MENU)
            if (p.name) document.getElementById('player-box').insertBefore(this.playerInput, this.playerInfo);
            this.introPage--; this.renderIntro();
        }, 260);
    }

    nextIntro(fromButton) {
        if (this.introPage < 0 || this.introBusy) return;
        const p = this.introPages[this.introPage];
        if (p.name && (!fromButton || this.playerName.length < 2)) return;
        if (gNow() - this.introShownAt < 350) return;     // doppio tocco: non salta una pagina
        // V43: username confermato -> login subito: il punteggio si vede nella pagina seguente e nel menu
        if (p.name && !this.playerLogged && !this.isAdminPlayer()) this.loginPlayer();
        this.introBusy = true;
        const box = document.getElementById('intro-box');
        box.classList.remove('in'); box.classList.add('out');
        this.stopIntroAnim();
        gSetTimeout(() => {
            this.introBusy = false;
            if (this.introPage < 0) return;                 // V43: introduzione chiusa nel frattempo (TORNA AL MENU)
            if (p.name) document.getElementById('player-box').insertBefore(this.playerInput, this.playerInfo);
            if (this.introPage + 1 < this.introPages.length) { this.introPage++; this.renderIntro(); return; }
            this.introPage = -1;
            this.intro.classList.add('closing');
            gSetTimeout(() => { this.intro.style.display = 'none'; this.intro.classList.remove('closing'); box.classList.remove('out'); }, 300);
        }, 260);
    }

    // V28: mini-animazione della pagina dell'introduzione (la sola ballerina, o la coppia per lo scarto).
    // Timer propri (introTimers): non toccano le sequenze del gioco.
    startIntroAnim(anim) {
        this.stopIntroAnim();
        const stage = document.getElementById('intro-stage');
        if (!stage) return;
        if (!anim) { stage.style.display = 'none'; return; }
        stage.style.display = 'block';
        const couple = new Couple(stage, 'intro', true, 1);
        this.introCouple = couple;
        if (!anim.both) couple.manWrapper.style.display = 'none';
        if (anim.angle) { couple.wheelAngle = anim.angle; couple.applyPosition(true); }
        couple.applyDance('IDLE');
        couple.setAnimationClass('dancing');
        const later = (fn, ms) => { const t = gSetTimeout(fn, ms); this.introTimers.push(t); };
        let i = 0;
        const step = () => {
            if (this.introCouple !== couple) return;
            const st = anim.seq[i % anim.seq.length]; i++;
            const d = couple.transitionTo(st);
            if (!anim.styles) { later(step, d + 250); return; }
            // pagina «non contano»: dopo la piroetta la ballerina cambia passo sul posto, senza spostarsi
            later(() => { couple.clearAnimationClasses(); couple.setAnimationClass('dancing'); couple.applyDance('E_V'); }, d + 100);
            later(() => couple.applyDance('REST'), d + 1300);
            later(() => couple.applyDance('IDLE'), d + 2500);
            later(step, d + 3300);
        };
        later(step, 350);
    }

    stopIntroAnim() {
        (this.introTimers || []).forEach(t => gClearTimeout(t));
        this.introTimers = [];
        if (this.introCouple) { this.introCouple.clearInternalTimers(); this.introCouple = null; }
        const stage = document.getElementById('intro-stage');
        if (stage) stage.innerHTML = '';
    }

    // V22: PLAY -> prima il login del giocatore (ripresa del livello), poi la demo
    async beginPlay() {
        if (this.btnPlay.disabled) return;
        this.btnPlay.disabled = true;
        this.prepareBoo();                      // V44: dentro il gesto del giocatore (lo chiede il browser)
        if (!this.playerLogged) await this.loginPlayer();
        this.startDemo();
    }

    // V43: un solo login alla volta per lo stesso nome. Parte appena lo username e' confermato
    // (pagina dell'introduzione, o campo del menu) e, se serve ancora, al PLAY.
    loginPlayer() {
        const name = this.playerName;
        if (this.loginRun && this.loginRun.name === name) return this.loginRun.promise;
        const run = { name, promise: null };
        run.promise = this.doLogin(name).then(() => { if (this.loginRun === run) this.loginRun = null; });
        this.loginRun = run;
        return run.promise;
    }

    async doLogin(name) {
        try { localStorage.setItem('pizzica-player', name); } catch (e) { /* privato */ }
        let saved = 1, info = '', online = false, server = null;
        try { saved = parseInt(localStorage.getItem('pizzica-level-' + name.toLowerCase()) || '1', 10) || 1; } catch (e) { saved = 1; }
        try {
            // timer del browser (non del gioco): il limite dei 5 s vale anche a gioco in pausa
            const ctl = new AbortController(); const tmo = window.setTimeout(() => ctl.abort(), 5000);
            const r = await fetch('/api/player/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }), signal: ctl.signal });
            window.clearTimeout(tmo);
            if (r.ok) {
                const p = await r.json();
                saved = Math.max(1, Math.min(CONFIG.MAX_LEVEL, parseInt(p.level, 10) || 1));
                online = true; server = p;
                info = p.games > 0 || saved > 1
                    ? `Bentornato/a ${p.name}: riprendi dal livello ${saved} (record: livello ${p.best_level})`
                    : `Benvenuto/a ${p.name}! Si parte dal livello 1`;
            } else { throw new Error('HTTP ' + r.status); }
        } catch (e) {
            online = false;
            info = `${name}: progressi salvati solo su questo dispositivo (server non raggiungibile)`;
        }
        if (this.playerName !== name) return;        // V43: il nome e' cambiato durante l'attesa, risultato da non usare
        this.playerOnline = online;
        this.currentLevel = saved;
        // V39: punteggio salvato accanto al livello (solo su questo dispositivo); si riparte da 0 al livello 1
        let sc = 0;
        try { sc = parseFloat(localStorage.getItem('pizzica-score-' + name.toLowerCase()) || '0') || 0; } catch (e) { sc = 0; }
        // V44: il punteggio della partita in corso arriva dal server (segue il giocatore da un dispositivo
        // all'altro); se il server non lo ha ancora (partita iniziata prima della classifica) vale quello
        // di questo dispositivo, che gli viene mandato subito
        const scoreAware = !!server && typeof server.score === 'number';
        if (scoreAware && server.score > 0) sc = server.score;
        this.score = saved > 1 ? Math.max(0, Math.min(saved - 1, sc)) : 0;
        this.levelErrors = 0;
        this.bestScore = 0; this.gamesDone = 0; this.boardUnlocked = this.readFinishedFlag(name);
        if (server) this.rememberRecord(server);
        if (scoreAware && !(server.score > 0) && this.score > 0) this.saveProgress(saved, false, true);
        this.playerInfo.textContent = `${info} · Score : ${fmtScore(this.score)}`;     // V43
        this.preloadLevelMusic(saved);          // V28: la musica del livello ripreso e' pronta al PLAY
        this.playerLogged = true;
        this.updateLevelDisplay();
        this.updateAdminUI();
        this.showPlayerScore();                 // V43
    }

    // salva il livello da cui riprendere (dopo ogni livello superato)
    // V44: col livello parte anche il punteggio della partita in corso: il server tiene quello e il migliore
    // di sempre (classifica). «quiet»: senza riscrivere la riga sotto lo username.
    saveProgress(level, completed = false, quiet = false) {
        const name = this.playerName; if (!name) return;
        const score = Math.round((this.score || 0) * 100) / 100;
        try { localStorage.setItem('pizzica-level-' + name.toLowerCase(), String(level)); } catch (e) { /* privato */ }
        try { localStorage.setItem('pizzica-score-' + name.toLowerCase(), String(score)); } catch (e) { /* privato */ }   // V39
        this.lastSave = fetch('/api/player/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, level, completed, score }) })
            .then(r => r.ok ? r.json() : null)
            .then(p => {
                if (!p || this.playerName !== name) return;
                this.rememberRecord(p);
                if (!quiet) this.playerInfo.textContent = `${p.name}: livello ${p.level} salvato (record: livello ${p.best_level})`;
            })
            .catch(() => {});
    }

    // ========================================
    // V44: NUOVA PARTITA e CLASSIFICA
    // ========================================
    rememberRecord(p) {
        this.bestScore = Number(p.best_score) || 0;
        this.gamesDone = parseInt(p.games, 10) || 0;
        if (this.gamesDone > 0) this.markGameFinished();
        this.updateMenuExtras();
    }

    readFinishedFlag(name) {
        try { return localStorage.getItem('pizzica-fine-' + name.toLowerCase()) === '1'; } catch (e) { return false; }
    }

    // chi ha finito tutti i livelli almeno una volta trova la CLASSIFICA nel menu, per sempre
    markGameFinished() {
        this.boardUnlocked = true;
        if (this.playerName) { try { localStorage.setItem('pizzica-fine-' + this.playerName.toLowerCase(), '1'); } catch (e) { /* privato */ } }
    }

    // i due pulsanti in piu' del menu: CLASSIFICA (dopo aver finito il gioco) e NUOVA PARTITA (dal livello 2)
    updateMenuExtras() {
        if (!this.btnBoard) return;
        const admin = this.isAdminPlayer();
        const logged = !!this.playerLogged && !admin;
        this.btnBoard.style.display = (admin || (logged && this.boardUnlocked)) ? 'inline-block' : 'none';
        this.btnNewGame.style.display = (logged && (this.currentLevel > 1 || (this.score || 0) > 0)) ? 'inline-block' : 'none';
    }

    // NUOVA PARTITA: si riparte dal livello 1 con 0 punti, a qualunque livello si sia arrivati. Il miglior
    // punteggio gia' fatto resta in classifica: si rigioca per batterlo.
    askNewGame() {
        if (this.isAdminPlayer() || !this.playerName) { this.restartGame(); return; }     // profilo di prova: niente da salvare
        const won = this.result.style.display === 'block' && this.result.className === 'win';
        const lvl = Math.min(CONFIG.MAX_LEVEL, this.currentLevel + (won ? 1 : 0));
        document.getElementById('confirm-text').innerHTML =
            `Adesso sei al <b>livello ${lvl}</b> con <b>${fmtScore(this.score || 0)} punti</b>.<br>` +
            'Riparti dal <b>livello 1</b> con <b>0 punti</b>: il tuo miglior punteggio resta in classifica.';
        this.confirmOverlay.style.display = 'flex';
        document.getElementById('btn-confirm-no').focus();
    }

    closeConfirm() { this.confirmOverlay.style.display = 'none'; }

    confirmNewGame() {
        this.closeConfirm();
        this.result.className = '';
        this.restartGame();                        // livello 1, 0 punti, ritorno al menu
        this.saveProgress(1, false, true);         // ...anche sul server e su questo dispositivo
        this.playerInfo.textContent = `Nuova partita, ${this.playerName}: si riparte dal livello 1 · Score : 0`;
        this.preloadLevelMusic(1);
    }

    openBoard() {
        this.boardOverlay.style.display = 'flex';
        this.loadBoard();
        document.getElementById('btn-board-close').focus();
    }

    closeBoard() { this.boardOverlay.style.display = 'none'; this.boardRun = null; }

    // nome e miglior punteggio di tutti i giocatori (GET /api/leaderboard), dal piu' alto; a pari
    // punteggio, pari posto. La riga del giocatore e' in evidenza.
    async loadBoard() {
        const list = document.getElementById('board-list'), msg = document.getElementById('board-msg');
        const me = document.getElementById('board-me'), retry = document.getElementById('btn-board-retry');
        const run = {}; this.boardRun = run;
        list.innerHTML = ''; me.textContent = ''; retry.style.display = 'none';
        msg.textContent = 'Carico la classifica…'; msg.style.display = 'block';
        let rows = null;
        try {
            // l'ultimo punteggio mandato deve essere arrivato (si aspetta al massimo 3 s); timer del browser,
            // non del gioco: la classifica si apre anche a gioco fermo
            if (this.lastSave) await Promise.race([this.lastSave, new Promise(r => window.setTimeout(r, 3000))]);
            const ctl = new AbortController(); const tmo = window.setTimeout(() => ctl.abort(), 7000);
            const r = await fetch('/api/leaderboard', { cache: 'no-store', signal: ctl.signal });
            window.clearTimeout(tmo);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            rows = await r.json();
            if (!Array.isArray(rows)) rows = null;
        } catch (e) { rows = null; }
        if (this.boardRun !== run) return;             // chiusa o ricaricata nel frattempo
        if (!rows) {
            msg.textContent = 'Classifica non disponibile. Controlla la connessione e riprova.';
            retry.style.display = 'inline-block';
            return;
        }
        const mine = this.isAdminPlayer() ? '' : (this.playerName || '').toLowerCase();
        let rank = 0, prev = null, myRank = 0, myScore = 0;
        const frag = document.createDocumentFragment();
        rows.forEach((p, i) => {
            const score = Number(p.score) || 0;
            if (prev === null || score < prev) rank = i + 1;
            prev = score;
            const isMe = !!mine && String(p.name).toLowerCase() === mine;
            if (isMe) { myRank = rank; myScore = score; }
            const li = document.createElement('li'); if (isMe) li.className = 'me';
            const pos = document.createElement('span'); pos.className = 'board-pos';
            pos.textContent = rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : rank + 'º';
            const nm = document.createElement('span'); nm.className = 'board-name';
            nm.textContent = String(p.name) + (p.games > 0 ? ' 🏆' : '');
            const pt = document.createElement('span'); pt.className = 'board-score'; pt.textContent = fmtScore(score);
            li.append(pos, nm, pt); frag.appendChild(li);
        });
        list.appendChild(frag);
        if (rows.length) msg.style.display = 'none';
        else msg.textContent = 'Nessun punteggio per ora: supera un livello e sarai in testa!';
        if (myRank) me.textContent = `Sei al ${myRank}º posto su ${rows.length} ${rows.length === 1 ? 'giocatore' : 'giocatori'} · ${fmtScore(myScore)} punti`;
        else if (mine && this.bestScore > 0) me.textContent = `Il tuo miglior punteggio: ${fmtScore(this.bestScore)} (oltre i primi ${rows.length})`;
        else if (mine && rows.length) me.textContent = 'Supera un livello per entrare in classifica.';
        const row = list.querySelector('li.me');
        list.scrollTop = row ? Math.max(0, row.offsetTop - (list.clientHeight - row.offsetHeight) / 2) : 0;
    }

    startDemo() {
        // V6 PRO: Annuler toutes sequences en cours
        this.cancelAllSequences();
        document.body.classList.add('in-game'); this.updateScoreDisplay();   // V39

        this.btnPlay.disabled = true;
        this.result.style.display = 'none';
        this.isPlaying = true;

        // Generer nouvelle sequence aleatoire
        this.currentSequence = generateSequenceForLevel(this.currentLevel);

        console.log(`=== NIVEAU ${this.currentLevel} ===`);
        console.log(`Musique: ${LEVELS[this.currentLevel].music}`);
        console.log('Sequence:', this.currentSequence.map(s => {
            for (let key in STATE) {
                if (STATE[key] === s) return key;
            }
            return s;
        }).join(' -> '));

        // Activer les projecteurs
        this.activateSpotlights();
        this.btnAdminSkip.style.display = this.isAdminPlayer() ? 'block' : 'none';
        preloadDances();                 // V23: i passi del livello (al suo tempo) sono pronti prima del via

        // Jouer la musique — V23: si l'intermezzo l'a deja lancee, elle continue sans repartir de zero
        const primed = this.musicPrimed && this.currentAudio === this.getAudioForLevel(this.currentLevel);
        this.musicPrimed = false;
        if (!primed) this.playLevelMusic();

        // V12: la SCENE de depart est montee AVANT le countdown - le joueur
        // voit deja les danseurs en position initiale pendant le 3-2-1
        this.prepareDemoStage();

        this.runCountdown(() => this.startDemoSequence());
    }

    /**
     * V12: monte la scene de la demo (overlay + couple en position de depart).
     * Appelee AVANT le countdown pour qu'il s'affiche par-dessus la scene,
     * jamais par-dessus la page d'accueil.
     */
    prepareDemoStage() {
        this.homeScreen.style.display = 'none';
        this.gameScreen.style.display = 'none';
        this.demoOverlay.style.display = 'flex';
        this.createDemoCouple();
        // les danseurs dansent sur place en attendant le GO
        this.demoCouple.setAnimationClass('dancing');
        this.progressBar.style.width = '0%';
        this.demoTimer.textContent = Math.ceil(sequenceDurationMs(this.currentSequence) / 1000);
    }

    /** V12: countdown 3-2-1 mutualise (toujours par-dessus la scene en place) */
    runCountdown(onDone) {
        if (this.btnReplay) this.btnReplay.disabled = true;
        this.startCountdown(() => {
            if (this.btnReplay) this.btnReplay.disabled = false;
            onDone();
        });
    }

    /**
     * V23: UN seul compte a rebours 3-2-1 pour tout le jeu (demo, tessere, confronto), annule par
     * cancelAllSequences. Avant, chaque ecran lancait son propre intervalle que rien n'arretait:
     * un « SALTA LIVELLO » ou un « Coraggio » pendant le compte laissait tourner l'ancienne chaine
     * (demo fantome, GO! trop tot, tessere cliquables en pleine sequence, erreur JavaScript).
     */
    startCountdown(onDone) {
        this.stopCountdowns();
        this.countdown.style.display = 'block';
        let count = 3;
        this.setCountdownNumber(count);
        const iv = gSetInterval(() => {
            count--;
            if (count > 0) { this.setCountdownNumber(count); return; }
            this.stopCountdowns();
            onDone();
        }, 1000);
        this.countdownIntervals.push(iv);
    }

    stopCountdowns() {
        (this.countdownIntervals || []).forEach(iv => gClearInterval(iv));
        this.countdownIntervals = [];
        if (this.countdown) this.countdown.style.display = 'none';
    }

    startDemoSequence() {
        // V12: la scene est deja montee par prepareDemoStage()
        this.demoCouple.stopAnimations();
        this.progressBar.style.width = '0%';

        // V17: minuterie = duree reelle de la sequence
        const realMs = sequenceDurationMs(this.currentSequence);
        this.demoLevelInfo.textContent = `Livello ${this.currentLevel} - Durata: ${Math.ceil(realMs / 1000)}s`;   // V39: senza «N coppie»
        this.startDemoTimer(realMs);

        this.runSequence(this.demoCouple, this.currentSequence, 0, () => {
            this.stopDemoTimer();
            this.startCountdownToGame();
        });
    }

    replayDemo() {
        if (!this.isPlaying) return;

        // V6 PRO: Annuler toutes sequences en cours avant de rejouer
        this.cancelAllSequences();
        // V23: la minuterie de la lecture interrompue s'arrete (elle continuait de decompter
        // pendant le 3-2-1 de la relecture)
        if (this.demoTimerInterval) { gClearInterval(this.demoTimerInterval); this.demoTimerInterval = null; }

        // V12: remettre les danseurs en position de depart AVANT le countdown
        this.demoCouple.reset();
        this.progressBar.style.width = '0%';
        this.demoTimer.textContent = Math.ceil(sequenceDurationMs(this.currentSequence) / 1000);

        this.runCountdown(() => this.replayDemoSequence());
    }

    replayDemoSequence() {
        this.demoCouple.reset();
        this.progressBar.style.width = '0%';

        if (this.currentAudio) {
            this.currentAudio.currentTime = 0;
        }

        // V17: minuterie = duree reelle de la sequence
        this.startDemoTimer(sequenceDurationMs(this.currentSequence));

        this.runSequence(this.demoCouple, this.currentSequence, 0, () => {
            this.stopDemoTimer();
            this.startCountdownToGame();
        });
    }

    /**
     * Rejouer la demo apres un echec (garde la meme sequence)
     */
    retryWithDemo() {
        // V6 PRO: Annuler toutes sequences en cours
        this.cancelAllSequences();

        this.result.style.display = 'none';
        this.btnPlay.disabled = true;
        this.isPlaying = true;

        // Reset l'affichage
        document.querySelectorAll('.tile').forEach(t => {
            t.classList.remove('selected-correct', 'selected-wrong', 'disco-active');
        });

        // Recreer les couples (le couple demo sera cree une fois l'overlay visible)
        this.createDanceFloor();

        // Activer les projecteurs
        this.activateSpotlights();

        // Jouer la musique
        this.playLevelMusic();

        // V12: scene montee AVANT le countdown
        this.prepareDemoStage();

        this.runCountdown(() => this.retryDemoSequence());
    }

    retryDemoSequence() {
        // Rejouer la MEME sequence (scene deja montee par prepareDemoStage)
        this.demoCouple.stopAnimations();
        this.progressBar.style.width = '0%';

        // V17: minuterie = duree reelle de la sequence
        this.startDemoTimer(sequenceDurationMs(this.currentSequence));

        this.runSequence(this.demoCouple, this.currentSequence, 0, () => {
            this.stopDemoTimer();
            this.startCountdownToGame();
        });
    }

    // V6 PRO: Annuler toutes les sequences en cours
    cancelAllSequences() {
        this.sequenceTimeouts.forEach(timeout => gClearTimeout(timeout));
        this.sequenceTimeouts = [];
        this.stopCountdowns();           // V23: le compte a rebours en cours fait partie de la sequence
        // V8: stopper aussi les timers internes des couples
        // (phase d'echange de pirouette G, emission d'etoiles)
        [this.previewCouple, this.demoCouple, this.comparisonDemoCouple,
            this.comparisonUserCouple, this.tutorialCouple, ...(this.couples || [])].forEach(c => {
            if (c) c.clearInternalTimers();
        });
    }

    runSequence(couple, sequence, index, onComplete) {
        if (index >= sequence.length) {
            if (onComplete) onComplete();
            return;
        }

        const state = sequence[index];
        const duration = couple.transitionTo(state);

        if (couple.id === 'demo') {
            const progress = ((index + 1) / sequence.length) * 100;
            this.progressBar.style.width = `${progress}%`;
        }

        const timeout = gSetTimeout(() => {
            this.runSequence(couple, sequence, index + 1, onComplete);
        }, duration);

        // V6 PRO: Tracker les timeouts
        this.sequenceTimeouts.push(timeout);
    }

    // ========================================
    // COUNTDOWN vers les 4 carreaux
    // ========================================
    startCountdownToGame() {
        // V6 PRO: Ne pas couper la musique - elle continue de la demo aux 4 carreaux

        this.demoOverlay.style.display = 'none';

        // Passer a l'ecran de jeu
        this.homeScreen.style.display = 'none';
        this.gameScreen.style.display = 'flex';

        // Creer la piste de danse
        this.createDanceFloor();

        this.startCountdown(() => this.startGame());
    }

    // ========================================
    // PHASE JEU
    // ========================================
    startGame() {
        // V6 PRO: La musique continue deja, pas besoin de la relancer
        // this.playLevelMusic();

        if (this.gameStatus) {
            this.gameStatus.textContent = 'Trova la coppia corretta!';
        }

        this.correctTileId = Math.floor(Math.random() * tilesForLevel(this.currentLevel));
        if (this.btnReview) this.btnReview.style.display = 'none';      // V28: solo dopo la fine delle tessere

        console.log('Correct tile ID:', this.correctTileId);

        // V6 PRO: Stocker les sequences pour la comparaison d'erreur
        this.allSequences = this.generateIntelligentSequences();
        const allSequences = this.allSequences;

        document.querySelectorAll('.tile').forEach(t => {
            t.classList.add('disco-active');
            t.classList.remove('selected-correct', 'selected-wrong');
        });

        this.couples.forEach(c => c.reset());

        this.runAllSequences(allSequences);
    }

    generateIntelligentSequences() {
        // V6 PRO: Divergence progressive - Les sequences commencent ensemble puis divergent
        const targetDuration = LEVELS[this.currentLevel].duration * 1000;
        const correctSeq = this.currentSequence;

        // Extraire le tronc commun initial (2-3 premiers etats)
        const commonTrunkLength = Math.min(3, Math.max(2, Math.floor(correctSeq.length * 0.25)));
        const commonTrunk = correctSeq.slice(0, commonTrunkLength);

        const midTrunkLength = Math.min(
            correctSeq.length - 2,
            commonTrunkLength + Math.max(1, Math.floor(correctSeq.length * 0.2))
        );
        const midTrunk = correctSeq.slice(0, midTrunkLength);

        const lateTrunkLength = Math.min(
            correctSeq.length - 1,
            midTrunkLength + Math.max(1, Math.floor(correctSeq.length * 0.3))
        );
        const lateTrunk = correctSeq.slice(0, lateTrunkLength);

        // V10: nombre de sequences = nombre de carreaux du livello.
        // 2 carreaux -> 1 erreur tardive (subtile); 3 -> mid + late;
        // 4 -> early + mid + late (comportement historique).
        const tileCount = tilesForLevel(this.currentLevel);
        const profiles = {
            2: [['late', lateTrunk]],
            3: [['mid', midTrunk], ['late', lateTrunk]],
            4: [['early', commonTrunk], ['mid', midTrunk], ['late', lateTrunk]]
        }[tileCount] || [['early', commonTrunk], ['mid', midTrunk], ['late', lateTrunk]];

        const sequences = profiles.map(([type, trunk]) =>
            this.buildDivergentSequence(trunk, targetDuration, type));

        // La bonne sequence est inseree a une position aleatoire
        const correctIndex = Math.floor(Math.random() * tileCount);
        sequences.splice(correctIndex, 0, [...correctSeq]);
        this.correctTileId = correctIndex;

        // Verification anti-doublons
        this.ensureUniqueSequences(sequences);

        console.log('=== DIVERGENCE PROGRESSIVE ===');
        console.log(`Carreaux: ${tileCount}`);
        console.log('Tronc commun initial:', this.seqToString(commonTrunk));
        console.log('Tronc median:', this.seqToString(midTrunk));
        console.log('Tronc tardif:', this.seqToString(lateTrunk));
        sequences.forEach((seq, i) => {
            console.log(`Tile ${i}: ${this.seqToString(seq)} ${i === this.correctTileId ? '✓ CORRECT' : ''}`);
        });

        return sequences;
    }

    buildDivergentSequence(trunk, targetDuration, divergenceType, avoidSeq = null) {
        const sequence = [...trunk];
        let totalDuration = sequence.reduce((sum, state) => sum + stateMs(state), 0);
        let currentState = sequence[sequence.length - 1];

        // Continuer la sequence avec une variation selon le type de divergence
        const maxAttempts = 20;
        let attempts = 0;

        while (totalDuration < targetDuration && attempts < maxAttempts) {
            const validNextStates = allowedNextStates(sequence, currentState);

            // Choisir le prochain etat avec une strategie selon le type
            let nextState;
            if (divergenceType === 'early') {
                // Divergence precoce: preferer des chemins alternatifs
                nextState = this.pickAlternativeState(validNextStates, currentState);
            } else if (divergenceType === 'mid') {
                // Divergence moyenne: melange equilibre
                nextState = validNextStates[Math.floor(Math.random() * validNextStates.length)];
            } else {
                // Divergence tardive: principalement suivre le schema, avec variations subtiles
                nextState = this.pickSubtleVariation(validNextStates, currentState);
            }

            sequence.push(nextState);
            totalDuration += stateMs(nextState);
            currentState = nextState;
            attempts++;
        }

        // Terminer proprement en position C
        while (currentState !== STATE.C) {
            const validNextStates = allowedNextStates(sequence, currentState);
            if (validNextStates.includes(STATE.C)) {
                sequence.push(STATE.C);
                currentState = STATE.C;
            } else {
                const nextState = validNextStates[0];
                sequence.push(nextState);
                currentState = nextState;
            }
        }

        // Si on doit eviter une autre sequence, ajouter une petite modification
        if (avoidSeq && this.sequencesEqual(sequence, avoidSeq)) {
            this.makeSequenceUnique(sequence, [avoidSeq]);
        }

        return sequence;
    }

    pickAlternativeState(validStates, currentState) {
        // Preferer les etats moins communs
        if (validStates.length > 1) {
            const weights = validStates.map(state => {
                // Donner moins de poids aux transitions "naturelles"
                if (currentState === STATE.A && state === STATE.B) return 0.3;
                if (currentState === STATE.B && state === STATE.A) return 0.3;
                return 1.0;
            });
            const totalWeight = weights.reduce((a, b) => a + b, 0);
            let random = Math.random() * totalWeight;
            for (let i = 0; i < validStates.length; i++) {
                random -= weights[i];
                if (random <= 0) return validStates[i];
            }
        }
        return validStates[Math.floor(Math.random() * validStates.length)];
    }

    pickSubtleVariation(validStates, currentState) {
        // 80% du temps, suivre le chemin "naturel", 20% varier
        if (Math.random() < 0.8 && validStates.length > 0) {
            // Preference pour les transitions communes
            if (currentState === STATE.A && validStates.includes(STATE.B)) return STATE.B;
            if (currentState === STATE.B && validStates.includes(STATE.A)) return STATE.A;
        }
        return validStates[Math.floor(Math.random() * validStates.length)];
    }

    applySubtleModification(sequence) {
        // Modifier legerement la sequence pour la rendre unique.
        // V8: l'alternative doit respecter la grammaire complete - cap des
        // croisements (allowedNextStates) ET transition valide vers l'etat
        // suivant (sinon on fabriquait des G->C ou 3 croisements de suite).
        if (sequence.length > 4) {
            const pos = sequence.length - 3;
            const currentState = sequence[pos];
            const following = sequence[pos + 2];
            const validStates = allowedNextStates(sequence.slice(0, pos + 1), currentState);
            const alternatives = validStates.filter(s =>
                s !== sequence[pos + 1] &&
                VALID_TRANSITIONS[s] && VALID_TRANSITIONS[s].includes(following));
            if (alternatives.length > 0) {
                sequence[pos + 1] = alternatives[0];
                return true;
            }
        }
        return false;
    }

    // V8: rend `sequence` differente de TOUTES les autres. La modification
    // subtile peut echouer ou creer une nouvelle collision (fuzz: ~0.5%);
    // le secours - toujours conforme a la grammaire car le C final accepte
    // une rotation A puis un retour en C - allonge jusqu'a unicite garantie.
    makeSequenceUnique(sequence, others) {
        const collides = () => others.some(o =>
            o !== sequence && this.sequencesEqual(sequence, o));
        if (!this.applySubtleModification(sequence) || collides()) {
            while (collides()) {
                sequence.push(STATE.A, STATE.C);
            }
        }
    }

    // V28: due sequenze sono «uguali» se hanno gli stessi movimenti che contano (le rotazioni su se
    // stessi sono ignorate): un carreau che differisse solo per una piroetta non sarebbe una risposta sbagliata
    sequencesEqual(seq1, seq2) {
        const a = scoredMoves(seq1), b = scoredMoves(seq2);
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
            if (a[i] !== b[i]) return false;
        }
        return true;
    }

    ensureUniqueSequences(sequences) {
        // Verifier et corriger les doublons.
        // V8: ne JAMAIS modifier la sequence correcte (elle doit rester
        // identique a la demo) - on modifie l'autre membre du doublon.
        for (let i = 0; i < sequences.length; i++) {
            for (let j = i + 1; j < sequences.length; j++) {
                if (this.sequencesEqual(sequences[i], sequences[j])) {
                    console.warn(`⚠️ Sequences ${i} et ${j} identiques, correction...`);
                    const target = (j === this.correctTileId) ? sequences[i] : sequences[j];
                    this.makeSequenceUnique(target, sequences);
                }
            }
        }
    }

    seqToString(seq) {
        return seq.map(s => {
            for (let key in STATE) {
                if (STATE[key] === s) return key;
            }
            return '?';
        }).join('-');
    }

    createSkipStateError(correctSeq) {
        const wrongSeq = [...correctSeq];
        for (let i = 1; i < wrongSeq.length - 2; i++) {
            if (wrongSeq[i] === STATE.C && i > 0 && i < wrongSeq.length - 1) {
                const prevState = wrongSeq[i - 1];
                const nextState = wrongSeq[i + 1];
                if ((prevState === STATE.A || prevState === STATE.B) &&
                    (nextState === STATE.A || nextState === STATE.B || nextState === STATE.E)) {
                    wrongSeq.splice(i, 1);
                    break;
                }
            }
        }
        return wrongSeq;
    }

    createSwapRotationError(correctSeq) {
        const wrongSeq = [...correctSeq];
        for (let i = 0; i < wrongSeq.length - 1; i++) {
            if (wrongSeq[i] === STATE.A && wrongSeq[i + 1] === STATE.B) {
                wrongSeq[i] = STATE.B;
                wrongSeq[i + 1] = STATE.A;
                break;
            } else if (wrongSeq[i] === STATE.B && wrongSeq[i + 1] === STATE.A) {
                wrongSeq[i] = STATE.A;
                wrongSeq[i + 1] = STATE.B;
                break;
            }
        }
        return wrongSeq;
    }

    createExtraRotationError(correctSeq) {
        const wrongSeq = [...correctSeq];
        for (let i = 0; i < wrongSeq.length; i++) {
            if (wrongSeq[i] === STATE.A || wrongSeq[i] === STATE.B) {
                const extraState = Math.random() > 0.5 ? STATE.A : STATE.B;
                wrongSeq.splice(i + 1, 0, extraState);
                break;
            }
        }
        return wrongSeq;
    }

    // V6 PRO: Nouvelles variations pour plus de diversité
    createReverseSequenceError(correctSeq) {
        // Inverser une partie de la sequence
        const wrongSeq = [...correctSeq];
        if (wrongSeq.length >= 4) {
            const start = Math.floor(wrongSeq.length / 3);
            const end = Math.floor(wrongSeq.length * 2 / 3);
            const segment = wrongSeq.slice(start, end).reverse();
            wrongSeq.splice(start, end - start, ...segment);
        }
        return wrongSeq;
    }

    createDoubleStateError(correctSeq) {
        // Doubler un etat specifique
        const wrongSeq = [...correctSeq];
        const pos = Math.floor(Math.random() * (wrongSeq.length - 1));
        wrongSeq.splice(pos, 0, wrongSeq[pos]);
        return wrongSeq;
    }

    createMixedError(correctSeq) {
        // Combiner plusieurs types d'erreurs
        let wrongSeq = [...correctSeq];

        // Swap une rotation
        for (let i = 0; i < wrongSeq.length - 1; i++) {
            if (wrongSeq[i] === STATE.A) {
                wrongSeq[i] = STATE.B;
                break;
            }
        }

        // Puis ajouter un etat supplementaire
        if (wrongSeq.length > 2) {
            const pos = Math.floor(wrongSeq.length / 2);
            const extraState = Math.random() > 0.5 ? STATE.A : STATE.B;
            wrongSeq.splice(pos, 0, extraState);
        }

        return wrongSeq;
    }

    shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    // V8: chaque carreau avance a son propre rythme (comme la demo) — plus de
    // lockstep par index qui figeait les carreaux rapides jusqu'a 1s en
    // attendant les croisements (G=2800ms / H=3000ms) des autres.
    runAllSequences(allSequences) {
        let remaining = allSequences.length;
        for (let i = 0; i < allSequences.length; i++) {
            const couple = this.couples[i];
            this.runSequence(couple, allSequences[i], 0, () => {
                // V9: des que CE carreau a fini, danse d'attente (sans etoiles)
                // - sinon la piroette magique infinie du C final se lirait
                // comme des elements de sequence supplementaires
                couple.stopAnimations();
                couple.setAnimationClass('dancing');
                couple.applyDance('IDLE');
                remaining--;
                if (remaining === 0) this.finishGame();
            });
        }
    }

    // ========================================
    // V6 PRO: FEU D'ARTIFICE
    // ========================================
    // V44: FUOCHI D'ARTIFICIO dietro il riquadro della vittoria. Un solo <canvas>, sotto #result: razzi che
    // salgono dal basso e scoppiano in scintille colorate finche' il riquadro resta aperto (12 s di lanci,
    // 26 s dopo l'ultimo livello). Il tempo e' quello del gioco: con la pausa si fermano anche loro.
    launchFireworks(big = false) {
        this.stopFireworks();
        const box = document.getElementById('fireworks-container');
        const cv = document.createElement('canvas');
        const ctx = cv.getContext && cv.getContext('2d');
        if (!box || !ctx) return;
        box.innerHTML = ''; box.appendChild(cv); box.style.display = 'block';
        const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        let W = 0, H = 0;
        const fit = () => {
            W = window.innerWidth; H = window.innerHeight;
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        fit();
        const COLORS = ['#ff3d6e', '#ffd700', '#00ffcc', '#4da3ff', '#c77dff', '#ff9a3d', '#7dff6b', '#ffffff'];
        const pick = () => COLORS[(Math.random() * COLORS.length) | 0];
        const now0 = gNow();
        const fw = { raf: 0, rockets: [], sparks: [], last: now0, next: now0, launched: 0,
            left: calm ? 4 : Infinity, until: now0 + (big ? 26000 : 12000) };
        this.fireworks = fw;
        // dove scoppiano: nel cielo libero intorno al riquadro (sopra soprattutto, poi ai lati e sotto), a
        // cavallo del suo bordo: meta' dello scoppio spunta da dietro, niente resta nascosto del tutto
        const spot = () => {
            const r = this.result.getBoundingClientRect();
            const zones = [];
            const add = (x1, y1, x2, y2, weight) => { const w = x2 - x1, h = y2 - y1; if (w > 24 && h > 24) zones.push({ x1, y1, x2, y2, a: w * h * weight }); };
            if (r.width > 0 && r.height > 0) {
                add(W * 0.06, H * 0.04, W * 0.94, r.top + 24, 2.5);
                add(W * 0.04, H * 0.06, r.left + 24, H * 0.8, 1);
                add(r.right - 24, H * 0.06, W * 0.96, H * 0.8, 1);
                add(W * 0.06, r.bottom - 12, W * 0.94, H * 0.93, 1);
            }
            if (!zones.length) return { x: W * (0.1 + Math.random() * 0.8), y: H * (0.1 + Math.random() * 0.34) };
            let k = Math.random() * zones.reduce((s, z) => s + z.a, 0);
            const z = zones.find(q => (k -= q.a) <= 0) || zones[0];
            return { x: z.x1 + Math.random() * (z.x2 - z.x1), y: z.y1 + Math.random() * (z.y2 - z.y1) };
        };
        const launch = (now) => {
            const scale = Math.max(0.8, Math.min(1.6, Math.min(W, H) / 520));
            const at = spot();
            fw.rockets.push({ x0: at.x - (Math.random() - 0.5) * 50, x: at.x, y: H + 8, tx: at.x, top: at.y, t0: now, time: 520 + Math.random() * 300,
                color: pick(), scale });
            fw.launched++; fw.left--;
        };
        const burst = (r) => {
            const n = Math.min(W, H) < 520 ? 54 : 80;
            const second = Math.random() < 0.45 ? pick() : r.color;
            const ring = Math.random() < 0.3;
            fw.sparks.push({ flash: true, x: r.x, y: r.y, life: 0, max: 170, color: '#ffffff', size: 46 * r.scale });
            for (let i = 0; i < n; i++) {
                const a = (Math.PI * 2 * i) / n + Math.random() * 0.2;
                const sp = (ring ? 250 + Math.random() * 30 : 80 + Math.random() * 240) * r.scale;
                fw.sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 950 + Math.random() * 750,
                    color: i % 2 ? r.color : second, size: (2 + Math.random() * 1.9) * Math.min(1.3, r.scale) });
            }
        };
        const frame = () => {
            if (this.fireworks !== fw) return;
            fw.raf = requestAnimationFrame(frame);
            if (GameClock.isPaused() || document.hidden) return;
            if (window.innerWidth !== W || window.innerHeight !== H) fit();
            const now = gNow();
            const dt = Math.max(0, Math.min(50, now - fw.last)); fw.last = now;
            if (now < fw.until && fw.left > 0 && now >= fw.next) {
                launch(now);
                // i primi tre partono quasi insieme, poi uno ogni mezzo secondo circa
                fw.next = now + (fw.launched < 3 ? 140 : (big ? 280 : 360) + Math.random() * (big ? 360 : 420));
            }
            // scia: l'immagine di prima svanisce un poco a ogni quadro
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = 'rgba(0, 0, 0, ' + Math.min(1, 0.15 * dt / 16.7).toFixed(3) + ')';
            ctx.fillRect(0, 0, W, H);
            ctx.globalCompositeOperation = 'lighter';
            for (let i = fw.rockets.length - 1; i >= 0; i--) {
                const r = fw.rockets[i];
                const k = Math.min(1, (now - r.t0) / r.time);
                const e = 1 - (1 - k) * (1 - k);                    // rallenta verso la cima
                r.x = r.x0 + (r.tx - r.x0) * k; r.y = H + 8 - (H + 8 - r.top) * e;
                ctx.fillStyle = '#fff3c4';
                ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(r.x, r.y, 6.5, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(r.x, r.y, 2.6, 0, Math.PI * 2); ctx.fill();
                if (k >= 1) { fw.rockets.splice(i, 1); burst(r); }
            }
            const s = dt / 1000, drag = Math.pow(0.12, s);           // le scintille frenano in fretta, poi cadono
            for (let i = fw.sparks.length - 1; i >= 0; i--) {
                const p = fw.sparks[i];
                p.life += dt;
                if (p.life >= p.max) { fw.sparks.splice(i, 1); continue; }
                const a = 1 - p.life / p.max;
                ctx.fillStyle = p.color;
                if (p.flash) {                                      // lampo dello scoppio
                    ctx.globalAlpha = 0.3 * a; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.4 - 0.4 * a), 0, Math.PI * 2); ctx.fill();
                    continue;
                }
                p.vx *= drag; p.vy = p.vy * drag + 120 * s;
                p.x += p.vx * s; p.y += p.vy * s;
                const alpha = a < 0.3 ? a / 0.3 : 1, rad = p.size * (0.55 + 0.45 * a);
                ctx.globalAlpha = 0.26 * alpha; ctx.beginPath(); ctx.arc(p.x, p.y, rad * 2.7, 0, Math.PI * 2); ctx.fill();   // alone
                ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();                 // cuore
            }
            ctx.globalAlpha = 1;
            if ((now >= fw.until || fw.left <= 0) && !fw.rockets.length && !fw.sparks.length) this.stopFireworks();
        };
        fw.raf = requestAnimationFrame(frame);
    }

    stopFireworks() {
        const fw = this.fireworks; this.fireworks = null;
        if (fw && fw.raf) cancelAnimationFrame(fw.raf);
        const box = document.getElementById('fireworks-container');
        if (box) { box.style.display = 'none'; box.innerHTML = ''; }
    }

    // ========================================
    // FIN DE JEU
    // ========================================
    finishGame() {
        // V44: «SCEGLI 😉» al posto di «GO!», per poco meno di un secondo (non blocca i tocchi)
        this.goMessage.style.display = 'block';
        gSetTimeout(() => {
            this.goMessage.style.display = 'none';
        }, 900);

        this.isGameActive = true;

        // V44: durante la scelta la musica resta, ma di sottofondo (-30 %)
        this.fadeMusic(MUSIC_VOL.choice);
        this.deactivateSpotlights();

        if (this.gameStatus) {
            this.gameStatus.textContent = 'CLICCA SULLA COPPIA CORRETTA!';
        }
        if (this.btnReview) this.btnReview.style.display = 'inline-block';   // V28

        document.querySelectorAll('.tile').forEach(t => t.classList.remove('disco-active'));

        // V9: les couples sont deja en danse d'attente (bascule par carreau
        // dans runAllSequences des la fin de chaque sequence)
    }

    // V28: «RIVEDI LA SEQUENZA» — la sequenza modello rigira nell'overlay della demo, poi si torna alla
    // scelta. Non e' una risposta: le tessere non sono cliccabili durante la revisione e restano com'erano.
    openReview() {
        if (!this.isGameActive || this.reviewing) return;
        this.reviewing = true;
        this.isGameActive = false;
        this.btnReview.style.display = 'none';
        this.btnAdminSkip.style.display = 'none';
        this.gameScreen.style.display = 'none';
        this.demoOverlay.style.display = 'flex';
        this.demoOverlay.classList.add('reviewing');
        this.btnReplay.style.display = 'none';
        this.btnReviewBack.style.display = 'inline-block';
        this.createDemoCouple();
        this.demoCouple.setAnimationClass('dancing');
        this.progressBar.style.width = '0%';
        const realMs = sequenceDurationMs(this.currentSequence);
        this.demoLevelInfo.textContent = `Livello ${this.currentLevel} - Rivedi la sequenza (${Math.ceil(realMs / 1000)}s)`;
        this.startDemoTimer(realMs);
        const t = gSetTimeout(() => {
            this.runSequence(this.demoCouple, this.currentSequence, 0, () => {
                this.stopDemoTimer();
                const t2 = gSetTimeout(() => this.closeReview(), 600);
                this.sequenceTimeouts.push(t2);
            });
        }, 400);
        this.sequenceTimeouts.push(t);
    }

    closeReview() {
        if (!this.reviewing) return;
        this.reviewing = false;
        // solo i timer della demo: le tessere hanno finito e ballano sul posto (animazione CSS)
        this.sequenceTimeouts.forEach(timeout => gClearTimeout(timeout));
        this.sequenceTimeouts = [];
        if (this.demoCouple) this.demoCouple.clearInternalTimers();
        if (this.demoTimerInterval) { gClearInterval(this.demoTimerInterval); this.demoTimerInterval = null; }
        this.demoOverlay.classList.remove('reviewing');
        this.demoOverlay.style.display = 'none';
        this.btnReplay.style.display = '';
        this.btnReviewBack.style.display = 'none';
        this.gameScreen.style.display = 'flex';
        this.remeasureAllCouples();
        this.isGameActive = true;
        this.btnReview.style.display = 'inline-block';
        if (this.isAdminPlayer()) this.btnAdminSkip.style.display = 'block';
    }

    handleTileClick(tileId) {
        if (!this.isGameActive) return;
        if (this.btnReview) this.btnReview.style.display = 'none';      // V28
        this.btnAdminSkip.style.display = 'none';
        if (this.gameStatus) this.gameStatus.textContent = '';   // V23: « CLICCA… » restait affiche sous le resultat

        this.isGameActive = false;
        this.isPlaying = false;

        // V44: alla risposta la musica non si ferma piu' di colpo: scende al 50 % e continua
        this.fadeMusic(MUSIC_VOL.result);

        // V6 PRO: Arreter les animations des danseurs
        this.couples.forEach(c => c.stopAnimations());

        console.log('Clicked tile:', tileId, 'Correct tile:', this.correctTileId);

        const tile = document.getElementById(`tile-${tileId}`);
        const resultContent = document.getElementById('result-content');
        // nome del giocatore nei messaggi (testo protetto: finisce dentro innerHTML)
        // V44: titolo del risultato — la parola (nel colore del risultato), poi a capo il nome del giocatore
        // con un colore e un carattere suoi (classe player-name): si stacca dalle parole intorno
        const safeName = (this.playerName || '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
        const title = (word, emoji) => safeName
            ? `${word}, <span class="who-line"><span class="player-name">${safeName}!</span>${emoji ? ' ' + emoji : ''}</span>`
            : `${word}!${emoji ? ' ' + emoji : ''}`;
        this.btnResultBoard.style.display = 'none';

        if (tileId === this.correctTileId) {
            // VICTOIRE - V6 PRO: Feu d'artifice + messages italiens
            tile.classList.add('selected-correct');

            // V44: fuochi d'artificio dietro il riquadro (piu' fitti dopo l'ultimo livello)
            this.launchFireworks(this.currentLevel >= CONFIG.MAX_LEVEL);

            // V39: punteggio — 1 punto per livello superato, -0,25 per errore in questo livello, al massimo -0,5
            const gained = this.adminSkipping ? 0 : levelPoints(this.levelErrors || 0);
            this.adminSkipping = false;
            this.score = (this.score || 0) + gained; this.levelErrors = 0;
            this.updateScoreDisplay();
            // V42: «+1 punto» al singolare quando il guadagno e' esattamente 1
            const gainedTxt = `<p class="score-gained">+${fmtScore(gained)} ${gained === 1 ? 'punto' : 'punti'} · Score: ${fmtScore(this.score)}</p>`;
            // V22: progresso salvato in DB
            this.saveProgress(this.currentLevel >= CONFIG.MAX_LEVEL ? 1 : this.currentLevel + 1, this.currentLevel >= CONFIG.MAX_LEVEL);
            if (this.currentLevel >= CONFIG.MAX_LEVEL) {
                this.result.className = 'complete';
                this.markGameFinished();        // V44: d'ora in poi la classifica si apre anche dal menu
                resultContent.innerHTML = `
                    <h2 style="color: #ffd700;">${title('CONGRATULAZIONI', '🎉')}</h2>
                    <p><strong>Hai vinto!</strong> Hai completato tutti i ${CONFIG.MAX_LEVEL} livelli!</p>
                    ${gainedTxt}
                    <p class="level-info">Sei un vero campione della Pizzica! 🏆</p>
                    <p class="board-invite">Guarda la classifica: il tuo punteggio accanto a quello di tutti gli altri giocatori.</p>
                `;
                this.btnNextLevel.style.display = 'none';
                this.btnRetryDemo.style.display = 'none';
                this.btnShowError.style.display = 'none';
                this.btnResultBoard.style.display = 'inline-block';
                this.btnRestart.style.display = 'inline-block';
                this.btnRestart.textContent = 'GIOCA ANCORA';
            } else {
                this.result.className = 'win';
                resultContent.innerHTML = `
                    <h2 style="color: #00ff00;">${title(COMPLIMENTI[(this.currentLevel - 1) % COMPLIMENTI.length], '🎊')}</h2>
                    <p><strong>Hai vinto!</strong> Livello ${this.currentLevel} completato, bravissimo/a!</p>
                    ${gainedTxt}
                    <p class="level-info">Prossimo: Livello ${this.currentLevel + 1} - ${LEVELS[this.currentLevel + 1].name}</p>
                    <p style="color: var(--neon-cyan); font-size: 0.9rem;">${LEVELS[this.currentLevel + 1].music}</p>
                `;
                this.btnNextLevel.style.display = 'inline-block';
                this.btnRetryDemo.style.display = 'none';
                this.btnShowError.style.display = 'none';
                this.btnRestart.style.display = 'inline-block';
                this.btnRestart.textContent = 'RICOMINCIA';
            }

            this.result.style.display = 'block';

        } else {
            // ECHEC - Forcer la revision de la demo
            tile.classList.add('selected-wrong');
            document.getElementById(`tile-${this.correctTileId}`).classList.add('selected-correct');

            this.levelErrors = (this.levelErrors || 0) + 1;     // V39: conta per il livello in corso (si rigioca lo stesso)
            // V6 PRO: Stocker la selection de l'utilisateur pour l'analyse d'erreur
            this.userSelectedTileId = tileId;

            this.playBoo();                 // V44: il pubblico fischia
            this.result.className = 'lose';
            resultContent.innerHTML = `
                <h2 style="color: #ff0000;">${title('SBAGLIATO', '')}</h2>
                <p>La coppia corretta era la n. ${this.correctTileId + 1}</p>
                <p class="level-info">Rivedi il modello per riprovare!</p>
            `;
            // Afficher le bouton pour comprendre l'erreur
            this.btnShowError.style.display = 'inline-block';
            this.btnNextLevel.style.display = 'none';
            this.btnRetryDemo.style.display = 'inline-block';
            this.btnRestart.style.display = 'none';
            this.result.style.display = 'block';
        }
    }

    nextLevel() {
        if (this.currentLevel >= CONFIG.MAX_LEVEL || this.interludeDone) return;
        const done = this.currentLevel;
        this.currentLevel++;
        this.result.style.display = 'none';
        this.stopFireworks();
        this.btnNextLevel.style.display = 'none';
        this.btnRetryDemo.style.display = 'none';

        this.updateLevelDisplay();

        // V23: plus d'eclair de l'accueil (0,5 s avec un PLAY cliquable, qui pouvait lancer deux
        // demos a la fois). Entre deux niveaux: l'INTERMEZZO — deux lignes qui donnent envie de
        // continuer, sur la musique du niveau qui arrive. Un toucher, ou la fin du temps de
        // lecture, lance la demo.
        this.gameScreen.style.display = 'none';
        this.homeScreen.style.display = 'none';
        this.btnPlay.disabled = true;
        this.isGameActive = false;
        this.isPlaying = false;
        document.querySelectorAll('.tile').forEach(t => {
            t.classList.remove('selected-correct', 'selected-wrong', 'disco-active');
        });
        this.playLevelMusic();
        this.musicPrimed = true;
        preloadDances();
        this.showInterlude(done, () => this.startDemo());
    }

    // ========================================
    // V23: INTERMEZZO entre deux niveaux
    // ========================================
    showInterlude(levelDone, onDone) {
        const text = INTERMEZZI[levelDone - 1];
        if (!this.interlude || !text) { onDone(); return; }
        const next = LEVELS[levelDone + 1];
        document.getElementById('interlude-level').textContent = next
            ? `Livello ${levelDone + 1} · ${next.name}`
            : `${CONFIG.MAX_LEVEL} livelli su ${CONFIG.MAX_LEVEL}`;
        document.getElementById('interlude-text').textContent = text;
        // V43: il proverbio del livello appena superato (uno per livello, tutti diversi)
        const prov = PROVERBI[levelDone - 1] || '';
        const provEl = document.getElementById('interlude-proverb');
        if (provEl) { provEl.textContent = prov ? `«${prov}»` : ''; provEl.style.display = prov ? 'block' : 'none'; }
        // les deux danseurs, sur le pas d'attente (meme sprites que dans le jeu)
        const box = document.getElementById('interlude-dancers');
        box.innerHTML = '';
        ['man', 'woman'].forEach(role => {
            const img = document.createElement('img');
            img.src = moveImg(role, 'IDLE'); img.alt = ''; img.className = 'interlude-dancer';
            box.appendChild(img);
        });
        const words = (prov + ' ' + text).trim().split(/\s+/).length;
        this.interludeMs = Math.max(CONFIG.INTERLUDE_MIN, Math.min(CONFIG.INTERLUDE_MAX,
            CONFIG.INTERLUDE_BASE + words * CONFIG.INTERLUDE_PER_WORD));
        this.interludeDone = onDone;
        this.interludeShownAt = gNow();
        this.interlude.style.display = 'flex';
        this.armInterlude();
    }

    // lance (ou relance au retour de l'arriere-plan) le temps de lecture et sa barre
    armInterlude() {
        const bar = document.getElementById('interlude-bar');
        bar.style.transition = 'none'; bar.style.width = '0%';
        void bar.offsetWidth;
        bar.style.transition = `width ${this.interludeMs}ms linear`; bar.style.width = '100%';
        gClearTimeout(this.interludeTimer);
        this.interludeTimer = gSetTimeout(() => this.closeInterlude(), this.interludeMs);
    }

    // un toucher passe l'intermezzo; les 450 premieres ms sont ignorees pour qu'un double
    // toucher sur « LIVELLO SUCCESSIVO » ne le fasse pas disparaitre aussitot
    skipInterlude() {
        if (!this.interludeDone || gNow() - this.interludeShownAt < 450) return;
        this.closeInterlude();
    }

    closeInterlude() {
        const done = this.interludeDone;
        if (!done) return;
        this.interludeDone = null;
        gClearTimeout(this.interludeTimer); this.interludeTimer = null;
        this.interlude.style.display = 'none';
        document.getElementById('interlude-dancers').innerHTML = '';
        done();
    }

    restartGame() {
        // V23: apres le 15e niveau, le dernier intermezzo salue le joueur par-dessus le menu
        const finished = this.result.className === 'complete';
        this.currentLevel = 1;
        this.score = 0; this.levelErrors = 0;     // V39: si riparte dal livello 1, quindi da 0 punti
        this.result.style.display = 'none';
        this.stopFireworks();
        this.btnNextLevel.style.display = 'none';
        this.btnRetryDemo.style.display = 'none';
        this.stopAllAudio();
        this.deactivateSpotlights();

        // Retour a l'ecran d'accueil
        this.gameScreen.style.display = 'none';
        this.homeScreen.style.display = 'flex';
        document.body.classList.remove('in-game');   // V39

        this.updateLevelDisplay();
        this.resetGameState();
        this.isPlaying = false;
        this.playHomeMusic();
        this.showPlayerScore();                   // V44: punteggio e pulsanti del menu (classifica, nuova partita)
        if (finished) { this.result.className = ''; this.showInterlude(CONFIG.MAX_LEVEL, () => {}); }
    }

    resetGameState() {
        this.btnPlay.disabled = false;
        this.isGameActive = false;
        this.isPlaying = false;
        this.statusText.textContent = 'Premi PLAY per iniziare';

        document.querySelectorAll('.tile').forEach(t => {
            t.classList.remove('selected-correct', 'selected-wrong', 'disco-active');
        });

        this.createPreviewCouple();
    }

    // ========================================
    // V6 PRO: COMPARAISON D'ERREUR
    // ========================================
    showErrorComparison() {
        // Cacher le resultat, afficher la comparaison
        this.result.style.display = 'none';
        this.comparisonOverlay.style.display = 'flex';

        // Annuler toutes sequences en cours
        this.cancelAllSequences();

        // Recuperer les sequences
        const correctSeq = this.allSequences[this.correctTileId];
        const userSeq = this.allSequences[this.userSelectedTileId];

        console.log('=== COMPARAISON ===');
        console.log('Correct:', this.seqToString(correctSeq));
        console.log('User:', this.seqToString(userSeq));

        // Trouver le premier point de divergence
        let divergenceIndex = -1;
        for (let i = 0; i < Math.max(correctSeq.length, userSeq.length); i++) {
            if (correctSeq[i] !== userSeq[i]) {
                divergenceIndex = i;
                break;
            }
        }

        console.log('Divergence at index:', divergenceIndex);

        // Creer les couples pour la comparaison
        this.comparisonDemoCouple = new Couple(this.comparisonDemo, 'comp-demo', true, this.currentLevel);
        this.comparisonUserCouple = new Couple(this.comparisonUser, 'comp-user', true, this.currentLevel);

        // Message initial
        this.comparisonMessage.textContent = 'Osserva attentamente le due sequenze...';
        // V23: « Ripeti l'errore » n'apparait qu'une fois l'erreur montree (il etait cliquable des
        // l'ouverture, avec les donnees de l'analyse precedente); l'ecran repart du haut
        this.btnComparisonReplay.style.display = 'none';
        this.divergenceData = null;
        if (this.divergenceNotice) this.divergenceNotice.style.display = 'none';
        this.setComparisonLabels(' ', ' ', '', '');
        this.comparisonOverlay.scrollTop = 0;

        // Jouer la musique
        this.playLevelMusic();

        // Countdown de 3 secondes — V23: annulable (« Coraggio » pendant le compte ne laisse plus rien tourner)
        this.startCountdown(() => this.playComparisonSequences(correctSeq, userSeq, divergenceIndex));
    }

    playComparisonSequences(correctSeq, userSeq, divergenceIndex) {
        // Jouer les sequences jusqu'au point de divergence
        this.runComparisonSync(correctSeq, userSeq, 0, divergenceIndex);
    }

    runComparisonSync(correctSeq, userSeq, currentIndex, divergenceIndex) {
        // Si on a atteint le point de divergence, montrer la difference
        if (currentIndex >= divergenceIndex) {
            this.showDivergence(correctSeq, userSeq, divergenceIndex);
            return;
        }

        // Jouer le meme etat sur les deux couples
        const state = correctSeq[currentIndex];
        // V22: sotto ogni carreau il nome dello stato in corso (identico fino alla divergenza)
        this.setComparisonLabels(this.stepLabel(correctSeq, currentIndex), this.stepLabel(correctSeq, currentIndex), '', '');
        const duration1 = this.comparisonDemoCouple.transitionTo(state);
        const duration2 = this.comparisonUserCouple.transitionTo(state);
        const maxDuration = Math.max(duration1, duration2);

        // Continuer apres la transition
        const timeout = gSetTimeout(() => {
            this.runComparisonSync(correctSeq, userSeq, currentIndex + 1, divergenceIndex);
        }, maxDuration);

        this.sequenceTimeouts.push(timeout);
    }

    showDivergence(correctSeq, userSeq, divergenceIndex) {
        // LES SEQUENCES SE SONT ARRETEES AU POINT DE DIVERGENCE
        // Stocker les donnees pour le replay — V23: avec la position des deux couples a cet
        // instant, pour que « Ripeti l'errore » reparte vraiment du meme endroit
        const snap = c => c ? { wheelAngle: c.wheelAngle, close: c.radius === c.radiusClose, state: c.currentState, turns: { ...c.danceTurns } } : null;
        this.divergenceData = { correctSeq, userSeq, divergenceIndex,
            demoSnap: snap(this.comparisonDemoCouple), userSnap: snap(this.comparisonUserCouple) };

        // Arreter la musique pour l'effet dramatique
        this.pauseMusic();

        // Arreter toutes les animations des danseurs
        if (this.comparisonDemoCouple) {
            this.comparisonDemoCouple.stopAnimations();
        }
        if (this.comparisonUserCouple) {
            this.comparisonUserCouple.stopAnimations();
        }

        // Cacher le bouton replay initialement
        this.btnComparisonReplay.style.display = 'none';

        // Message vide au debut
        this.comparisonMessage.innerHTML = ``;

        // V8: fenetres derivees des durees reelles des etats (G=2800, H=3000...)
        this.playDivergentStates(correctSeq, userSeq, divergenceIndex, 0);
    }

    /**
     * V8: joue l'etat divergent cote demo puis cote joueur, en attendant a
     * chaque fois la duree REELLE retournee par transitionTo (les croisements
     * G/H durent plus que les 2500ms historiques). Tous les timeouts sont
     * traques dans sequenceTimeouts pour etre annulables.
     */
    // V22: etichette (stato della macchina) sotto i due carreaux
    setComparisonLabels(demoText, userText, demoCls, userCls) {
        const d = document.getElementById('comparison-label-demo'), u = document.getElementById('comparison-label-user');
        if (d) { d.textContent = demoText; d.className = 'comparison-label ' + (demoCls || ''); }
        if (u) { u.textContent = userText; u.className = 'comparison-label ' + (userCls || ''); }
    }

    playDivergentStates(correctSeq, userSeq, divergenceIndex, startDelay) {
        const notice = this.divergenceNotice;
        const setNotice = (html, cls) => {
            if (!notice) return;
            notice.className = cls || '';
            notice.innerHTML = '<span class="eccolo">ECCOLO!</span>' + html;
            notice.style.display = 'block';
        };

        // 1) MOMENT DE LA DIVERGENCE: notice en bas + les deux danses se
        //    FIGENT pendant 2 secondes pour que le joueur voie ou ca se joue
        const tFreeze = gSetTimeout(() => {
            if (this.comparisonDemoCouple) this.comparisonDemoCouple.stopAnimations();
            if (this.comparisonUserCouple) this.comparisonUserCouple.stopAnimations();

            this.eccoMessage.style.display = 'block';
            const tHide = gSetTimeout(() => {
                this.eccoMessage.style.display = 'none';
            }, 600);
            this.sequenceTimeouts.push(tHide);

            this.comparisonMessage.innerHTML = ``;
            setNotice(`⚠ <strong>QUI le due sequenze si separano</strong> — movimento n. ${this.divergenceMoveNumber(correctSeq, userSeq, divergenceIndex)}.<br>Prima quella giusta, poi la tua.`, 'notice-warn');
            this.setComparisonLabels(this.stepLabel(correctSeq, divergenceIndex), this.stepLabel(userSeq, divergenceIndex), 'label-ok', 'label-bad');
            this.scrollComparisonToEnd();
        }, startDelay + 500);
        this.sequenceTimeouts.push(tFreeze);

        // 2) apres 2 secondes de pause: la sequence ORIGINALE, un seul etat
        const tDemo = gSetTimeout(() => {
            if (!this.comparisonDemoCouple) return;
            setNotice(`✓ <strong>SEQUENZA CORRETTA</strong>: ${this.getStateName(correctSeq[divergenceIndex])}`, 'notice-ok');

            let demoDur = CONFIG.MOVE_DURATION;
            if (divergenceIndex < correctSeq.length) {
                demoDur = this.comparisonDemoCouple.transitionTo(correctSeq[divergenceIndex]);
            }

            // 3) puis la sequence CHOISIE PAR LE JOUEUR, un seul etat
            const tUser = gSetTimeout(() => {
                if (this.comparisonDemoCouple) {
                    this.comparisonDemoCouple.stopAnimations();
                }
                if (!this.comparisonUserCouple) return;
                setNotice(`✗ <strong>LA TUA SCELTA</strong>: ${this.getStateName(userSeq[divergenceIndex])}`, 'notice-bad');

                let userDur = CONFIG.MOVE_DURATION;
                if (divergenceIndex < userSeq.length) {
                    userDur = this.comparisonUserCouple.transitionTo(userSeq[divergenceIndex]);
                }

                const tEnd = gSetTimeout(() => {
                    const correctStateName = this.getStateName(correctSeq[divergenceIndex]);
                    const userStateName = this.getStateName(userSeq[divergenceIndex]);

                    this.comparisonMessage.innerHTML = `
                        <strong>DIFFERENZA TROVATA!</strong><br>
                        ✓ Sequenza corretta: <span style="color: #00ff00;">${correctStateName}</span><br>
                        ✗ Tua scelta: <span style="color: #ff4444;">${userStateName}</span><br>
                        <span style="font-size: 0.9rem; color: #aaa;">Osserva bene la differenza!</span>
                    `;
                    setNotice(`✓ <span style="color:#00ff00">${correctStateName}</span> &nbsp;—&nbsp; ✗ <span style="color:#ff6666">${userStateName}</span>`, '');

                    if (this.comparisonUserCouple) {
                        this.comparisonUserCouple.stopAnimations();
                    }
                    this.btnComparisonReplay.style.display = 'inline-block';
                    this.scrollComparisonToEnd();
                }, userDur + 250);
                this.sequenceTimeouts.push(tEnd);
            }, demoDur + 250);
            this.sequenceTimeouts.push(tUser);
        }, startDelay + 500 + CONFIG.DIVERGENCE_PAUSE);
        this.sequenceTimeouts.push(tDemo);
    }

    // V23: sur un petit ecran, l'avviso et les boutons (en bas) viennent a l'ecran tout seuls
    scrollComparisonToEnd() {
        const o = this.comparisonOverlay;
        if (o && o.scrollHeight > o.clientHeight + 2) o.scrollTo({ top: o.scrollHeight, behavior: 'smooth' });
    }

    replayDivergence() {
        if (!this.divergenceData) return;

        const { correctSeq, userSeq, divergenceIndex } = this.divergenceData;

        // Cacher le bouton pendant le replay
        this.btnComparisonReplay.style.display = 'none';

        // Message vide
        this.comparisonMessage.innerHTML = ``;

        // V23: les deux couples REVIENNENT a la position exacte d'avant la divergence (angle de la
        // roue et rayon memorises par showDivergence). Avant, on rejouait seulement l'etat precedent
        // sur place: apres un demi-tour ou un quart de tour, l'erreur repartait d'un autre endroit.
        const { demoSnap, userSnap } = this.divergenceData;
        const rewind = (c, s) => {
            if (!c || !s) return;
            c.stopAnimations();
            c.currentState = s.state;
            c.wheelAngle = s.wheelAngle;
            c.radius = s.close ? c.radiusClose : c.radiusFar;
            if (s.turns) c.danceTurns = { ...s.turns };      // V24: «Ripeti l'errore» riparte con gli stessi passi
            c.applyDance(c.danceKeyFor(s.state));
            c.applyPosition(false, CONFIG.REWIND_DURATION);
        };
        rewind(this.comparisonDemoCouple, demoSnap);
        rewind(this.comparisonUserCouple, userSnap);
        if (this.divergenceNotice) this.divergenceNotice.style.display = 'none';
        this.setComparisonLabels(' ', ' ', '', '');

        // V8: meme deroule que showDivergence, fenetres aux durees reelles
        this.playDivergentStates(correctSeq, userSeq, divergenceIndex, CONFIG.REWIND_DURATION);
    }

    // V28: etichetta di un passo nel confronto — i movimenti che contano sono numerati (1, 2, ...),
    // le rotazioni su se stessi no (non contano)
    stepLabel(seq, index) {
        const st = seq[index];
        if (st === undefined || st === null) return this.getStateName(st);
        if (isSelfRotation(st)) return this.getStateName(st);
        return `${moveNumber(seq, index)}. ${this.getStateName(st)}`;
    }

    divergenceMoveNumber(correctSeq, userSeq, index) {
        const seq = index < correctSeq.length ? correctSeq : userSeq;
        return Math.max(1, moveNumber(seq, index) + (index < seq.length && !isSelfRotation(seq[index]) ? 0 : 1));
    }

    getStateName(state) {
        // V12: la divergence peut tomber APRES la fin d'une des deux
        // sequences (l'une continue, l'autre est deja finie)
        if (state === undefined || state === null) {
            return 'Nessun movimento — la sequenza era già finita';
        }
        // V22: vocabolario della macchina a stati (lo stesso del tutorial)
        const names = {
            [STATE.A]: 'Mezzo giro orario',
            [STATE.B]: 'Mezzo giro antiorario',
            [STATE.C]: 'Piroetta (non conta)',
            [STATE.D]: 'Piroetta al centro (non conta)',
            [STATE.E]: 'Avanzata verso il centro',
            [STATE.F]: 'Ritorno indietro',
            [STATE.G]: 'Piroette al centro (non contano)',
            [STATE.K]: 'Quarto di giro orario',
            [STATE.L]: 'Quarto di giro antiorario',
            [STATE.M]: 'Tre quarti di giro orario',
            [STATE.N]: 'Tre quarti di giro antiorario'
        };
        return names[state] || 'Sconosciuto';
    }

    closeComparisonAndRetry() {
        // Fermer la comparaison
        this.comparisonOverlay.style.display = 'none';

        // V12: masquer la notice de divergence
        if (this.divergenceNotice) this.divergenceNotice.style.display = 'none';

        // Nettoyer les couples de comparaison
        // V8: stopper leurs timers internes (etoiles, phases G) AVANT de
        // detacher le DOM, sinon les intervalles tournent pour toujours
        if (this.comparisonDemoCouple) {
            this.comparisonDemoCouple.stopAnimations();
            this.comparisonDemo.innerHTML = '';
            this.comparisonDemoCouple = null;
        }
        if (this.comparisonUserCouple) {
            this.comparisonUserCouple.stopAnimations();
            this.comparisonUser.innerHTML = '';
            this.comparisonUserCouple = null;
        }

        // Annuler les timeouts
        this.cancelAllSequences();

        // Reprendre avec la demo
        this.retryWithDemo();
    }
}

// ============================================
// INITIALISATION
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    window.game = new PizzicaGame();

    // V7: certains Android bloquent l'autoplay de la video d'ambiance tant
    // que l'utilisateur n'a pas interagi. On reessaie a chaque toucher
    // jusqu'a ce que la lecture demarre vraiment.
    const unlockBgVideo = () => {
        const v = document.getElementById('bg-video');
        if (!v || !v.paused) {
            document.removeEventListener('pointerup', unlockBgVideo);
            return;
        }
        v.play().then(() => {
            document.removeEventListener('pointerup', unlockBgVideo);
        }).catch(() => { /* on retentera au prochain toucher */ });
    };
    document.addEventListener('pointerup', unlockBgVideo);
});

// V7: service worker (PWA / Trusted Web Activity pour le Play Store)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
        // V22: aggiornamento automatico — quando un nuovo service worker prende il controllo
        // la pagina si ricarica da sola (una volta), cosi' si vede sempre l'ultima versione
        // V28: CAUSA del ritorno all'inizio dell'introduzione alla prima visita: alla prima apertura la
        // pagina non e' controllata da nessun service worker; quando quello nuovo finisce di installarsi
        // (precache di ~25 file, qualche secondo: il tempo di leggere 4-5 pagine) prende il controllo
        // (clients.claim) -> «controllerchange» -> la pagina si ricaricava da sola: schermo START e
        // introduzione da capo, proprio quando si arrivava allo username. Si ricarica ora solo se la
        // pagina era GIA' controllata (= una versione nuova sostituisce quella vecchia), e mai nel
        // mezzo dell'introduzione o di una partita: in quel caso si aspetta il ritorno al menu.
        const hadController = !!navigator.serviceWorker.controller;
        let reloaded = false;
        // V44: si ricarica solo finche' il giocatore e' ancora sullo schermo START (non se ne accorge). Prima
        // si aspettava il ritorno al menu: appena finita l'introduzione la pagina si ricaricava e rimandava
        // allo schermo START (segnalato il 24/12/2026). Una volta entrati, niente ricarica: i file arrivano
        // comunque dalla rete, e la versione nuova si vede alla prossima apertura.
        const atStart = () => { const s = document.getElementById('start-screen'); return !!s && getComputedStyle(s).display !== 'none'; };
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (!hadController || reloaded || !navigator.serviceWorker.controller) return;
            if (atStart()) { reloaded = true; location.reload(); }
        });
        navigator.serviceWorker.register('sw.js').then((reg) => {
            reg.update().catch(() => {});
            document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
        }).catch(() => {});
    });
}
