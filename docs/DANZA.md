# La danza — note tecniche (V2 → V24)

Questo documento raccoglie **tutti** gli interventi sulla danza dei due personaggi,
dal posizionamento geometrico al rendering degli sprite, fino alla pipeline di motion capture.

## 1. Geometria del riquadro (dove stanno i piedi)

* **V2** — `Couple.computeGeometry()`: i raggi non sono più in px fissi ma in frazione di
  `min(w, h)` del riquadro (`radiusFar = 0.26·s`, `radiusClose = 0.115·s`, `dancerSize = 0.22·s`);
  `remeasure()` ricalcola su resize/rotazione dello schermo.
* **V3** — ancoraggio **per i piedi**: `.dancer-wrapper { top: -size; transform-origin: 50% 100%; }`.
  La catena di trasformazioni (invariata dall'originale) è `rotate(θ) translateY(r) rotate(-θ)` sul
  wrapper, dentro `.couple-wheel` che ruota di `wheelAngle`. Con l'origine in basso-centro il punto
  d'appoggio (scarpe) percorre esattamente il cerchio di raggio `r`.
* **V3** — la guida è un **SVG generato** (`updateGuide()`): cerchio esterno `r = radiusFar`,
  cerchio interno `r = radiusClose`, assi lunghi `2·radiusFar`. Il raggio della guida è quindi
  sempre identico all'orbita dei piedi.
* **V8** — raggio adattivo: `radiusFar = max(0.12·s, min(0.325·s, h/2 − d − 3, w/2 − d/2 − 3))`
  (poi 0.345 in V11): il danzatore in alto (corpo che sale di `d` sopra i piedi) e ai lati non esce mai
  dal riquadro.

## 2. Stati della sequenza e come si muovono

| Stato | Movimento | Animazione del corpo |
|---|---|---|
| C | fermo sul cerchio esterno | **piroetta magica** (`magic-spinning`, un solo giro lento su tutta la durata, stelle) |
| E / F | traslazione radiale (avvicinamento / ritorno) | passo (`translating`), **nessuna rotazione** |
| A / B | mezzo cerchio orario / antiorario | `rotating` = un giro su se stessi calato sulla durata (`--spin-dur`), scia di stelle (`startTrail`) |
| G | incrocio al centro | piroette alternate (`cross-spinning` + `dance-step`), stelle |
| K / L | **quarto di giro** orario / antiorario (V18, `QUARTER_DURATION = 1700 ms`) | come A/B: giro su se stessi + scia; dopo un quarto i danzatori sono sulla linea **orizzontale**, quindi E/F avvengono in orizzontale |

* **V6** — regola: *sul cerchio girano sempre su se stessi, sulle linee no*.
* **V11** — `CIRCLE_DURATION = 2700 ms`; al cambio di senso (A↔B, K↔L, A↔L…, tramite `spinDir()`) **pivot di transizione** di 700 ms
  (`turn-settle`, rotazione standard senza stelle, non è uno stato: `sequenceDurationMs()` lo conta
  ma il giocatore non lo conteggia).
* **V12** — le rotazioni su se stessi non usano più `rotateY` (lo sprite piatto sparisce a 90°) ma uno
  *squeeze* `scaleX` con minimo 0.36 (`dancerFlip`, `magicSpin`, `crossSpin`); le transizioni di roue e
  wrapper usano `cubic-bezier(0.42,0.05,0.58,0.95)` per arresti morbidi.

## 3. Gli sprite (come sono disegnati)

Convenzioni comuni a tutti gli sprite (`scratchpad/normalize_frames.py` / `build_man_sprite.py`):
canvas quadrato 160×160 trasparente, contenuto normalizzato a **156 px di altezza** (bbox unione di
tutte le immagini, soglia alpha > 8), **piedi al bordo inferiore**, WebP animato `libwebp_anim` q≈62,
25 img/s, loop infinito.

### Ballerina
* **V4** — emoji Fluent 3D, normalizzata (`w1/w2`).
* **V7** — emoji **Noto animata 💃** (`emoji_u1f483`, dotLottie fornito dall'owner): resa image per image con
  `lottie-web` in Chromium headless (Playwright, `goToAndStop`), 40 immagini, poi normalizzata → `w3.webp`.

### Ballerino — rig procedurali (V9 → V15)
Disegnati con PIL a 3× e ridotti (`draw_man*.py`): arti come linee spesse con contorno, testa,
camicia/gilet/fascia. Evoluzione dei difetti segnalati:
* **V9** — passi con piedi fissi (baseline costante 402 px); braccia a pendolo.
* **V11** — braccia spalla+gomito pilotate da sinusoidi **sfasate** (il gomito segue in ritardo):
  eliminato lo scatto `up = sin>0` che dava l'effetto "robotico".
* **V13** — vero gioco di gambe: ginocchio avanti, piede ripiegato, gamba d'appoggio che spinge, +10 %.
* **V14** — imitazione della ballerina (analisi numerica delle sue 40 immagini: larghezza gambe stabile
  ≈100 px, corpo che oscilla lateralmente): sway ampio, un braccio alzato / uno teso (IK a 2 segmenti,
  legge dei coseni), passi laterali, **scarpe sempre orizzontali verso l'esterno**.
* **V15** — archi continui delle mani, colpo di polso, **mani vere** (palmo, 4 dita, pollice), anche a otto.

Verdetto dell'owner: nessun rig procedurale è "umano". Da qui il cambio di metodo.

### Ballerino — motion capture (V16)
`scratchpad/bvh_dancer.py`, dati **CMU Graphics Lab Motion Capture Database** in formato BVH
(mirror GitHub `una-dinosauria/cmu-mocap`, 120 img/s, skeleton `Hips … LeftHand/RightHand … LeftFoot/RightFoot`).

1. **Parse BVH** — gerarchia (`ROOT/JOINT/End Site`, `OFFSET`, `CHANNELS`) + blocco `MOTION`.
2. **Cinematica diretta** — per ogni giunto `p = p_parent + R_parent·(offset + t)`, `R = R_parent·R_local`,
   con `R_local = Π R_axis(angle)` nell'ordine dei canali.
3. **Vista frontale stabile** — per ogni immagine l'asse laterale del bacino (`RightUpLeg − LeftUpLeg`,
   proiettato sul piano XZ) viene ruotato attorno a Y per allinearlo a X: il danzatore è sempre visto di
   fronte anche quando gira su se stesso; le posizioni sono relative a `Hips`.
4. **Ricerca del loop** — su una finestra di `L = 1.6 s·fps` immagini si minimizza
   `‖pose_i − pose_j‖ + 2·‖vel_i − vel_j‖` diviso per l'energia media del movimento (loop pulito **e**
   ricco). Il segmento scelto viene ricampionato a 40 immagini con interpolazione lineare.
5. **Rendering** — scala: altezza mediana piedi→testa del segmento ×1.12 = 100 unità; i piedi sono
   normalizzati al suolo (`min(LeftFoot.y, RightFoot.y)` = ground) per garantire il contatto con il
   cerchio; ordine di disegno per profondità (`z` di gambe/braccia, corpo al centro); camicia/gilet/fascia
   costruiti dalle spalle e dalle anche reali; mani orientate lungo l'avambraccio; scarpe orizzontali
   verso l'esterno (lato dedotto dall'ordine delle spalle a schermo).

Sequenze provate: 55_01 *dance, whirl* (scelta, `m9`), 60_01/61_02 *salsa*, 93_05 *charleston*,
05_12 *arms held high*, 90_30 *russian dance*, 49_02, 05_10.

## 4. Coreografie variabili (V17)

Obiettivo: il giocatore non deve vedere sempre la stessa danza. Base preservata, variazioni da mocap.

* `CHOREO` in `game.js`: per ogni ruolo una lista di **varianti** (sprite WebP), e per ogni fascia di
  livello un **piano**: la danza propria della fascia, intercalata da riprese delle danze delle fasce
  precedenti per 5–10 s. Il piano è una lista di segmenti `(variante, durata)` generata in modo
  deterministico dal livello.
