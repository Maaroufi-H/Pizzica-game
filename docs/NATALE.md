# Edizione di Natale (V42) — solo veste grafica

Il gioco è lo stesso della V41: regole, sequenze, tempi, punteggio, livelli, testi delle regole, musiche,
ballerini e pagina di amministrazione **non sono toccati**. Il tema aggiunge uno strato di disegni
**sotto** l'interfaccia (non riceve mai i tocchi) e cambia colori e cornici.

## Spegnere il tema

| Per chi | Come |
|---|---|
| Tutti i giocatori | in `natale.js`, riga `const ENABLED = true;` → `false`. Il gioco torna alla veste della V41 (video di sfondo compreso). |
| Una sola sessione | aprire il gioco con `?natale=0` (resta spento finché la scheda è aperta); `?natale=1` lo riaccende. |

Per toglierlo del tutto: cancellare le due righe «V42: EDIZIONE DI NATALE» in `index.html`, i file
`natale.css`, `natale.js`, la cartella `natale/` e le righe corrispondenti in `sw.js`.

## File aggiunti

| File | Peso | A che serve |
|---|---|---|
| `natale.js` | 29 KB | interruttore, costruzione della scena, neve, disposizione automatica dei disegni |
| `natale.css` | 25 KB | colori, cornici, bottoni, tessere; ogni regola comincia con `html.natale` (tema spento = nessun effetto) |
| `natale/*.svg` | 26 file, 51 KB in tutto | i disegni |
| `tools/natale_art.py` | 33 KB | il programma che disegna tutti gli SVG (non viene scaricato dai giocatori) |

Peso aggiunto per il giocatore: circa **105 KB** (prima della compressione del server). In cambio il video
di sfondo `bg-video.mp4` non viene più scaricato quando il tema è acceso.

## Ganci nei file esistenti

- `index.html`: un blocco commentato «V42: EDIZIONE DI NATALE» che carica `natale.css` e `natale.js`
  nell'intestazione; `?v=4200` su `style.css`, `looks.js`, `game.js`.
- `sw.js`: cache `pizzica-v47-1`, `?v=4200`, i file del tema nell'elenco `CORE_ASSETS`.
- `game.js`: una sola riga, non legata al tema — «+1 punto» al singolare quando il guadagno è esattamente 1.
- `style.css`, `looks.js`, `admin.html`: **non modificati**.

## Come funziona (in breve)

- `natale.js` mette la classe `natale` su `<html>` prima del primo disegno e costruisce lo strato
  `#natale-scene` (cielo, luna, colline, borgo, neve, abete, pupazzo, Babbo Natale, ghirlanda di luci,
  palline appese, stelline) sotto l'interfaccia, con `pointer-events: none`.
