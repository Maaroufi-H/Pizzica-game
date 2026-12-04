# Intermezzi (V23) — i testi fra un livello e il successivo

Dopo ogni livello superato, prima del successivo, il gioco mostra **due righe** (schermo `#interlude`):
i due ballerini su un tondo del lastricato, il nome del livello che arriva, il testo, una barra che
indica il tempo di lettura. **Un tocco** (o Invio / Spazio) passa oltre; altrimenti lo schermo si chiude
da solo dopo `2,5 s + 0,33 s per parola` (fra 6 e 14 s). Se l'app va in background l'intermezzo aspetta
il ritorno del giocatore. La musica è già quella del livello che arriva.

**Dove si cambiano**: un solo elenco, `INTERMEZZI`, in `game.js` (la riga *n* appare quando si supera il
livello *n*; la 15ª saluta chi ha finito, sopra il menu). I tempi sono in `CONFIG.INTERLUDE_*`.

**Regola seguita**: ogni fatto culturale citato è verificato (colonna «Fonte»); dove non c'è fonte il
testo è solo un'immagine e non afferma nulla.

| Dopo il livello | Testo (italiano) | Traduction française | Fatto citato → fonte |
|---|---|---|---|
| 1 | Il tamburello ha dato il primo colpo e la ronda ti ha fatto posto. Resta nel cerchio: la notte è appena cominciata. | Le tamburello a donné le premier coup et la ronde t'a fait une place. Reste dans le cercle : la nuit ne fait que commencer. | La *ronda* è il cerchio di musicisti, ballerini e curiosi; il tamburello dà la scansione ritmica → [1] |
| 2 | Sei nel Salento, il tacco d'Italia, fra l'Adriatico e lo Ionio. Qui d'estate la musica non va mai a dormire. | Tu es dans le Salento, le talon de l'Italie, entre l'Adriatique et la mer Ionienne. Ici, l'été, la musique ne va jamais se coucher. | Salento = tacco dello Stivale, fra Ionio e Adriatico → [2] |
| 3 | Un tempo bastava sventolare un fazzoletto per invitare qualcuno a ballare. Tu hai appena scelto la coppia giusta: il prossimo invito è per te. | Autrefois, il suffisait d'agiter un mouchoir pour inviter quelqu'un à danser. Tu viens de choisir le bon couple : la prochaine invitation est pour toi. | Il fazzoletto «veniva usato nel momento del ballo per invitare, sventolandolo, il partner prescelto» → [1]. (Non diciamo «simbolo d'amore»: la stessa fonte la chiama credenza moderna.) |
| 4 | Si credeva che la musica e la danza guarissero dal morso della taranta. A te, per andare avanti, basta la memoria. | On croyait que la musique et la danse guérissaient de la morsure de la tarentule. À toi, pour avancer, la mémoire suffit. | Tarantismo: «attraverso la musica e la danza era possibile dare guarigione ai tarantati» → [3] |
| 5 | Il primo giro di danze è tuo. Adesso nella ronda entra una coppia in più: tieni gli occhi su quella giusta. | Le premier tour de danses est à toi. Maintenant un couple de plus entre dans la ronde : garde les yeux sur le bon. | (gioco: dal livello 6 le coppie sono tre) |
| 6 | Nelle notti d'agosto le piazze si riempiono di luci e i tamburelli non si fermano più. Nemmeno tu, a quanto pare. | Les nuits d'août, les places se remplissent de lumières et les tamburelli ne s'arrêtent plus. Toi non plus, on dirait. | (immagine) |
| 7 | Ogni agosto la Notte della Taranta porta la pizzica di paese in paese, fino al grande concerto di Melpignano. Tu, intanto, sali di livello. | Chaque mois d'août, la Notte della Taranta promène la pizzica de village en village, jusqu'au grand concert de Melpignano. Toi, pendant ce temps, tu montes de niveau. | Festival itinerante in agosto nei comuni del Salento, Concertone finale a Melpignano → [4] |
| 8 | Da qui la ronda si riempie: quattro coppie, e giri che sembrano non finire mai. Conta ogni piroetta, come il tamburello conta i suoi colpi. | À partir d'ici la ronde se remplit : quatre couples, et des tours qui semblent ne jamais finir. Compte chaque pirouette, comme le tamburello compte ses coups. | (gioco: dal livello 9 quattro coppie e tre quarti di giro) |
| 9 | Avvicinarsi, incrociarsi, tornare indietro: nel cerchio ogni passo risponde a un altro passo. Tu li hai seguiti tutti. | S'approcher, se croiser, revenir en arrière : dans le cercle, chaque pas répond à un autre pas. Tu les as tous suivis. | (immagine: sono i movimenti del gioco) |
| 10 | A Torrepaduli, la notte di Ferragosto, la pizzica si fa scherma: due sfidanti duellano con le dita tese al posto dei coltelli. La tua sfida, invece, è tutta di memoria. | À Torrepaduli, la nuit du 15 août, la pizzica devient escrime : deux adversaires se battent en duel, les doigts tendus à la place des couteaux. Ton défi à toi est tout entier dans la mémoire. | Pizzica scherma alla festa di San Rocco a Torrepaduli (Ruffano), «la sera e la notte di Ferragosto»; «le mani o le dita (indice e medio) imitano la gestualità di un duello di coltello» → [1], [5] |
| 11 | Fuori dal cerchio ci sono ulivi, muretti a secco e un vento che sa di mare. Dentro c'è solo il ritmo: non perderlo adesso. | Hors du cercle il y a des oliviers, des murets de pierre sèche et un vent qui sent la mer. Dedans il n'y a que le rythme : ne le perds pas maintenant. | (immagine) |
| 12 | Il tamburello non accompagna: comanda. Finché batte, nessuno lascia la ronda. | Le tamburello n'accompagne pas : il commande. Tant qu'il bat, personne ne quitte la ronde. | (immagine; il tamburello dà la scansione ritmica → [1]) |
| 13 | Pochi arrivano fin qui, dove ogni passo pesa il doppio. Respira: ti restano due danze, quelle dei virtuosi. | Peu arrivent jusqu'ici, là où chaque pas pèse double. Respire : il te reste deux danses, celles des virtuoses. | (gioco: restano i livelli 14 e 15, «Virtuoso») |
| 14 | A Galatina, il 29 giugno, i tarantati andavano alla cappella di San Paolo a chiedere la guarigione. Di quel rito oggi resta la festa: una danza che non smette di girare. | À Galatina, le 29 juin, les « tarantati » (ceux que la tarentule avait mordus) allaient à la chapelle de Saint-Paul demander la guérison. De ce rite il reste aujourd'hui la fête : une danse qui ne s'arrête pas de tourner. | «La messa-esorcismo del 29 giugno nella chiesa di San Paolo di Galatina», i tarantati condotti al pozzo della cappella → [3], [6] |
| 15 | Hai ballato tutte e quindici le danze e la ronda ti saluta battendo le mani. Il cerchio però resta aperto: quando vuoi, si ricomincia. | Tu as dansé les quinze danses et la ronde te salue en battant des mains. Mais le cercle reste ouvert : quand tu veux, on recommence. | (immagine) |

## Fonti (lette il 25/11/2026)

1. Wikipedia, «Pizzica» — <https://it.wikipedia.org/wiki/Pizzica>
2. Italia.it (ENIT), «Il Salento» — <https://www.italia.it/it/puglia/il-salento>
3. Wikipedia, «Tarantismo» — <https://it.wikipedia.org/wiki/Tarantismo>
4. Sky TG24, «Notte della Taranta: cos'è e come nasce» — <https://tg24.sky.it/spettacolo/approfondimenti/notte-taranta-storia> ; Italia.it, «La Notte della Taranta» — <https://www.italia.it/en/puglia/things-to-do/event-notte-della-taranta>
5. Il Tacco di Bacco, «Festa di San Rocco e notte delle ronde» (Torrepaduli, notte fra il 15 e il 16 agosto) — <https://iltaccodibacco.it/puglia/eventi/210912.html>
6. Italia.it, «I luoghi della taranta a Galatina» — <https://www.italia.it/it/puglia/lecce/galatina/cosa-fare/luoghi-taranta-galatina>

## Cose volutamente NON scritte

* **«Pizzica» da «pizzico»**: l'etimologia è ripetuta ovunque, ma non l'abbiamo trovata in una fonte
  solida (la voce di Wikipedia non la riporta): il testo 4 parla solo della credenza sul morso.
* **«Danza di corteggiamento in cui non ci si tocca mai»**: la voce «Pizzica» precisa che «la pizzica
  pizzica tra uomo e donna non è necessariamente una danza di corteggiamento»: i testi non lo affermano.