* Un **orologio globale** (`choreoStart`) parte ad ogni fase di gioco; ogni 250 ms ogni `Couple`
  calcola la variante corrente `variantAt(role, level, elapsed)` e, se cambia, sostituisce `img.src`.
  Tutti i riquadri leggono lo stesso orologio: la coreografia è **identica** ovunque e non può
  tradire il riquadro corretto.
* Ballerina: variante 0 = emoji Noto (base preservata), varianti 1–3 = danze mocap (*whirl* 55_01 —
  le stesse rotazioni su se stessa del ballerino —, *salsa* 61_02, *charleston* 93_04) rese con la
  stessa pipeline ma con il **modello femminile** (abito rosso svasato, capelli lunghi, tacchi, fiore).
* Ballerino: variante 0 = *whirl*, 1 = *salsa* 61_02, 2 = *charleston*, 3 = *salsa* 60_01.
* **V18** — piani per fascia `CHOREO.tiers`: Principiante `[base, variazione]`, Intermedio `[propria, base, …]`,
  Avanzato `[propria, tutte le precedenti]`; danza propria 5–8 s, riprese 4–6,5 s: la danza cambia **a ogni livello**.

## 5. Matrice stato → movimento (V19)

La coreografia a tempo (V17/V18) è sostituita da una **matrice**: `DANCE_MAP[role][key]` con
`key ∈ {REST, E_V, F_V, E_H, F_H, A, B, K, L, G, PIVOT, IDLE}`. `Couple.danceKeyFor(state)` deduce la
chiave dallo stato e dall'orientamento della roue (`wheelAngle mod 180 == 90` → linea orizzontale);
`applyDance(key)` cambia lo sprite (`img.src`) all'inizio di ogni stato (il pivot ha il suo mouvement).
La matrice è caricata da `/dance-config.json` (radice del sito, `no-store`) e amministrata da `admin.html`
(token → `POST /api/dance-config`, validazione delle chiavi/valori lato server). Movimenti disponibili:
lui `m9` whirl, `m10` salsa 61_02, `m11` charleston, `m12` salsa 60_01; lei `w4` whirl, `w5` salsa,
`w6` charleston (tutti da vera motion capture, stesso modello disegnato).

## 6. La pizzica (V20) — che cos'è, come si muove, come l'abbiamo costruita

**Cosa dicono le fonti** (tradizione salentina, «pizzica pizzica» / ronda):
* **Piedi**: passo base *saltellato* sul tempo del tamburello (2/4 veloce, 120–140 bpm): il peso passa da un
  piede all'altro con piccoli **saltelli** e battute di punta/tallone, piedi vicini al suolo, ginocchia elastiche;
  frequenti **giri su se stessi** e cambi di fronte.
* **Braccia**: **aperte e alte**, spesso sopra la spalla, polsi che ruotano; l'uomo tiene le braccia larghe (a volte
  batte le mani o le porta ai fianchi), la donna tiene e fa ondeggiare il **fazzoletto** con una mano,
  con l'altra solleva o accompagna la gonna.
* **Coppia**: non si tocca mai; si avvicina e si allontana (il *corteggiamento*), gira attorno all'altro nella
  *ronda* formata dal pubblico che batte le mani — esattamente la struttura del gioco (cerchio, avvicinamenti,
  incroci, pubblico che applaude).

**Come l'abbiamo realizzata restando su movimenti umani reali**: la base CMU non contiene pizzica. Abbiamo quindi
**composto** due catture reali (`bvh_dancer.py --upper`): il **bacino e le gambe** vengono da 49_02
(*jump up and down, hop on one foot* — i saltelli), il **busto e le braccia** da 55_01 (*dance, whirl* — braccia
alte e giri su se stessi), riscalate all'altezza del clip delle gambe; la testa segue il rimbalzo del bacino.
Per la ballerina si aggiunge il **fazzoletto** bianco nella mano più alta (`--hanky`). Sprite: `m13` / `w7`.
Il tempo del loop resta 1,6 s (≈ 2 saltelli per ciclo).

**Salsa b rallentata e senza giri (V20)**: la boucle scelta in origine dentro 61_02 conteneva **un giro e mezzo reale**
del ballerino (564° di rotazione del bacino in 1,6 s); raddrizzato fronte camera, sembrava «un matto che gira a velocità
folle». `find_loop` accetta ora l'opzione `--maxyaw 50`: le finestre in cui il bacino ruota più di 50° sono escluse, e tra
le altre si tiene una boucle energica (≥ 55 % dell'energia massima) che si richiude bene. La boucle scelta (frame 312,
49° di rotazione) è ricampionata su 80 immagini a 25 img/s (`--nout 80`), cioè ×0,5 della velocità reale.
Stesso filtro per la salsa d (60_01): la vecchia boucle conteneva mezzo giro (165°), la nuova 18°.

**Foulard della pizzica (V20)**: un **foulard lungo** (58 % dell'altezza), bianco con bordo rosso, tenuto nella mano più
alta per tutta la boucle. Non è disegnato con una formula ma **simulato fisicamente** (`simulate_scarf`, motore a corda di
Verlet come nei giochi): 20 punti legati da vincoli di lunghezza, il primo inchiodato alla mano (posizione reale della mano
nella capture, compresa l'altezza del bacino durante i saltelli); gravità ridotta (seta), attrito dell'aria anisotropo (il
nastro resiste allo spostamento perpendicolare e quindi **fila nella scia della mano**), leggera rigidità di flessione e
vincoli anti-forcina (non si ripiega in pallina), un flottement periodico. La simulazione gira per 6 boucle e si tiene
l'ultima; gli ultimi 40 % vengono fusi con la boucle precedente per un loop senza cucitura. Lo sprite è normalizzato sul
**corpo solo** (bbox senza foulard) per restare alto quanto gli altri.

**Charleston c (V20)**: stesso filtro `--maxyaw 50` e velocità ×0,6 (`--nout 64`).

**Transizione fluida fra le danze (V20)**: ogni cambio di sprite in `Couple.applyDance` è un **fondu enchaîné** di
`CONFIG.DANCE_FADE` = 700 ms: l'immagine del movimento precedente resta come *fantasma* (`img.dancer-ghost`, stesse
animazioni CSS e stessa fase perché le classi di animazione sono appena state azzerate) e la sua opacità scende a 0
mentre quella del nuovo movimento sale da 0 a 1. Il fantasma è poi rimosso. Identico nelle quattro tessere.

**Cache**: gli sprite hanno `Cache-Control: max-age=86400`; quando un movimento cambia, il file prende un **nuovo nome**
(`m10b.webp`…) altrimenti i browser mostrano per 24 h la vecchia animazione.

**Foulard in tutte le danze di lei (V20)**: il foulard simulato è ora presente in **ogni** movimento della ballerina
(`--hanky` su whirl 55_01 → `w4b`, salsa 61_02 → `w5c`, charleston 93_04 → `w6c`, pizzica → `w7c`): nel whirl fila in
lunghe arabesche dietro la mano alta, nella salsa e nel charleston pende e ondeggia. Stessa fisica, stessi parametri.

## 7. Motore di movimenti da video e sincronizzazione al tempo (V21)

**Perché**: la libreria CMU non contiene pizzica. I passi reali si trovano nei tutorial video. Il motore V21
(`video_dancer.py`) li trasforma in animazioni del gioco, senza toccare le danze precedenti.

**Pipeline**
1. *Video → posa 3D*: MediaPipe PoseLandmarker (modello *full*) su ogni immagine → 33 punti 3D (`pose_extract.py`).
   Sorgenti: «Pizzica Pizzica Step by step Training» (un solo ballerino, camera fissa, 4 min) e «Tutorial 8 passi
   fondamentali nella pizzica» (1 min). Il video di gruppo «10 passi» era troppo confuso (più persone, camera mobile).
2. *Posa → scheletro del gioco*: lissage Savitzky–Golay (0,17 s), stesse chiavi dei BVH (Hips, Neck, Head, braccia,
   gambe), orientamento fronte camera (`front_view`), scala all'altezza standard. I punti 3D di MediaPipe sono centrati
   sul bacino: il **salto** si ricostruisce dal movimento verticale del bacino nell'*immagine* (camera fissa), convertito
   in metri con la lunghezza del tronco.
3. *Ciclo di passo*: autocorrelazione dell'altezza relativa dei piedi → periodo del passo (1,20 s nel training video,
   1,40 s nel tutorial). Una boucle = 2 cicli (sinistra-destra × 2) = **4 battiti**.
