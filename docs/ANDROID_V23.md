# Android (V23) — ce qui est prêt, comment signer et publier

## 1. L'application est une « TWA » : ce que ça veut dire

* L'application Android **ne contient pas le jeu**. C'est une fenêtre plein écran de Chrome qui ouvre
  `https://apps.marofai.site/`. La racine du site renvoie à la version courante (fichier `CURRENT` sur le serveur).
* Donc : **dès que la V23 est déployée sur le site** et que la racine y renvoie, l'application déjà installée chez
  les joueurs montre la V23 à son prochain lancement. Il n'y a rien à envoyer à Google Play pour cela.
* **Un nouveau fichier `.aab` ne sert que pour changer ce qui est dans l'application elle-même** : numéro de
  version, nom, icône, écran de démarrage, couleurs, adresse de départ, niveau d'API visé — ou pour publier une
  « mise à jour » sur la fiche Google Play, qui exige un numéro de version plus grand.
* Si le site est arrêté, l'application n'affiche rien (elle ne garde que ce que le service worker a déjà mis en cache).
* Pour que l'application s'ouvre sans barre d'adresse, `https://apps.marofai.site/.well-known/assetlinks.json` doit
  contenir l'empreinte SHA-256 de la clé qui a signé l'application **installée** : la clé d'envoi (« upload ») pour un
  APK installé à la main, et **en plus** la clé de signature de Google Play pour une installation depuis le Play Store.

## 2. Ce qui est prêt dans le dépôt (sans aucune clé)

| Élément | État |
|---|---|
| Numéro de version | `android/app/build.gradle` et `android/twa-manifest.json` : **2.1.0, versionCode 3** (avant : 2.0.0, 2) |
| Manifeste web | `manifest.webmanifest` : nom, `start_url` `/`, plein écran, portrait ; icônes 192, 512 et 512 « maskable » présentes et aux bonnes tailles ; la copie embarquée dans l'application (`android/app/src/main/res/raw/web_app_manifest.json`) dit la même chose |
| Service worker | `sw.js` : cache `pizzica-v29-1` ; les 23 fichiers du pré-chargement existent tous (installation essayée dans Chrome) ; un nouveau cache efface l'ancien |
| Fichiers du jeu | `index.html` charge `style.css?v=2300` et `game.js?v=2300` |
| Lien application ↔ site | `.well-known/assetlinks.json` et `deploy/landing/.well-known/assetlinks.json` : même contenu (empreinte de la clé d'envoi) |
| Page de secours de la racine | `deploy/landing/index.html` : le script renvoyait encore à `/v19/` alors que la balise disait `/v22/` → les trois renvois disent `/v23/` |
| Fiche Google Play | les captures de 2.0.0 (dossier `Downloads\Pizzica-PlayStore\`) montrent l'ancien danseur ; de nouvelles captures 1080 × 1920 sont dans `Documents\Pizzica-pub\fiche-play\` (hors dépôt) |

Rien n'a été signé, rien n'a été envoyé, le dossier des clés n'a pas été ouvert.

## 3. Marche à suivre

### A. Mettre la V23 en ligne (c'est ce qui met à jour l'application)

D'après les notes du projet (à relire avant de lancer, le serveur a pu changer) :

1. Pousser la branche : `git push origin v23-intermezzi`.
2. Sur le serveur : `git -C /opt/pizzica-game/app fetch origin` puis
   `git -C /opt/pizzica-game/app worktree add --detach /opt/pizzica-game/versions/v23 origin/v23-intermezzi`.
3. Faire pointer la racine sur la V23 : écrire `v23` dans `/opt/pizzica-game/versions/CURRENT` ; lien `versions/admin` → `v23`.
4. Copier `deploy/landing/` (page de secours et `.well-known/`) à la racine servie.
5. Le serveur lui-même (`deploy/server.mjs`) n'a pas changé en V23 : pas de redémarrage nécessaire.
6. Vérifier depuis un téléphone : la racine ouvre `/v23/` ; après un niveau gagné, l'écran avec deux lignes de texte
   apparaît (c'est la signature de la V23).
7. La matrice de danse enregistrée sur le serveur (`dance-config.json`) garde la priorité sur les nouvelles valeurs
   de base : pour essayer celles de la V23, page d'administration → « Valori di base » → « Salva la matrice ».

### B. Publier une mise à jour sur Google Play (seulement si on le veut)

1. Construire le paquet, depuis `android\` (invite de commandes) :
   `.\gradlew.bat bundleRelease`
   (depuis Git Bash : `export MSYS2_ARG_CONV_EXCL='*'` puis `cmd /c ".\gradlew.bat bundleRelease"`).
   Résultat, non signé : `android\app\build\outputs\bundle\release\app-release.aab`.
2. Le signer avec la clé d'envoi (dossier des clés, hors dépôt ; `JAVA_HOME` = JDK 21 ; chemins écrits `C:/…`) :
   `jarsigner -keystore <dossier des clés>/pizzica-release.keystore -storetype PKCS12 -signedjar pizzica-master-2.1.0.aab app/build/outputs/bundle/release/app-release.aab pizzica`
   (le mot de passe est demandé au clavier ; `pizzica` est le nom de la clé).
3. Contrôler : `jarsigner -verify pizzica-master-2.1.0.aab` doit répondre « jar verified ».
4. Google Play Console → l'application → Production (ou Test interne) → Créer une release → déposer le `.aab` →
   notes de version → envoyer en examen. Texte proposé :
   « Novità: fra un livello e l'altro, due righe sulla pizzica e sul Salento. Il ballerino è stato ridisegnato e i
   passi seguono il tempo della musica. Correzioni varie. »
5. Après la première mise en ligne par le Play Store : Play Console → Intégrité de l'application → copier
   l'empreinte SHA-256 de la **clé de signature de l'application** → l'ajouter à côté de la première dans les deux
   fichiers `assetlinks.json` → remettre la page de secours en ligne (étape A.4). Sans cela, l'application installée
   depuis le Play Store affiche la barre d'adresse de Chrome.

## 4. Ce qui n'a pas pu être vérifié

* Le site de production ne répondait pas le 25/11/2026 (ni depuis ce PC, ni depuis un lecteur extérieur) : la
  redirection de la racine, le fichier `assetlinks.json` servi et la matrice de danse en ligne n'ont pas été lus.
* Aucun essai sur un vrai téléphone ni dans l'application installée.
