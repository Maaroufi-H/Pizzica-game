# Pizzica Master su Cloudflare (piano gratuito)

Pubblicato il 24/12/2026 sull'account Cloudflare dell'owner, senza carta di credito e senza servizi a pagamento.

| Cosa | Valore |
|---|---|
| Indirizzo pubblico | **https://pizzica-master.pages.dev** (amministrazione: `/admin.html`) |
| Servizio | Cloudflare **Pages**, progetto `pizzica-master`, caricamento diretto (nessun collegamento a GitHub) |
| Codice lato server | `cloudflare/_worker.js` (Pages «advanced mode»): le API del gioco |
| Dati | Cloudflare **D1** (SQLite), base `pizzica-db`, binding `DB` (ambiente Production) |
| Piano | Free |

## Come è fatto

- **File del gioco** (pagine, sprite, musica, video): serviti da Pages, senza passare dal Worker.
  Le richieste ai file statici sono gratuite e non hanno limite.
- **Worker** (`_worker.js`): riceve solo gli indirizzi elencati in `_routes.json`:
  - `/api/player/login`, `/api/player/progress`, `/api/players` — giocatori (nome, livello, record, punteggio);
  - `/api/leaderboard` — classifica (V44): miglior punteggio di ogni giocatore, i primi 100, sola lettura;
  - `/api/dance-config`, `/api/dance-history`, `/dance-config.json` — matrice dei movimenti e storico;
  - `/index.html`, `/admin.html` — per rispondere senza la redirezione che Pages fa sui `.html`;
  - `*.mp3`, `*.mp4` — per le richieste «Range» (risposta 206): Pages da solo risponde sempre col file
    intero, e Safari su iPhone non riproduce audio/video senza 206.
- **Base D1**, due tabelle create dal Worker al primo uso:
  - `players` (key, name, level, best_level, games, score, best_score, created_at, updated_at) — le colonne `score` e
    `best_score` (V44) vengono aggiunte dal Worker alla prima richiesta, senza toccare le righe esistenti;
  - `docs` (name, body, updated_at): `dance-config` (matrice attiva) e `dance-history` (ultime 60).
- **Perché D1 e non KV o un file JSON**: un file distribuito col sito non si può modificare; KV propaga
  le scritture con ritardo (fino a 60 s), mentre dopo «APPLICA» l'amministrazione rilegge subito la
  matrice. D1 restituisce sempre l'ultima scrittura. Il punteggio resta nel browser (localStorage), come prima.
- **Matrice di partenza**: `cloudflare/seed/` contiene la matrice attiva e lo storico ripresi dal PC di
  prova il 24/12/2026. Il Worker li scrive nella base **solo se è vuota**; poi comanda l'amministrazione.

## Pubblicare una nuova versione

1. Dalla branch da pubblicare: `node cloudflare/build.mjs` → cartella `dist-cloudflare/`
   (solo i file seguiti da git; niente `android/`, `tools/`, `docs/`, `deploy/`, `cloudflare/`).
2. Cruscotto Cloudflare → Workers & Pages → `pizzica-master` → **Create deployment** → *Production* →
   trascinare la **cartella** `dist-cloudflare` → **Save and deploy**.
   - Uno zip unico non va: il cruscotto rifiuta i file oltre 25 MiB, zip compreso.
   - Cloudflare riconosce i file già caricati: dopo la prima volta partono solo quelli cambiati.
3. Controllo: `python tools/check_cloudflare.py https://pizzica-master.pages.dev`.

In alternativa, con lo strumento ufficiale (chiede una volta l'autorizzazione dell'account, `wrangler login`):
`wrangler pages deploy dist-cloudflare --project-name pizzica-master`.

**Tornare a una versione precedente**: cruscotto → `pizzica-master` → Deployments → sulla distribuzione
voluta, menu «…» → *Rollback to this deployment*. I dati (D1) non cambiano.

**Prova in locale** (nessun account): `wrangler pages dev dist-cloudflare --d1 DB`.

## Limiti del piano gratuito (documentazione ufficiale, controllata il 24/12/2026)

| Risorsa | Limite Free | Uso previsto (5–10 giocatori) |
|---|---|---|
| Richieste al Worker (Pages Functions) | 100 000 al giorno | qualche centinaio |
| Richieste ai file statici | gratuite, senza limite | — |
| File per sito (caricamento dal cruscotto) | 1 000 (20 000 con wrangler) | circa 700 |
| Dimensione di un file | 25 MiB | il più grande: 12,4 MiB |
| D1: righe lette / scritte | 5 milioni / 100 000 al giorno | poche decine |
| D1: spazio | 500 MB per base, 5 GB in tutto | pochi KB |
| Distribuzioni | 500 al mese | — |

Superato un limite giornaliero, il servizio risponde con un errore fino a mezzanotte UTC: **non parte
nessun addebito**. Il progetto è impostato su «Fail open»: finite le richieste del Worker, il gioco
continua a caricarsi (matrice di default, progressi sul dispositivo).

## Da sapere

- Il salvataggio della matrice e l'elenco dei giocatori sono **senza token** (ordine dell'owner, V31):
  chi conosce l'indirizzo dell'amministrazione può cambiare i passi. I valori accettati sono solo nomi di
  movimenti; lo storico conserva le ultime 60 matrici.
- Tetto di sicurezza: 2 000 giocatori registrati (`MAX_PLAYERS` nel Worker).
- L'app Android (TWA) punta ancora a `apps.marofai.site`: non è stata toccata.