4. *Selezione dei passi*: finestre senza rotazione del corpo (> 40° escluse), buona chiusura, energia sufficiente, e
   **distinte** fra loro per firma (altezza dei polsi, apertura e alzata dei piedi, ampiezza laterale, salto). Chiusura
   della boucle: gli ultimi 22 % scivolano verso il periodo precedente.
5. *Resa*: stessi renderer (`render`, `render_woman`), foulard simulato per lei (§6), normalizzazione sul corpo.

**Catalogo V21** (identificativo lui / lei, sorgente, istante):
| Passo | Lui | Lei | Sorgente | t |
|---|---|---|---|---|
| f — braccia al cielo | m14 | w8 | training | 131,5 s |
| g — passo laterale | m15 | w9 | training | 90,3 s |
| h — mani ai fianchi | m16 | w10 | training | 165,9 s |
| i — fianchi e piede alzato | m17 | w11 | training | 45,7 s |
| j — braccia alte, spostamento | m18 | w12 | tutorial 8 passi | 26,0 s |
| k — saltello puntato | m19 | w13 | tutorial 8 passi | 32,9 s |
| l — MEDLEY continuo | m20 | w14 | tutti | — |

**Tempo**: il tempo di ogni musica è misurato sul file (flusso spettrale + autocorrelazione, `bpm.py`):
Pizzicarella 95,7 bpm (primo battito a 0,255 s), Pizzica Tarantata 99,4 bpm (0,511 s), Pizzica Salento BTQ 95,7 bpm
(0,325 s dopo il taglio dei primi 7 s). Gli sprite «a tempo» esistono in due versioni, `<id>@96.webp` (62 immagini
a 25 img/s = 2,48 s ≈ 96,8 bpm) e `<id>@99.webp` (61 immagini = 2,44 s ≈ 98,4 bpm); `moveImg` sceglie in base alla
musica del livello (`TEMPO[audioId]`). Il **cambio di danza avviene sul battito**: `applyDance` attende il tempo
successivo della musica in corso (`beatDelayMs`, ≤ 0,7 s) prima di avviare il fondu, così il primo appoggio del nuovo
passo cade sul battito.

**Medley (l)**: i sei passi incatenati in un solo sprite continuo — ogni passo per 8 battiti, fondu di posa di 0,45 s ad
ogni giunzione (la boucle precedente continua e si fonde nella nuova), foulard simulato su tutta la sequenza, loop globale
(48 battiti ≈ 30 s, 750 / 727 immagini).

**Amministrazione (V21)**: ogni salvataggio richiede il token (401 altrimenti: nulla viene scritto) e va nello **storico**
`dance-history.json` (nome, data, matrice; `GET /api/dance-history`), da cui una vecchia matrice si riprende nell'editor e si
risalva. «Ricarica dal server» rilegge la matrice attiva; «Valori di base» rimette il whirl ovunque senza salvare.

## 8. Grammatica V22: una piroetta a ogni incrocio, nessun tempo morto

Regola: **dopo ogni movimento c'è una piroetta**, e la piroetta è uno stato contato. `VALID_TRANSITIONS`:
C → {E, A, B, K, L}; A, B, K, L → C; E → G → F → C. Al centro la piroetta è il croisement G (piroette alternate),
seguito dal ritorno obbligatorio. Il *pivot di transizione* (rotazione fuori sequenza al cambio di senso A↔B) non può
più verificarsi: fra due giri c'è sempre una C. `PAUSE_DURATION` = 1500 ms: **una sola rotazione** (era una doppia di
3 s), così la danza occupa più spazio. Nessun movimento che non sia uno stato della macchina è mostrato.

**Tutorial** (`TUTORIAL_PAGES`, `Game.openTutorial`): la sola ballerina (lui nascosto) esegue in loop la sequenza della
pagina — 1) C K C L C, 2) C A C B C, 3) C E G F C K C E G F C, 4) C C C — con testo esplicativo e frecce.
**Tre quarti di giro (M/N, V22)**: 270° in 4050 ms (stessa velocità angolare del mezzo giro), solo nei livelli Avanzato (4 tessere); ballano come A/B nella matrice; seguiti da C come ogni giro. Esempio tipico: mezzo giro avanti, piroetta, tre quarti indietro.
**Livelli**: durata strettamente crescente 8, 11, 14 (2 tessere), 17, 20, 23 (3), 26, 29, 32 s (4).

**Livelli (V22)**: 15 — Principiante I–V (2 tessere, 8→16 s), Intermedio I–III (3 tessere, 18→22 s), Avanzato I–V (4 tessere,
24→32 s), Virtuoso I–II (4 tessere, 35 e 38 s). Musiche a rotazione. Tre quarti di giro dai livelli a 4 tessere.

**Giocatori (V22)**: il nome (2–24 caratteri) identifica il giocatore; `POST /api/player/login` crea/ritrova la riga in
`pizzica_players` (Postgres Railway di marofai.site: `key`, `name`, `level` da riprendere, `best_level`, `games`) e
restituisce il livello da cui riprendere; ogni livello superato chiama `POST /api/player/progress` (livello successivo;
al 15° `completed` → si riparte dal livello 1, `games`+1). Senza rete il livello resta almeno in `localStorage`.
Sul VPS: `/etc/pizzica-game/db.env` (root:ttagent 640, le 5 variabili Postgres) caricato dal drop-in
`pizzica-game.service.d/db.conf`; il modulo `pg` è installato in `/opt/pizzica-game/app/node_modules` (`npm install`).

**Musiche (V22)**: 5 brani a rotazione sui 15 livelli (livello n → brano ((n−1) mod 5)+1): Pizzicarella 95,7 bpm,
Pizzica Tarantata 99,4, Pizzica Salento BTQ 95,7, Tarantula Garganica «Rodianella di Carpino» 129,2 (primo battito 0,209 s),
«Alla rodianella» 143,6 (0,302 s). Gli sprite a tempo esistono quindi in quattro versioni: `@96`, `@99`, `@129`, `@144`
(4 battiti = 62 / 61 / 46 / 42 immagini). Menu e tutorial hanno la **musica di accoglienza** (Officina Zoè, «Santu Paulu II»),
avviata al primo gesto dell'utente e fermata da `playLevelMusic` all'inizio del livello.

**Amministrazione giocatori (V22)**: `GET /api/players` (token) → nome, livello da riprendere, record, percorsi completi,
prima/ultima partita; sezione «Giocatori e progresso» in `admin.html` (dentro «Amministrazione giochi» su marofai.site).

## 9. V23 — il ballerino ridisegnato, il tempo esatto, una matrice di base fatta di veri passi di pizzica

Richiesta dell'owner: «migliora la danza dei personaggi, soprattutto dell'uomo». Regola rispettata:
nessun movimento inventato, solo le catture già usate.

### 9.1 Che cosa non andava (misure sugli sprite della V22)

Lui e lei eseguono **la stessa cattura**, immagine per immagine: stessa altezza del corpo (148–155 px su 160),
linea dei piedi costante (0 px di scarto in tutti gli sprite), nessuna immagine ferma. Il movimento era lo stesso:
era **lui a non leggersi**.

