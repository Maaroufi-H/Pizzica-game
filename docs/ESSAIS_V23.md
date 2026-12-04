# Essais de la V23 (25/11/2026)

Le jeu de la branche `v22-tutorial` a été lu (game.js, index.html, style.css, sw.js), puis joué dans un Chrome
sans fenêtre en taille de téléphone (390 × 844, et 360 × 640 pour les petits écrans), servi par le serveur du
dépôt sur un port local. Chaque défaut ci-dessous a été **reproduit avant** d'être corrigé, puis **rejoué après**.
Les images sont dans `docs/essais_v23/` (à gauche avant, à droite après).

## Ce qui a été essayé, et ce qui ne l'a pas été

| Essayé (vu marcher) | Pas essayé, et pourquoi |
|---|---|
| Écran START, musique d'accueil dès le premier toucher | **Le son lui-même** : Chrome sans fenêtre est muet ; j'ai vérifié que la lecture avance, pas ce qu'on entend |
| Saisie du nom : PLAY reste éteint sans nom, avec 1 lettre, avec des espaces | **La base des joueurs** : le serveur local n'a pas de base (réponse 503). Vu : le jeu se replie sur le téléphone (« progressi salvati solo su questo dispositivo ») ; non vu : la reprise du niveau depuis la base |
| PLAY, compte à rebours, démonstration, minuterie (0 au moment exact où la séquence finit) | **Le service worker tel que le jeu l'installe** : il ne s'enregistre que sur https. Je l'ai enregistré à la main sur l'adresse locale pour essayer son code |
| Les tessere (2, 3 et 4), bonne et mauvaise réponse, analyse d'erreur, « Ripeti l'errore », « Coraggio » | **Un vrai téléphone et l'application Android** |
| Les 15 niveaux à la suite (profil `hatem_admin`), les 5 musiques, l'écran final, « GIOCA ANCORA » | **Le site de production** : il ne répondait pas ce jour-là |
| Le tutoriel de 4 pages (flèches dans les deux sens, retour au menu) | |
| Le changement de taille d'écran (portrait ↔ paysage) sur chaque écran | |
| Le service worker : installation, 24 fichiers en cache, rechargement hors ligne, musique hors ligne | |
| 30 000 tirages de séquences (2 000 par niveau) : aucune séquence hors grammaire, aucun doublon entre tessere, la bonne séquence jamais modifiée | |

## A. Défauts corrigés