- Guarda quale schermo è aperto (ingresso, introduzione, menu, tutorial, sequenza modello, tessere,
  analisi dell'errore, intermezzo) e scrive `data-nat-scene` su `<html>`.
- **Disposizione automatica**: a ogni cambio di schermo misura i bottoni, i testi, la pista e le tessere
  e mette ogni disegno nel più grande spazio libero. Un disegno che non trova posto non viene mostrato:
  sui telefoni, durante le tessere, restano Babbo Natale che sbuca sopra la pista, la ghirlanda e le
  decorazioni negli angoli delle tessere. Le tessere non vengono mai rimpicciolite.
- Il tema non sposta l'interfaccia: pista, tessere, bottoni e testi restano dov'erano. Uniche eccezioni
  volute: la riga «Edizione di Natale» sotto il titolo (schermo d'ingresso sempre; nel menu solo quando
  la colonna ci sta tutta nello schermo).
- **Neve**: una sola tela (`canvas`), da 36 a 110 fiocchi secondo lo schermo, ferma quando la scheda è
  nascosta e quando il dispositivo chiede «meno movimento» (`prefers-reduced-motion`); in quel caso si
  fermano anche le luci e le stelline.
- Parole nuove sullo schermo: «Edizione di Natale» e «Buon Natale!» (alla vittoria finale). Nessuna
  istruzione in più nel menu.

## Disegni: elenco, origine, licenza

Tutti i 26 disegni sono stati **creati per questo progetto** dal programma `tools/natale_art.py`
(forme vettoriali scritte a mano nel codice: tinte piatte, contorno scuro sottile). Nessuna immagine di
terzi, nessuna fotografia, nessun servizio di generazione di immagini, nessun carattere tipografico
aggiunto. Appartengono all'autore del gioco come il resto del progetto: nessuna licenza esterna da
rispettare, nessuna attribuzione dovuta.

Per rifarli: `python tools/natale_art.py` (riscrive `natale/*.svg`).

| File | Che cos'è |
|---|---|
| `babbo.svg` | Babbo Natale in piedi con il sacco (scena dei ballerini) |
| `babbo-sbircia.svg` | Babbo Natale che sbuca sopra il bordo della pista (telefoni) |
| `pupazzo.svg` | pupazzo di neve con cappello rosso e sciarpa |
| `abete.svg`, `abete-luci-a.svg`, `abete-luci-b.svg` | abete decorato con i regali; due strati di luci che si alternano |
| `ghirlanda.svg`, `ghirlanda-a.svg`, `ghirlanda-b.svg` | ghirlanda di luci in alto; due strati di bagliore |
| `pallina-rossa.svg`, `pallina-oro.svg`, `pallina-verde.svg`, `stella-appesa.svg` | decorazioni appese alla ghirlanda |
| `stellina.svg`, `stellina-semplice.svg`, `fiocchetto.svg` | piccoli personaggi dello sfondo (stellina con sciarpa rossa, stellina, fiocco di neve) |
| `fiocco.svg`, `scintilla.svg` | fiocco di neve e scintilla (cielo, luci dell'abete) |
| `colline.svg`, `terreno.svg`, `borgo.svg` | paesaggio: colline, neve a terra, borgo con le finestre accese |
| `cappello.svg` | cappello di Babbo Natale sulla prima lettera del titolo |
| `agrifoglio.svg`, `neve-bordo.svg` | agrifoglio e bordo di neve sui riquadri |
| `angolo-abete.svg`, `angolo-doni.svg` | piccolo abete e regali negli angoli delle tessere |

## Prove fatte (browser Chromium senza finestra, server locale)

- **Tema acceso**: percorso completo (ingresso, introduzione avanti e indietro, nome, menu, tutorial,
  regole, livello 1 con «rivedi la sequenza», risposta sbagliata, analisi dell'errore, vittoria,
  intermezzo, livello 2, livelli a 3 e 4 tessere, vittoria finale) a 390×844 e 1366×768 sulla penultima
  stesura del foglio di stile. Sulla stesura finale: percorso fino alla vittoria del livello 1 a 390×844,
  360×740, 768×1024, 1366×768 e 1920×1080, più i livelli a 3 e 4 tessere a 390×844. Nessun errore
  JavaScript, nessun file mancante.
- **Tema spento** (`?natale=0`): a 390×844 lo stile calcolato di tutti gli elementi è identico a quello
  della pagina servita senza i file del tema (5 schermi, da 193 a 366 elementi per schermo, 0 differenze);
  il video di sfondo c'è e va. Percorso fino alla vittoria a 390×844 (2, 3 e 4 tessere) e a 1366×768:
  nessun errore.
- **Posizioni**: con il tema acceso pista, tessere, bottoni e testi hanno le stesse misure del tema
  spento (390×844 con 2, 3 e 4 tessere; 1366×768), salvo la riga «Edizione di Natale».
- **Fluidità** (390×844, schermo a densità 3, 4 secondi per misura): menu 60 immagini al secondo con e
  senza tema. Con il processore rallentato 4 volte: menu 60 → 59, sequenza modello 60 → 51, tessere
  58 → 40. Su un telefono lento il tema costa quindi qualcosa durante le tessere; il gioco non usa
  queste immagini per contare il tempo.

## Limiti noti

- Su un telefono lento la neve e le luci possono rendere la danza meno fluida durante le tessere (vedi
  «Fluidità»). Rimedio semplice se serve: meno fiocchi o neve più lenta in quella fase (`natale.js`).
- A 1366×768 la colonna del menu è più alta dello schermo (titolo tagliato in alto, ultimi bottoni in
  basso): è così anche nella V41, il tema non lo cambia.
- Sui telefoni, con 2 e 4 tessere, lo spazio libero è poco: del grande Babbo Natale resta la versione
  che sbuca sopra la pista. Su tablet e computer si vedono Babbo Natale intero, abete e pupazzo.
- La musica non è cambiata (è sincronizzata con la danza): un'eventuale musica di Natale è una
  decisione da prendere a parte.
- `admin.html` resta con la veste di sempre.