| Difetto | Dove si vede | Misura |
|---|---|---|
| Braccia invisibili | avambraccio color pelle, largo 5,4 u, su pietra chiara; alla taglia del gioco (40–70 px CSS) sparisce. Lei ha il vestito rosso e il foulard | — |
| «Giunti meccanici» | il risvolto della manica corta era un disco grigio a metà braccio | — |
| Gambe confuse | due tubi quasi neri con lo stesso contorno: una sola massa scura quando si avvicinano | — |
| Collo lungo e sottile | nei passi tratti dai video (distanza spalle–orecchie di MediaPipe) | — |
| Niente che reagisca ai saltelli | lei ha il foulard simulato, lui nulla | — |
| Fuori tempo | gli sprite «a tempo» duravano 2480 / 2440 / 1880 / 1680 ms invece di 2508 / 2414 / 1858 / 1671 ms (4 battiti a 95,7 / 99,4 / 129,2 / 143,6 bpm) | fino a 1,2 % di scarto: **0,3 s e più, mezzo battito, dopo 30 s** |
| Matrice di base = *whirl* ovunque | un ciclo di 1,6 s (2,55 battiti a 96 bpm) non può cadere sul tempo, e non è un passo di pizzica | — |
| Piedi che scivolano | velocità orizzontale del piede d'appoggio, in altezze del corpo al secondo | whirl **0,43** · salsa b 0,16 · charleston 0,10 · salsa d 0,17 · pizzica e 0,11 · f 0,15 · g 0,26 · h 0,10 · i 0,06 · j 0,28 · k 0,10 |
| Cucitura della boucle | scarto fra ultima e prima immagine, rispetto allo scarto medio fra due immagini | salsa b 3,1× · salsa d 2,6× · tutte le altre 0,7–1,7× |

Il *whirl* è il peggiore sui piedi: il corpo gira davvero, `front_view` lo raddrizza a ogni immagine e le gambe
«forbiciano» sotto un busto che resta di fronte. In g e j lo scivolamento è lo spostamento laterale voluto dal passo.

### 9.2 Che cosa è stato rifatto

1. **Sorgenti**: la cartella temporanea della V16–V22 non esisteva più. Ri-scaricati i BVH CMU (mirror GitHub), i due
   tutorial video (360 × 640) e il modello MediaPipe; pose ri-estratte con `pose_extract.py` (1801/1802 e 7070/7120 pose).
2. **Controllo**: col VECCHIO disegno gli sprite BVH rifatti coincidono con quelli del repo (scarto medio 0,77–0,87 su
   255; due immagini consecutive differiscono di 3–7; charleston 3,0 perché nel vecchio file un'immagine doppia era
   stata fusa e sposta gli indici). I passi video ripartono dagli stessi istanti (`STEPS`) con lo
   stesso ciclo di passo (`FORCE_L`: 72 e 84 immagini); le pose differiscono un poco (scarto ≈ 5: il video riscaricato
   non ha la stessa risoluzione), quindi lui e lei non sono più copie al pixel: il passo è lo stesso.
3. **`render_man2`** (`tools/bvh_dancer.py`), stesso personaggio (testa, gilet, fascia): maniche lunghe bianche fino al
   polso (6,9 u) e mani ×1,18; niente più disco; colletto montante aperto a V; gambe a due toni (vicina blu notte,
   lontana quasi nera); **lembi della fascia simulati** (`add_sash`: la stessa corda di Verlet del foulard, 10 punti,
   23,5 % dell'altezza, gravità ×0,75, attrito normale 0,30, appesa al nodo sul fianco; due lembi, uno più corto).
4. **Tempo esatto**: `frame_durations` distribuisce durate intere (39 / 40 / 41 ms) la cui somma vale esattamente
   4 battiti (48 per il medley). Gli sprite di lui sono scritti da Pillow con una durata per immagine; quelli di lei
   sono **gli stessi file**, con la sola durata riscritta nei blocchi `ANMF` (`retime_webp`: nessuna ricodifica).
5. **Nomi nuovi** (cache di 24 h): `m9b`, `m10c`, `m11c`, `m12c`, `m13b`, `m14b…m20b@tempo`, `w8b…w14b@tempo`.
   Tutto si rifà con `python tools/v23_uomo.py <bvh> <pose> <uscita> --prima <sprite V22>`.

### 9.3 Nel gioco

* **Matrice di base** (`DANCE_DEFAULTS`, uguale in `admin.html`): sul cerchio (piroetta, mezzi e quarti di giro)
  **j — braccia alte** per tutti e due; sulla linea (avvicinamento, incrocio, ritorno) lui **k — saltello puntato,
  mani ai fianchi**, lei **f — braccia al cielo** col fazzoletto; in attesa **h — mani ai fianchi**. Due soli cambi di
  passo per ogni avanzata, nessuno finché si resta sul cerchio. La matrice salvata dall'amministrazione
  (`/dance-config.json`) ha sempre la precedenza: per provare i nuovi valori, «Valori di base» poi «Salva».
* Una coppia **nasce col passo di attesa** (prima: sempre il whirl, poi un fondu verso il passo dello stato).
* `preloadDances()`: gli sprite del livello sono chiesti in anticipo (menu, intermezzo, inizio della demo).
* **Perché l'attesa è un file diverso dai passi della sequenza**: in Chrome tutte le `<img>` che mostrano lo stesso
  file condividono lo stesso orologio (prova: un'immagine aggiunta 1,3 s dopo un'altra mostra il suo stesso
  fotogramma), e un file che nessun elemento mostra più riparte dall'immagine 0. Il primo cambio di passo — che
  `applyDance` fa sul battito — parte quindi dall'immagine 0, e con le durate esatte resta sul tempo.

### 9.4 Che cosa NON è stato rifatto

* I saltelli restano «schiacciati»: il renderer incolla al suolo il piede più basso a ogni immagine (regola dei piedi
  sul cerchio). Il rimbalzo si legge nelle ginocchia e ora nei lembi della fascia, non in un vero stacco da terra.
* La ballerina non è stata ridisegnata (solo rimessa a tempo). Nessun movimento nuovo: stessi clip, stessi istanti.
* Lo scivolamento del whirl e la cucitura delle due salse sono nelle catture: non corretti, solo tolti dalla matrice
  di base.

## 10. V24 — una danza più viva: ciò che la pipeline perdeva, rimesso nel disegno

Richiesta dell'owner (09/12/2026): «la danza dei danzatori manca di dinamismo e non è molto reale; la voglio più
dinamica e più carismatica sui vari passi predefiniti». Regola rispettata: nessuna posa inventata, le stesse catture
(i due tutorial video del §7, stessi istanti, stessa durata di boucle), gli stessi due personaggi.

### 10.1 Che cosa spegneva la danza (misure)

| Difetto | Misura |
|---|---|
| Il bacino era centrato a ogni immagine: **nessuno spostamento laterale** | nel video il bacino si sposta di 0,22–0,35 larghezze di busto (g: 17 % dell'altezza del corpo da un lato all'altro); negli sprite V23 il centro del corpo si muoveva di 1–5 px su 160 |
| Il piede più basso era incollato al suolo a ogni immagine: **nessuno stacco** | linea dei piedi: 0 px di scarto in tutti gli sprite (§9.4) |
| La stima 3D del video **dimezza il rimbalzo** | distanza bacino–piedi misurata direttamente nell'immagine: ampiezza 0,19–0,51 busti; nello scheletro 3D: 0,10–0,27 (circa la metà in tutti e sei i passi) |
| Ossa «a fisarmonica» | la lunghezza 3D di busto, cosce, braccia cambiava da un'immagine all'altra; in f il personaggio si accorciava di un quarto in alcuni fotogrammi (busto «inclinato verso la camera» per errore di profondità) |
| Taglia diversa da un passo all'altro | ogni sprite era normalizzato sul proprio ingombro: dai capelli alle suole lui misurava 150 px con le mani ai fianchi (g, h, i, k) e 142 px con le braccia alzate (f, j): il 6 % in meno, a ogni fondu j ↔ k |
| Appoggio fuori battito | l'immagine 0 della boucle era un istante qualsiasi del passo: il cambio «sul battito» (§7) metteva sul tempo un momento a caso |
| Sempre lo stesso passo | sul cerchio un solo passo (j) per tutta la sequenza, sulla linea uno solo: la stessa boucle di 2,5 s ripetuta |
| Gonna rigida | un trapezio che seguiva solo le ginocchia; niente che reagisse ai saltelli tranne foulard e fascia |

Il tutorial è ballato «da lezione», piano: nei due video non esistono finestre molto più energiche che si richiudano in
boucle senza giri del corpo (energia dei passi scelti 1,3–1,8; il massimo senza giri è 2,1; il pezzo davvero ballato,
a 190–215 s, contiene giri completi che la vista frontale non sa rendere — §6, «un matto che gira»).

### 10.2 Che cosa fa `tools/v24_danza.py` (stesse boucle, stessi istanti)

1. **Spostamento laterale vero** (`lateral`): posizione orizzontale del bacino letta nell'immagine, in larghezze di
   busto (il busto locale: il ballerino può avvicinarsi alla camera), attorno alla media di una boucle; al massimo
   14 % dell'altezza. Il verso è controllato sullo scheletro (lo scheletro del gioco è lo specchio dell'immagine).
