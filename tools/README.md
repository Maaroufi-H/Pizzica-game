# Strumenti del motore di movimenti (V16–V23)

* `bvh_dancer.py` — motion capture CMU (BVH) → scheletro → sprite; foulard simulato (`--hanky`), composizione (`--upper`), filtro giri (`--maxyaw`); V23: il ballerino ridisegnato (`--man2` = `render_man2`, lembi della fascia simulati con `add_sash`).
* `pose_extract.py` — video → pose 3D per immagine (MediaPipe PoseLandmarker, modello `pose_landmarker_full.task` da scaricare).
* `video_dancer.py` — pose video → scheletro del gioco, ciclo di passo, selezione di boucle distinte, export a tempo (`--man` / `--woman`), medley; V23: durate esatte (`EXACT`, `REAL_BPM`, `frame_durations`), ciclo di passo imposto (`FORCE_L`).
* `v23_uomo.py` — V23: rifà tutti gli sprite di lui col nuovo disegno dalle stesse catture e rimette a tempo quelli di lei senza ricodifica (`python tools/v23_uomo.py <bvh> <pose> <uscita> --prima <sprite V22>`).
* `bpm.py` — tempo (bpm) e primo battito di un file audio.
* `build_man_sprite.py` — normalizzazione delle immagini (corpo 156 px su tela 160) usata dagli sprite V16–V20.

Vedi `docs/DANZA.md` §3–§9.
