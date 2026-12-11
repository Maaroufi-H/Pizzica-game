# Strumenti del motore di movimenti (V16–V34)

* `bvh_dancer.py` — motion capture CMU (BVH) → scheletro → sprite; foulard simulato (`--hanky`), composizione (`--upper`), filtro giri (`--maxyaw`); V23: il ballerino ridisegnato (`--man2` = `render_man2`, lembi della fascia simulati con `add_sash`).
* `pose_extract.py` — video → pose 3D per immagine (MediaPipe PoseLandmarker, modello `pose_landmarker_full.task` da scaricare).
* `video_dancer.py` — pose video → scheletro del gioco, ciclo di passo, selezione di boucle distinte, export a tempo (`--man` / `--woman`), medley; V23: durate esatte (`EXACT`, `REAL_BPM`, `frame_durations`), ciclo di passo imposto (`FORCE_L`).
* `v23_uomo.py` — V23: rifà tutti gli sprite di lui col nuovo disegno dalle stesse catture e rimette a tempo quelli di lei senza ricodifica (`python tools/v23_uomo.py <bvh> <pose> <uscita> --prima <sprite V22>`).
* `v24_danza.py` — V24: rifà gli sprite «a tempo» di lui e di lei dalle stesse catture video, più vivi: spostamento laterale vero, ossa di lunghezza costante, gesti più ampi, saltello che stacca da terra, appoggio sul battito, ombra, gonna e capelli simulati, stessa taglia per tutti i passi (`python tools/v24_danza.py <pose> <uscita> [--solo m18,w12] [--bpms 96] [--senza-medley]`).
* `v25_passi.py` — V25: i dieci passi del tutorial come passi NUOVI (m…v), da `pose_basic.npz`, con il motore, la scala e il riquadro della V24 (`python tools/v25_passi.py <pose> <uscita> [--solo m21,w15] [--bpms 96] [--prova 43.5:41:2]`; `--prova` rende una finestra «inizio:immagini:ripetizioni» per giudicarla prima di sceglierla).
* `v26_aspetto2.py` — V26: secondo disegno dei due ballerini (sprite `…d@…`) per tutti i passi a tempo, con gli stessi motori V24/V25; corregge lo scambio dei toni dei pantaloni (`python tools/v26_aspetto2.py <pose> <uscita> [--solo m21,w15] [--bpms 96] [--solo-v24|--solo-v25] [--senza-medley]`).
* `v33_aspetto2_cmu.py` — V33: secondo disegno anche per i passi a–e (CMU, non a tempo): sprite `m9e…m13e`, `w4e…w7e`, stesse boucle e stesso numero di immagini degli sprite dell'aspetto 1, con tavole di confronto (`python tools/v33_aspetto2_cmu.py <bvh> <uscita> [--solo m9,w4] [--prima <sprite aspetto 1>]`).
* `v34_scarpe_bianche.py` — V34: scarpe bianche per lui nell'aspetto 2, sprite ri-resi con gli stessi motori (`…dw@tempo`, `…ew`), tavole di confronto e verifica pixel (`python tools/v34_scarpe_bianche.py <pose> <bvh> <uscita> [--solo m14,m9] [--solo-tempo|--solo-cmu] [--prima <sprite aspetto 2>]`).
* `bpm.py` — tempo (bpm) e primo battito di un file audio.
* `build_man_sprite.py` — normalizzazione delle immagini (corpo 156 px su tela 160) usata dagli sprite V16–V20.

Vedi `docs/DANZA.md` §3–§10.