2. **Ossa di lunghezza costante** (mediana della boucle) e busto con al massimo `Z_LEAN` = 0,18 di inclinazione verso
   la camera; se il bacino scende più del 4,5 % sotto la sua quota mediana (5 immagini, solo in f), i piedi vengono
   riallontanati e il ginocchio ricalcolato (cinematica inversa a due ossa, stesso piano della gamba).
3. **Ampiezza** (`exaggerate`): ogni osso ruota attorno alla sua direzione media della boucle; lo scarto angolare è
   moltiplicato — cosce e gambe ×1,35, braccia ×1,30, busto ×1,45 — con al massimo 28° aggiunti. Stesso gesto, stessi
   tempi, più ampio; resta sotto l'ampiezza misurata nell'immagine (che è il doppio di quella dello scheletro 3D).
4. **Saltello** (`add_lift`): quando il bacino sale sopra la sua quota bassa (12° percentile), il corpo stacca da terra
   di 1,15 × quella salita; se nel punto più alto lo stacco resta sotto il 4,5 % dell'altezza il fattore sale (fino a
   ×3) per arrivarci — la pizzica è un passo saltellato —, e non supera mai il 7,5 %. I **tempi** del rimbalzo sono
   quelli della cattura; l'**altezza** dello stacco è ricostruita (a 640 px il video non permette di misurarla:
   1 px ≈ 0,7 cm). Stacco massimo: f 7,5 %, k 4,6 %, i 4,5 %, g 4,4 %, j 4,4 %, h 4,0 % dell'altezza del corpo.
5. **Appoggio sul battito** (`beat_align`): la boucle è ruotata perché il punto più basso del rimbalzo cada
   sull'immagine 0, quindi sul battito (componente a 4 cicli per boucle della quota del bacino, o a 2 cicli se è
   quella dominante: passo i).
6. **Ombra al suolo** dentro lo sprite (`ground_shadow`): si restringe e schiarisce quando il corpo stacca; essendo
   nel disegno è sempre in fase col passo. **Gonna e capelli** (`add_hem`): l'orlo è un pendolo appeso al bacino
   (stessa corda di Verlet del foulard, 4 punti): oscilla di lato, si apre e si alza nei saltelli. Foulard e lembi
   della fascia sono risimulati sul movimento nuovo (bacino che si sposta e stacca); il foulard pesa di più
   (gravità ×1,2 invece di ×0,45: con i saltelli veri la seta leggerissima restava in aria e si annodava).