| N° | Défaut | Comment le reproduire | Preuve | Gravité |
|---|---|---|---|---|
| 1 | **L'écran d'analyse d'erreur ne défile pas : le titre sort de l'écran**, et sur un petit téléphone le haut devient inatteignable. Cause : quatre accolades `}` en trop dans `style.css` (anciennes lignes 634, 710, 739, 1433) ; le navigateur ignore la règle qui suit chacune, dont celle qui rendait cet écran défilant | Téléphone : se tromper de tessera → « Frustrato/a? » → attendre la fin de l'analyse | Avant : `overflow-y: visible`, titre à −28 px du haut (390 × 844), −41 px et sous-titre coupé (360 × 640) ; l'animation `dancerStep`, écrite dans le fichier, absente de la liste de celles que le navigateur reconnaît. Après : `overflow-y: auto`, titre à +41 px et +19 px, tout tient à l'écran. `confronto_390.jpg`, `confronto_360.jpg` | Haute sur petit écran |
| 2a | **Compte à rebours jamais annulé — profil `hatem_admin`** : « SALTA LIVELLO » pendant le 3-2-1 de la démonstration laisse tourner l'ancienne chaîne | `hatem_admin` → PLAY → SALTA pendant le « 3 » → LIVELLO SUCCESSIVO | Avant : derrière « HAI VINTO » la minuterie repart (9, 8, 7…) ; au niveau suivant deux comptes à rebours se mélangent, « GO! » s'affiche 0,26 s après le départ des tessere et elles deviennent cliquables en pleine séquence. Après : rien ne bouge derrière le panneau, un seul compte à rebours, « GO! » une seule fois, à la fin | Haute (c'est l'outil d'essai de l'owner) |
| 2b | Même cause : « SALTA » pendant le 3-2-1 des tessere | `hatem_admin` → PLAY → attendre les tessere → SALTA pendant le compte à rebours → attendre 10 s → toucher une tessera | Avant : « GO! » par-dessus « HAI VINTO », le jeu redevient actif, un toucher affiche « SBAGLIATO! » sur un niveau déjà gagné. Après : plus rien | Haute |
| 2c | Même cause, **pour tout joueur** : « Coraggio, riproviamo! » pendant le 3-2-1 de l'analyse | Mauvaise réponse → « Frustrato/a? » → toucher « Coraggio » dans les 3 premières secondes | Avant : erreur JavaScript `Cannot read properties of null (reading 'transitionTo')`, et le compte à rebours suivant disparaît une seconde trop tôt. Après : aucune erreur, 3-2-1 complet | Moyenne |
| 2d | Entre deux niveaux le menu réapparaissait 0,5 s avec PLAY cliquable | Gagner → LIVELLO SUCCESSIVO → toucher PLAY tout de suite | Avant : `startDemo` appelé 2 fois, deux démonstrations en même temps. Après : le menu ne réapparaît plus (intermezzo) | Faible (il faut être rapide) |
| 3 | **La durée réelle dépassait largement la durée du niveau** : le tirage s'arrêtait quand la cible était atteinte, puis devait encore « refermer » la séquence | 2 000 tirages par niveau (voir le tableau plus bas) | Avant : niveau 1 (cible 8 s) de 8,9 à **16,7 s** — plus long qu'un niveau 4 ; 34 % des tirages dépassent la cible de plus de 3 s au niveau 1, 54 % au niveau 2. Après : dépassement limité à 2,5 s à tous les niveaux (`CONFIG.MAX_OVERSHOOT`), durée croissante du niveau 1 au 15 | Moyenne |
| 4 | **La musique continuait quand l'application passait à l'arrière-plan** | Démonstration en cours → quitter l'application (ici : événement « page cachée » simulé) | Avant : la musique avance de 3,96 à 6,49 s pendant 2,5 s cachée. Après : en pause tant que la page est cachée, reprise au retour ; l'intermezzo attend lui aussi. **Simulé, pas essayé sur un vrai téléphone** | Moyenne |
| 5a | Tutoriel : le carreau n'était jamais re-mesuré et s'écrasait téléphone couché | Tutoriel → tourner le téléphone | Avant : carreau de 172 × 88 px, danseuse hors du carreau. Après : 211 × 211, texte à gauche, tout tient. `tutoriel_paysage.jpg` | Moyenne dans un navigateur ; sans objet dans l'application, verrouillée en portrait |
| 5b | Menu : le carreau était re-mesuré pendant qu'il était caché (repli sur 200 px) | Tutoriel → tourner deux fois → TORNA AL MENU | Avant : danseurs de 44 px au lieu de 52, pieds à 53 px du centre pour un cercle de 62,5 px. Après : 52 px, pieds sur le cercle. `menu_rotation.jpg` | Idem |
| 6 | Tutoriel, page 3 : la boucle repartait tournée de 90° (l'avancée « verticale » du texte devenait horizontale un tour sur deux) ; deux piroette de suite à chaque reprise | Tutoriel → page 3 → regarder trois tours | Avant : angle de la roue au début de chaque avancée 0°, 90°, **90°, 180°**… Après : 0°, 90°, 0°, 90° ; aucune piroetta double | Faible |
| 7 | Analyse d'erreur : (a) les deux carreaux n'étaient pas alignés (le second se décalait selon la longueur du texte) ; (b) le 3-2-1 était invisible, caché derrière l'écran ; (c) « Ripeti l'errore » était visible avant qu'une erreur ait été montrée ; (d) « Ripeti l'errore » rejouait l'erreur depuis une autre position | Voir n° 1 | (a) avant : carreaux à 75 et 52 px du bord ; après : 75 et 75. (d) avant : angles des deux roues 0° / 180° puis 0° / 360° ; après : retour à l'angle d'avant l'erreur, puis rejeu. `confronto_ouverture.jpg` | Faible à moyenne |
| 8 | « RIVEDI MODELLO » : la minuterie de la lecture interrompue continuait de décompter pendant le 3-2-1 | Démonstration → RIVEDI MODELLO | Avant : 14, 10, 9, 8, 7 puis 14. Après : 10 pendant tout le compte à rebours | Faible |
| 9 | Textes : « la sequenza era **gia** finita » ; « CLICCA SULLA COPPIA CORRETTA! » restait affiché sous le résultat | — | Corrigé : « già » ; ligne effacée au toucher | Faible |
| 10 | Page de secours de la racine (`deploy/landing/index.html`) : le script renvoyait à `/v19/`, la balise à `/v22/` | Lecture du fichier | Les trois renvois disent `/v23/` | Faible (la racine répond d'abord par une redirection du serveur) |

Durée réelle de la démonstration, en secondes, sur 2 000 tirages par niveau :

| Niveau | Cible | Avant : min – moyenne – max | Après : min – moyenne – max |
|---|---|---|---|
| 1 | 8 | 8,9 – 10,8 – **16,7** | 8,9 – 9,5 – 10,3 |
| 2 | 10 | 10,3 – 13,0 – 18,7 | 10,3 – 11,2 – 12,1 |
| 3 | 12 | 12,1 – 14,3 – 19,9 | 12,1 – 13,4 – 14,5 |
| 5 | 16 | 16,3 – 18,5 – 24,1 | 16,3 – 17,2 – 18,5 |
| 8 | 22 | 22,3 – 25,2 – 30,7 | 22,3 – 23,3 – 24,1 |
| 12 | 30 | 30,1 – 32,8 – 38,6 | 30,1 – 31,3 – 32,5 |
| 15 | 38 | 38,0 – 40,7 – 46,6 | 38,0 – 39,2 – 40,5 |

## B. Choix de conception : proposés, non changés

| N° | Constat | Proposition |
|---|---|---|
| B1 | Aux premiers niveaux, la mauvaise tessera ne se distingue souvent de la bonne que parce qu'elle **continue après la fin** (36 % des parties au niveau 1, 39 % au niveau 2, 20 % au niveau 3, avant la correction n° 3). Les deux couples font la même chose jusqu'au bout | Faire diverger la mauvaise séquence à l'intérieur de la séquence |
| B2 | Le joueur doit attendre la fin de **toutes** les tessere avant de pouvoir toucher, même quand il a déjà reconnu la bonne ; une mauvaise séquence peut durer plusieurs secondes de plus | Autoriser le toucher dès que la bonne tessera a fini, ou borner aussi la durée des mauvaises |
| B3 | « RICOMINCIA », à côté de « LIVELLO SUCCESSIVO », ramène au niveau 1 sans demander confirmation (le progrès reste enregistré : au retour on reprend au bon niveau) | Demander confirmation, ou l'éloigner |
| B4 | Hors ligne, une musique jamais écoutée n'est pas en cache : le niveau est muet (le jeu continue) | Mettre les musiques en cache en arrière-plan |
| B5 | Si on quitte l'application pendant une démonstration, la séquence continue sans être vue (seule la musique est maintenant mise en pause) | Mettre aussi la séquence en pause |
| B6 | Pendant la connexion du joueur, rien ne s'affiche (jusqu'à 5 s si le serveur ne répond pas) | Un mot d'attente sous le nom |
| B7 | La signature dit « V2 (09-2026) » | La date est restée telle quelle : à l'owner de dire s'il faut « 11-2026 » |
| B8 | L'ancien « pas de danse » CSS (`dancerStep`) n'a jamais été joué depuis la V12 (accolade en trop) | Je ne l'ai pas activé : le rendu validé ne change pas ; la règle morte est retirée |

## C. Ajouts de la V23 essayés

* **Intermezzo** : les 15 textes s'affichent sans déborder (390 × 844, 360 × 640 et paysage), de 2 à 5 lignes ;
  temps de lecture de 6,1 à 12,7 s ; un toucher dans les 450 premières millisecondes est ignoré, ensuite il passe ;
  la musique du niveau suivant joue déjà et ne repart pas de zéro au début de la démonstration ; après le 15e
  niveau, le dernier texte s'affiche par-dessus le menu. `intermezzo.jpg`
* **Danse** : aucun fichier manquant aux quatre tempos pour tous les mouvements du catalogue ; le pas change à
  l'avancée et revient à la piroetta suivante, avec le fondu ; le service worker installe son nouveau pré-chargement
  (23 fichiers) ; la page d'administration affiche toutes les vignettes. Détail dans `docs/DANZA.md` §9.