7. **Stessa taglia per tutti i passi**: una sola scala e un solo riquadro di ritaglio (447 px della tela di resa →
   160): lui misura 129–132 px dai capelli alle suole in tutti i passi, piedi a 154/160 (6 px per l'ombra), braccia
   alzate + saltello fino a 152 px. Nel gioco gli sprite «a tempo» sono mostrati al 108 %, scesi del 3,5 %
   (`.dancer[src*="@"]` in `style.css`): i piedi restano sul cerchio e il corpo misura l'equivalente di 141 px su 160,
   cioè la taglia che aveva prima con le braccia alzate (142), il 6 % in meno di quella con le mani ai fianchi (150).
   Di più non entra: nel punto alto del cerchio la testa del danzatore è a 3 px dal bordo della tessera.

Sprite: `m14c…m20c@tempo`, `w8c…w14c@tempo` (56 file, nomi nuovi per la cache di 24 h). Il renderer
(`bvh_dancer.py`) legge le nuove chiavi `_lift`, `_dx`, `_shadow`, `_hem`; senza di esse la resa è identica alla V23.
Durate esatte e medley (48 battiti) come in V23.

### 10.3 Nel gioco: varietà dei passi

`DANCE_VARIANTS` (`game.js`): se la matrice dà a uno stato il **primo passo di una famiglia**, le figure successive
dello stesso tipo usano a turno gli altri — sul cerchio **j** braccia alte poi **g** passo laterale; sulla linea lui
**k** saltello puntato poi **i** fianchi e piede alzato, lei **f** braccia al cielo poi **k** saltello puntato.
Una «figura» è un giro sul cerchio (quarto, mezzo, tre quarti) o un'avanzata completa (andata, incrocio, ritorno); la
piroetta ✦ tiene il passo della figura precedente (nessun cambio mentre gira). Il turno dipende **solo** dal numero di
figure già eseguite dalla coppia (`Couple.danceTurns`, azzerato da `reset()`): modello, tessera giusta e le due coppie
del confronto ballano gli stessi passi; «Ripeti l'errore» riparte con gli stessi turni. `CONFIG.DANCE_VARIETY = false`
spegne tutto. La matrice dell'amministrazione resta padrona: un passo che non apre una famiglia non varia.

### 10.4 Che cosa è stato scartato, e perché

* **Rimbalzo in CSS sul battito** (translate dell'immagine): il passo dello sprite ha già il suo rimbalzo; un secondo
  rimbalzo sovrapposto, con un'altra fase, dà proprio l'effetto «meccanico» già rifiutato (§3). L'ombra è nel disegno
  per la stessa ragione.
* **Finestre più energiche degli stessi video**: guadagno piccolo (energia 2,1 contro 1,8) e passi quasi uguali a g.
* **Il pezzo ballato a piena velocità** (training, 190–215 s): giri completi del corpo → vista frontale inservibile.
* **Più immagini al secondo**: gli sprite sono già a 25 img/s; il difetto non era la fluidità ma l'ampiezza.
* **Danze CMU (a–e)**: non rifatte (non sono nella matrice di base; quelle di lei non sono riproducibili dalle
  sorgenti riscaricate, §9.2). Restano nel vecchio riquadro, senza ombra.

### 10.5 Limiti noti

* Lo stacco da terra è ricostruito, non misurato (vedi punto 4).
* I passi restano quelli di un tutorial: più ampi e più rimbalzati, ma non una pizzica di piazza a piena velocità.
  Per andare oltre serve una sorgente nuova (un vero ballerino ripreso di fronte, camera fissa, senza giri).
* Lo scivolamento del piede d'appoggio cresce un poco con l'ampiezza delle gambe; lo spostamento laterale vero lo
  compensa in g e j.

## 11. V25 — passi nuovi dallo stesso video (non gli stessi passi più ampi)

**Perché.** Riscontro sulla V24: «i movimenti non sono cambiati rispetto all'ultima versione». Misurato alla
taglia del gioco (ballerino alto 60–90 px), l'ampiezza aggiunta dalla V24 sposta la sagoma di pochi pixel: è
vero, non si vede. Quello che l'occhio vede a quella taglia è la **sagoma** (dove sono le braccia, se una gamba
parte di lato) e **quanta parte della sagoma cambia** da un istante all'altro.

**La sorgente.** Il video indicato (`Dd9JeAhmwas`, «Tutorial 8 passi fondamentali nella pizzica», 60 s, 360×640)
è lo stesso di `pose_basic.npz`, da cui venivano già j (26,0 s) e k (32,9 s). È adatto alla cattura: ballerino
di fronte, corpo intero, camera fissa, sfondo fermo. Limiti: ballato «da lezione» (un ciclo di passo = 1,3–1,4 s),
e tra 46,5 e 52 s il ballerino gira su se stesso (di schiena la posa è meno sicura). Il video serve solo a
misurare la posa: non è nel repository.

**I passi scelti** (`tools/v25_passi.py`; finestra = UN ciclo, ripetuto due volte nei 4 battiti):

| passo | lui / lei | inizio | immagini | che cosa si vede |
|---|---|---|---|---|
| m — braccia aperte, passo incrociato | `m21` / `w15` | 57,83 s | 42 | braccia in croce, una gamba lanciata di lato |
| n — un braccio al cielo, mano al fianco | `m22` / `w16` | 40,73 s | 39 | sagoma asimmetrica, il busto si avvita |
| o — giro, braccia al cielo | `m23` / `w17` | 47,60 s | 42 | passo largo, il corpo passa di profilo |
| p — ginocchia alte, braccia al cielo | `m24` / `w18` | 43,50 s | 41 | simile a j per le braccia, gambe più vive |

**Misura alla taglia del gioco** (80 px, @96; parte della sagoma che cambia tra due immagini / tra due istanti
lontani un quarto di boucle): vecchio j 17 % / 82 %, vecchio k 8 % / 30 %; m 19 % / 63 %, n 21 % / 91 %,
o 37 % / 95 %, p 23 % / 99 %. Il guadagno più netto è sulla linea (k → m: da 8 a 19 %, sagoma larga 62 px
invece di 34). Sul cerchio j → n il movimento cresce poco (17 → 21 %): la differenza è la sagoma.

**Motore.** Quello della V24, stessa scala e stesso riquadro (ricalcolati dai sei passi V24: i 56 sprite esistenti
non cambiano). Solo per questi passi lo stacco da terra e lo spostamento laterale possono essere più grandi
(`BOOST`); per i passi a braccia alte lo stacco è poi ridotto finché le mani restano nel riquadro (o e p: 2 %
dell'altezza, n: 4 %, m: 7 %).

**Difetti noti.** (1) Nel giro (o) il corpo è disegnato sempre di fronte: nei momenti di profilo il busto si
stringe; è la cattura, non un `rotateY`. (2) Lei, passo o: il foulard teso tra le mani alte passa davanti al viso.
(3) Lei, passo m: il foulard ha un piccolo scatto alla chiusura della boucle (1,6 segmenti).

**Tutto il tutorial (richiesta: «tutte le danze del video, una decina»).** Il video mostra dieci passi, ognuno
per pochi secondi; ognuno è ora un passo dell'amministrazione, col suo numero nel nome («tutorial passo N»):

| N | secondi nel video | passo | lui / lei | finestra | sagoma che cambia (80 px, lui) |
|---|---|---|---|---|---|
| 1 | 5–14,5 | q — braccia al cielo, passi sul posto | `m25` / `w19` | 8,17 s, 42 | 8 % (il più fermo) |
| 2 | 15–18,5 | r — mani ai fianchi, apertura laterale | `m26` / `w20` | 15,53 s, 43 | 14 % |
| 3 | 18,5–24,5 | s — mani ai fianchi, passo in avanti | `m27` / `w21` | 19,80 s, 44 | 16 % |
| 4 | 25–31 | t — braccia alte, spostamento (lo stesso passo di j) | `m28` / `w22` | 28,83 s, 42 | 18 % |
| 5 | 32–37 | u — mani ai fianchi, saltello puntato (lo stesso passo di k) | `m29` / `w23` | 32,60 s, 42 | 11 % |
| 6 | 37–39,5 | v — mani ai fianchi, busto che si avvita | `m30` / `w24` | 37,07 s, 44 | 22 % |
| 7 | 40–43 | n | `m22` / `w16` | 40,73 s, 39 | 21 % |
| 8 | 43–46,5 | p | `m24` / `w18` | 43,50 s, 41 | 23 % |
| 9 | 46,5–52 | o | `m23` / `w17` | 47,60 s, 42 | 37 % |
| 10 | 53–60 | m | `m21` / `w15` | 57,83 s, 42 | 19 % |

Nessun passo è stato scartato. Riserve: il passo 9 è un giro completo (corpo disegnato sempre di fronte), il
passo 6 avvita il busto fino al profilo (in quegli istanti le braccia passano dietro il corpo e il busto si
stringe), il passo 1 è quasi fermo, i passi 4 e 5 sono gli stessi di j e k ritagliati su un ciclo solo.

**Matrice di base** (`DANCE_DEFAULTS`, uguale in `admin.html`): cerchio n, linea m, attesa h; con la varietà
(`DANCE_VARIANTS`) le figure successive alternano n/p sul cerchio e m/o sulla linea. La matrice salvata
dall'amministrazione (`dance-config.json`) ha la precedenza.

## 12. V26 — aspetto 2 dei personaggi, a scelta (l'aspetto attuale resta)

**Il difetto dei pantaloni (aspetto 1).** `render_man2` (V23) disegnava le gambe a due toni *secondo la profondità*:
la gamba «dietro» quasi nera, quella «davanti» blu. La profondità (z) è stimata dalla posa sul video ed è la misura
più rumorosa: in una boucle di 4 battiti le due gambe si scambiano di posto da 4 a 12 volte (passo o: 12; passi m, s,
u: 8), a volte per una sola immagine (passo s, immagini 14–16). A ogni scambio i due toni si invertono: la stessa
gamba passa da nera a blu a nera. Non è il gioco (dissolvenza, CSS, WebP): è nel disegno, quindi resta com'è
nell'aspetto 1 e viene corretto nell'aspetto 2.

**Aspetto 2** (`tools/v26_aspetto2.py`: `render_man3`, `render_woman2`; stessi motori V24/V25, stessa scala, stesso
riquadro, stesse pose e durate; file `<id>d@<tempo>.webp`):
- *gambe di lui*: un tono per gamba, fisso; l'ordine di disegno viene dalla differenza di profondità lisciata sulla
  boucle, con isteresi (`stable_sign`): niente scambi di una sola immagine;
- *lui*: arti affusolati (coscia > polpaccio, braccio > avambraccio), vita più stretta delle spalle, testa più
  piccola (raggio 9,6 → 8,7), mani a palmo con pollice (prima: quattro dita aperte), scarpe orientate (la punta
  scende quando il piede stacca);
- *lei*: gonna lunga a metà polpaccio che parte dai fianchi; l'orlo ha un punto per gamba e la stoffa pende dal
  ginocchio (un ginocchio alto alza l'orlo da quel lato, un piede alzato dietro resta nascosto): le gambe escono
  dall'orlo; vita segnata, arti affusolati, scarpe orientate, testa più piccola (9,2 → 8,4). Foulard identico.

**La scelta.** `DANCE_LOOK = { man, woman }` in `game.js` ('1' attuale, '2' nuovo). `lookFile()` cambia il suffisso
`c` → `d` dei soli sprite a tempo. Sorgenti, in ordine di precedenza: l'indirizzo (`?look=2`, `?look=21` lui nuovo,
`?look=12` lei nuova), poi la matrice salvata (`dance-config.json`: `man.LOOK = 'm1'|'m2'`, `woman.LOOK = 'w1'|'w2'`),
poi il valore di base '1'. La chiave `LOOK` passa la validazione esistente di `deploy/server.mjs` (chiave maiuscola,
valore `[mw]` + cifra) e finisce anche nello storico: il server non è stato modificato. I passi (matrice) non
dipendono dall'aspetto. I passi a–e (CMU, non a tempo) non avevano un aspetto 2 fino alla V33 (§14).


## 13. V28 — che cosa conta nel calcolo, mini-animazioni dell'introduzione

Nessuno sprite nuovo, nessun passo nuovo: la danza è la stessa della V26/V27.

- **Regola di valutazione** (`isSelfRotation`, `scoredMoves`, `moveNumber` in `game.js`): le rotazioni su se
  stessi — piroetta magica ✦ (`C`), piroetta al centro (`D`, legacy), piroette alternate dell'incrocio (`G`) — e i
  cambi di danza o di stile (matrice, `DANCE_VARIANTS`, fondu enchaîné) **non contano**. Contano i movimenti che
  spostano i danzatori: quarti, mezzi e tre quarti di giro sul cerchio (`K L A B M N`), avanzata (`E`) e ritorno (`F`)
  in verticale o in orizzontale. Nella grammatica `C` e `G` sono già obbligatori dopo ogni movimento: due sequenze
  diverse lo erano già per un movimento che conta; ora il confronto (`sequencesEqual`) e la numerazione dello
  schermo dell'errore lo dicono in modo esplicito.
- **Mini-animazioni dell'introduzione** (`INTRO_PAGES[].anim`): la stessa classe `Couple` del gioco e del tutorial,
  in un carreau di ~190 px (`#intro-stage`), con timer propri (`introTimers`) che non toccano le sequenze del gioco.
  La ballerina da sola (lo scarto con la coppia), stati in loop, `angle: 90` per la linea orizzontale. La pagina
  «non contano» mostra la piroetta ✦ e poi cambi di passo sul posto (`IDLE`, `E_V`, `REST`).
- Dubbio aperto (da decidere con l'owner): il file di correzioni elenca fra i movimenti che contano
  orizzontali, verticali, avanti-indietro, scarti e mezzi giri, **non** i quarti di giro, ma chiede di spiegarli.
  I quarti di giro restano contati: sono spostamenti sul cerchio, e senza di loro due carreaux potrebbero differire
  solo per un quarto orario/antiorario. Lo «scarto» non ha uno stato proprio nella macchina: è stato spiegato
  come il ritorno `F` visto con la coppia (i due danzatori si allontanano).


## 14. V33 — l'aspetto «Nuovo» vale per tutti i passi, e l'amministrazione lo dice

**Che cosa mancava.** La V26 aveva disegnato l'aspetto 2 solo per gli sprite a tempo (`…c@tempo` → `…d@tempo`).
I passi a–e (motion capture CMU: whirl 55_01, salsa 61_02 e 60_01, charleston 93_05 / 93_04, pizzica 49_02 + 55_01)
hanno un solo file ciascuno (`m9b m10c m11c m12c m13b`, `w4b w5c w6c w7c`) e nessuna versione 2: con «Nuovo» scelto
restavano col disegno di sempre. Sono i primi nove riquadri della libreria dell'amministrazione, e nel gioco il
personaggio cambiava disegno appena la matrice (o il whirl della V9–V22) passava da un passo a tempo a uno di questi.

**Gli sprite nuovi** (`tools/v33_aspetto2_cmu.py`): stessi clip, stesse boucle (`load_loop`, `--maxyaw 50` per le due
salse e il charleston, composizione `compose` per la pizzica e), stesso numero di immagini (40 / 80 / 64 / 40 / 40) e
stessa inquadratura (corpo 156 px su tela 160, piedi in basso; per lei margine laterale del 28 % per il foulard, come
in `build_man_sprite.py`). Cambia solo il disegno: `render_man3` e `render_woman2` della V26, con l'ordine di disegno
delle gambe lisciato (`add_order`), i lembi della fascia (`add_sash`) e il foulard (`simulate_scarf`) simulati come
prima. File `m9e m10e m11e m12e m13e`, `w4e w5e w6e w7e` (suffisso «e»: nomi nuovi per la cache di 24 h; i file «b» /
«c» dell'aspetto 1 non sono toccati). Tavole di confronto (`--prima`): sopra l'aspetto 1, sotto l'aspetto 2, le
stesse immagini.

**Un solo posto per la corrispondenza.** `looks.js` espone `PIZZICA_LOOK.file(m, look, tag)` (nome del file per la voce
`m` di `MOVES`, l'aspetto '1' | '2' e il tempo) e `PIZZICA_LOOK.has2(m)`. Regole: sprite a tempo `…c` → `…d`; sprite
fisso secondo la tabella `FIXED` (`m9b.webp` → `m9e.webp` …); senza versione 2 si resta sull'immagine dell'aspetto 1.
`game.js` (`moveFile`) e `admin.html` (`imgOf`) chiamano la stessa funzione: prima avevano due espressioni regolari
separate, e quella dell'amministrazione ignorava per costruzione i passi a–e.

**L'amministrazione mostra l'aspetto scelto.** Dopo APPLICA la pagina si ricarica, rilegge `dance-config.json`
(`LOOK`) e ridisegna libreria e anteprime: questo funzionava già per i passi a tempo. Quello che l'owner vedeva come
«sempre i vecchi disegni» erano i passi a–e, in testa alla libreria, che non avevano un secondo disegno. Ora la
libreria porta il titolo «Aspetto mostrato: lui …, lei …» e ogni carta un badge **NUOVO** (immagine del secondo
disegno) o «attuale». APPLICA (V32: solo la chiave LOOK, passi invariati) e l'assenza di token (V31) non cambiano.
Da ricordare sul server: la cartella `versions/admin` è un collegamento alla versione pubblicata e va aggiornata a
ogni deploy, altrimenti si usa un'amministrazione vecchia.


## 15. V34 — scarpe bianche per lui nell'aspetto «Nuovo», a scelta

**Richiesta.** Nell'aspetto 2 lui porta scarpe nere (`bvh_dancer.SHOE = (16, 16, 18)`): l'owner le vuole **bianche**,
tenendo la scelta «nere» (di sempre) / «bianche».

**Gli sprite** (`tools/v34_scarpe_bianche.py`): nessun ricolore dei pixel. Gli sprite sono **ri-resi** dagli stessi
motori dell'aspetto 2 (`tools/v26_aspetto2.py` per i passi a tempo f…v, medley l compreso; `tools/v33_aspetto2_cmu.py`
per i passi a–e CMU), con le stesse catture (`pose_training.npz`, `pose_basic.npz`, BVH CMU), le stesse boucle, la
stessa scala e lo stesso riquadro (la taglia è calcolata su tutti i passi, anche quando se ne rende uno solo): l'unica
differenza è `bvh_dancer.SHOE`, messo a bianco (246, 246, 242). Il contorno scuro resta quello di sempre (`taper`
disegna prima il contorno `LINE`, poi il riempimento): la scarpa si legge anche sul lastricato chiaro. Prova di
determinismo: rendendo di nuovo `m9` con le scarpe nere si ottiene un file **identico bit per bit** a `m9e.webp`;
con le scarpe bianche le differenze stanno sulle scarpe più il rumore di codifica WebP (quality 62) che cambia
quando cambia il contenuto delle immagini. File nuovi (suffisso «w»): `m14dw…m30dw@{96,99,129,144}.webp` (68) e
`m9ew…m13ew.webp` (5), stesso numero di immagini degli sprite «d» / «e», che non vengono toccati (cache di 24 h).
Tavole di confronto (`--prima`): sopra le scarpe nere, sotto le bianche, le stesse immagini, su fondo chiaro.

**Un solo posto per il nome del file.** `looks.js`: `PIZZICA_LOOK.file(m, look, tag, shoes)` con `shoes` = `'n'`
(nere, valore di base) | `'w'` (bianche); conta solo per lui e solo nell'aspetto 2 (`…d` → `…dw` per gli id m14–m30,
tabella `FIXED_WHITE` per m9e…m13e); `hasWhite(m)`. Senza versione bianca restano le nere; senza aspetto 2 resta
l'aspetto 1: mai un'immagine rotta. `game.js` (`moveFile`) e `admin.html` (`imgOf`) chiamano la stessa funzione.

**La scelta.** `DANCE_SHOES.man` in `game.js`. Sorgenti, in ordine di precedenza: l'indirizzo (`?shoes=w` bianche,
`?shoes=n` nere, insieme a `?look=2`), poi la matrice salvata (`dance-config.json`: `man.SHOES = 'sb' | 'sn'`, letta
in `loadDanceConfig` come LOOK), poi il valore di base (nere). **Server**: il filtro di `deploy/server.mjs` accettava
solo valori `[mw]` + cifra; ora accetta anche, per il solo ruolo `man`, la chiave `SHOES` coi valori `sb` / `sn`
(niente altro). Da ricordare al deploy: il servizio esegue il `server.mjs` del deposito maestro, che va aggiornato;
con un server vecchio la chiave viene scartata in silenzio e le scarpe restano nere.

**Amministrazione.** Select «Scarpe di lui: Nere / Bianche» accanto a «Lui: Attuale / Nuovo», attivo solo con «Lui:
Nuovo». «Salva la matrice» e **APPLICA** (V32: rilegge la matrice attiva, cambia solo LOOK e ora SHOES, salva,
ricarica) portano la scelta; libreria, anteprime della matrice, titolo «Aspetto mostrato: lui Nuovo (scarpe bianche)»
e il link «Apri il gioco» (`?look=…&shoes=…`) la seguono; il badge NUOVO non cambia (dice il disegno, non le scarpe).

## 16. V35 — scarpe bianche di lui ridisegnate (anteprima da validare)

**Perché.** L'owner: «le scarpe bianche di lui non sono realistiche, quelle di lei vanno bene». Diagnosi in gros plan
(×4): la scarpa di lei è piccola, rossa scura, con un tacco distinto e la gamba nuda che entra nella scarpa; quella di
lui V34 è la forma pensata per il nero (`shoe2`: tre dischi affusolati, contorno `LINE` spesso) riempita di bianco: un
ovale piatto e lucido, senza tacco né suola né volume, più largo del pantalone, che copre l'orlo; in nero l'assenza di
dettagli non si vedeva, in bianco sì.

**Il disegno** (`tools/v35_scarpe_bianche2.py`): sostituisce `v26_aspetto2.shoe2` solo per il colore bianco. Profilo
laterale in unità `u` (punta verso il lato del passo, ×1,3): tomaia bianca con punta arrotondata e collo del piede,
tacco basso (170,158,140), suola beige-grigia (198,186,166), ombra (214,210,202) lungo il fondo e il retro, cucitura
della mascherina, contorno fine (96,86,78) di 1 px. Staccata da terra la scarpa ruota intorno alla caviglia, punta in
giù, con lo stesso angolo di prima. Dopo la scarpa si ridisegna l'orlo del pantalone (colore dell'ultima gamba
disegnata, letto da un `taper` che lo registra), dritto e un po' svasato, che copre il collo della scarpa. Stessi
motori, catture, boucle, scala e riquadro di V34; le nere non cambiano.

**Prototipo.** Solo `m14dw2@96.webp`, `m21dw2@96.webp`, `m9ew2.webp` nel deposito; sezione in cima all'admin. Dopo il
sì dell'owner: rendere i 73 sprite (`python tools/v35_scarpe_bianche2.py <pose> <bvh> <uscita>`) e far puntare
`tempoBaseWhite` / `FIXED_WHITE` di `looks.js` su `…dw2` / `…ew2`.

**V36 — validato.** L'owner ha detto sì: i 73 sprite sono resi (`m14dw2…m30dw2@{96,99,129,144}`, `m9ew2…m13ew2`,
stesso numero di immagini delle nere) e `looks.js` fa puntare «Bianche» su `…dw2` / `…ew2`. La sezione d'anteprima
è tolta dall'admin.

## 17. V36 — capelli lunghi di lui (anteprima da validare)

**Richiesta.** «Un'altra pettinatura per lui, capelli un po' lunghi e aggraziati», come opzione dell'aspetto 2 (come
le scarpe): chiave futura `HAIR` = `hc` (corti, di sempre) / `hl` (lunghi), senza cambiare i passi.

**Il disegno** (`tools/v26_aspetto2.py`, `HAIR_LONG`; di base False, gli sprite di sempre non cambiano). Tutti i punti
sono in unità del raggio della testa e ruotano con la sua inclinazione: i capelli non si staccano mai. Dietro la
testa: calotta più due bande che scendono fino al fondo della nuca, punte girate in fuori; il lato dell'orecchio è un
po' più corto (asimmetria naturale). Le punte restano un poco indietro rispetto all'inclinazione (sway = −sin(tilt) ×
0,22 r): un movimento morbido senza simulazione. Davanti: frangia morbida spostata di lato, alta sulla fronte (occhi e
bocca liberi), una riga e due ciocche più chiare (84,58,42) sul bruno scuro di sempre, contorno fine.

**Prototipo** (`tools/v36_capelli_lunghi.py [--bianche]`): `m14dh@96`, `m21dh@96`, `m9eh` (scarpe nere) e `m14dwh@96`,
`m21dwh@96`, `m9ewh` (scarpe bianche V35), stesso numero di immagini degli originali; sezione in cima all'admin.
Dopo il sì: rendere tutti i passi nelle due varianti e aggiungere `HAIR` a `looks.js`, al gioco, all'admin e al filtro
di `deploy/server.mjs` (come `SHOES`).

## 18. V37 — terzo taglio «lisci» e scelta fra i capelli (anteprima)

**Richiesta.** «Un altro taglio, capelli normali e lisci, e dammi la scelta fra i capelli.» Opzione futura `HAIR` a
tre valori: `hc` corti (di sempre) / `hl` lunghi (V36) / `hs` lisci.

**Il disegno** (`HAIR_SLEEK` in `tools/v26_aspetto2.py`, attivo solo se `HAIR_LONG` è spento). Dietro: appena più grande
della calotta, scende ai lati fino al sommo delle orecchie, nuca libera. Davanti: riga a sinistra (riflesso chiaro),
capelli pettinati verso destra (due righe di pettinatura), una ciocca che ricade appena sulla fronte senza coprire gli
occhi, copre il sommo dell'orecchio; nessun volume a casco, nessun taglio squadrato. Come per i lunghi, i punti sono
in unità del raggio della testa e ruotano con lei.

**Prototipo** (`tools/v36_capelli_lunghi.py --capelli hs [--bianche]`): `m14ds@96`, `m21ds@96`, `m9es`, `m14dws@96`,
`m21dws@96`, `m9ews`, stesso numero di immagini degli originali. Admin: «Anteprima capelli (scegli)», i tre tagli
fianco a fianco per ogni passo. Dopo la scelta dell'owner: rendere tutti i passi per i tagli scelti, select «Capelli»
nell'admin, chiave `HAIR` in `looks.js`, nel gioco e nel filtro di `deploy/server.mjs`.

## 19. V38 — lui coi capelli lunghi nell'aspetto «Nuovo»

**Scelta dell'owner.** Fra corti (di sempre), lunghi (V36) e lisci (V37) tiene **solo i lunghi**, senza select:
nell'aspetto 2 lui ha sempre i capelli lunghi, con le scarpe nere o bianche (la scelta «Scarpe» resta).

**Sprite.** Tutti i passi di lui nell'aspetto 2 (`m14…m30` a 96/99/129/144 bpm e `m9…m13`), resi da
`tools/v36_capelli_lunghi.py --capelli hl [--bianche]` con gli stessi motori, catture, boucle, scala e riquadro:
`…dh` / `…eh` (nere) e `…dwh` / `…ewh` (bianche, disegno V35). Stesso numero di immagini degli originali, verificato
file per file. I rendu «lisci» completi sono stati abbandonati; i 6 file del prototipo lisci restano, non usati.

**Nome del file.** `looks.js`: `PIZZICA_LOOK.file(m, look, tag, shoes)`: per lui nell'aspetto 2 (nomi in
`VARIANT_STEM`) si aggiunge «h» (nere) o «wh» (bianche); lei e l'aspetto 1 non cambiano. Nessuna chiave nuova nella
matrice, server invariato. Per tornare ai capelli corti basta cambiare `variant()` in `looks.js` (`''` / `'w2'`).

## 20. V39 — (fuori dalla danza) punteggio e introduzione

Non tocca gli sprite. Punteggio: `levelPoints(errors) = 1 − min(0,5; 0,25 × errors)` in `game.js`, sommato alla vittoria
del livello; `this.levelErrors` conta gli errori del livello in corso (un errore fa rigiocare lo stesso livello).
Mostrato in `#score-display` (in alto a sinistra, solo con `body.in-game`), salvato in `localStorage`
`pizzica-score-<nome>`; il server non lo riceve. Introduzione: due pagine nuove (la sfida cresce, il punteggio),
anche in REGOLE. Dettagli e casi limite nel CHANGELOG (V39).
