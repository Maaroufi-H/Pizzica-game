"""V25 — PASSI NUOVI dallo stesso tutorial «8 passi fondamentali nella pizzica» (pose_basic.npz, docs/DANZA.md §11).

    python tools/v25_passi.py <cartella_pose> <cartella_uscita> [--solo m21,w15] [--bpms 96,99,129,144] [--prova 43.5:41:2,57.83:42:2]

  cartella_pose    pose_training.npz pose_basic.npz   (servono tutti e due: la taglia è quella della V24)
  cartella_uscita  riceve m21c@96.webp … w18c@144.webp, v25_passi.json
  --prova          resa di prova (solo lui, primo tempo) di finestre «inizio_s:lunghezza_immagini:ripetizioni»

La V24 ha reso più ampi i sei passi già scelti: alla taglia del gioco (60–90 px) non si vedeva. Qui si
prendono ALTRI momenti dello stesso video, scelti perché la SAGOMA è diversa (un braccio solo in alto,
braccia aperte in croce, ginocchio alto) e perché il ballerino si muove di più (scan: energia 1,8–2,5
contro 1,4 dei passi j e k). Motore, taglia e riquadro sono quelli della V24 (tools/v24_danza.py): i 56
sprite esistenti non cambiano.

Differenze rispetto alla V24, solo per questi passi:
  - il ciclo del passo dura 1,3–1,4 s: la finestra (L immagini) è UN ciclo, ripetuto 2 volte in 4 battiti;
  - stacco da terra e spostamento laterale possono essere più grandi (BOOST), perché a 60 px un saltello
    di 4 px è il minimo che l'occhio vede.
"""
import json, os, sys, time
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import v24_danza as v24

SRC = 'pose_basic.npz'
# (lui, lei, inizio s, L immagini, ripetizioni in 4 battiti, nome)
NEW_STEPS = [
    ('m21', 'w15', 57.83, 42, 2, 'm braccia aperte, passo incrociato'),
    ('m22', 'w16', 40.73, 39, 2, 'n un braccio al cielo, mano al fianco'),
    ('m23', 'w17', 47.60, 42, 2, 'o giro, braccia al cielo'),
    ('m24', 'w18', 43.50, 41, 2, 'p ginocchia alte, braccia al cielo'),
    # il resto del tutorial (un passo per ogni danza mostrata: 10 in tutto con i quattro sopra)
    ('m25', 'w19',  8.17, 42, 2, 'q braccia al cielo, passi sul posto'),
    ('m26', 'w20', 15.53, 43, 2, 'r mani ai fianchi, apertura laterale'),
    ('m27', 'w21', 19.80, 44, 2, 's mani ai fianchi, passo in avanti'),
    ('m28', 'w22', 28.83, 42, 2, 't braccia alte, spostamento'),
    ('m29', 'w23', 32.60, 42, 2, 'u mani ai fianchi, saltello puntato'),
    ('m30', 'w24', 37.07, 44, 2, 'v mani ai fianchi, busto che si avvita'),
]
BOOST = dict(LIFT=1.6, LIFT_MAX=0.12, LIFT_MIN=0.075, DX_MAX=0.20, DX_GAIN=1.25)


def frozen_frame(pose, bd, vd):
    """scala e riquadro della V24, ricalcolati dagli stessi sei passi (devono restare identici)"""
    cache = {}; steps = []
    for mid, wid, src, t0, name in v24.STEPS:
        if src not in cache:
            fr, fps = vd.load_frames(str(pose / src)); L = v24.FORCE_L[src]
            torso_u = float(np.median([np.linalg.norm(f['Neck'] - f['Hips']) for f in fr]))
            hgt = float(np.median([f['Head'][1] - min(f['LeftFoot'][1], f['RightFoot'][1]) for f in fr]))
            raw = v24.lateral(pose / src, v24.ASPECT[src], L, torso_u, fr)
            cache[src] = (fr, fps, L, raw, hgt)
        fr, fps, L, raw, hgt = cache[src]
        dx = np.clip(raw * v24.DX_GAIN, -v24.DX_MAX * hgt, v24.DX_MAX * hgt)
        for f, x in zip(fr, dx): f['_dx'] = np.array([x, 0.0, 0.0])
        seg, height, info = v24.prepare(fr, fps, int(t0 * fps), L)
        steps.append((seg, height))
    scale_ref = float(np.median([s[1] for s in steps])) * 1.12
    tops, halves = zip(*[v24.extents(s[0], scale_ref) for s in steps])
    Q = max(max(tops) / (v24.FEET_Y / v24.CANVAS) * 1.01, 2 * max(halves) * 0.92)
    return scale_ref, Q, cache[SRC]


def prepare_new(vd, fr, fps, raw, hgt, t0, L, rep, lift_k=1.0):
    for k, v in BOOST.items(): setattr(v24, k, v)
    for k in ('LIFT', 'LIFT_MAX', 'LIFT_MIN'): setattr(v24, k, BOOST[k] * lift_k)
    dx = np.clip(raw * v24.DX_GAIN, -v24.DX_MAX * hgt, v24.DX_MAX * hgt)
    for f, x in zip(fr, dx): f['_dx'] = np.array([x, 0.0, 0.0])
    seg = vd.make_loop(fr, fps, int(round(t0 * fps)), L)
    # lo spostamento laterale deve chiudersi anche lui: tolta la deriva tra inizio e fine del ciclo
    d0 = float(seg[0]['_dx'][0]); mean = float(np.mean([f['_dx'][0] for f in seg[:L]]))
    for f in seg: f['_dx'] = np.array([float(f['_dx'][0]) - mean, 0.0, 0.0])
    if rep > 1: seg = [dict(f) for _ in range(rep) for f in seg[:L]] + [dict(seg[0])]
    seg = v24.exaggerate(seg)
    height = float(np.median([f['Head'][1] - min(f['LeftFoot'][1], f['RightFoot'][1]) for f in seg]))
    seg, n_crouch = v24.limit_crouch(seg, height)
    seg, h, lift = v24.add_lift(seg, height)
    seg, r0, m, a2, a4 = v24.beat_align(seg, h, lift)
    info = dict(inizio_s=t0, immagini=L, ripetizioni=rep, altezza=round(height, 2),
                rimbalzo_bacino_pct=round(float(h.max() - h.min()) / height * 100, 1), stacco_max_pct=round(float(lift.max()) / height * 100, 1),
                spostamento_laterale_pct=round(float(np.ptp([f['_dx'][0] for f in seg])) / height * 100, 1), rotazione_boucle=r0, appoggi_per_boucle=m)
    return seg, height, info


def main():
    args = sys.argv[1:]; solo = None; bpms = v24.BPMS; prova = None
    if '--solo' in args: i = args.index('--solo'); solo = set(args[i + 1].split(',')); del args[i:i + 2]
    if '--bpms' in args: i = args.index('--bpms'); bpms = tuple(int(x) for x in args[i + 1].split(',')); del args[i:i + 2]
    if '--prova' in args: i = args.index('--prova'); prova = args[i + 1].split(','); del args[i:i + 2]
    if len(args) != 2: raise SystemExit(__doc__)
    pose, out = (Path(a).resolve() for a in args); out.mkdir(parents=True, exist_ok=True)
    os.chdir(out)
    import bvh_dancer as bd, video_dancer as vd
    v24.bd, v24.vd = bd, vd
    if (out / 'v21_sprites').exists() and not any((out / 'v21_sprites').iterdir()): (out / 'v21_sprites').rmdir()
    bd.MODE = 'man2'; bd.MAX_YAW = None
    scale_ref, Q, (fr, fps, _, raw, hgt) = frozen_frame(pose, bd, vd)
    print(f'taglia V24: scala {scale_ref:.3f}, riquadro {Q:.1f} px', flush=True)
    report = {'taglia': dict(scala=round(scale_ref, 3), riquadro_px=round(Q, 1)), 'BOOST': BOOST}

    steps = NEW_STEPS
    if prova:
        steps = []
        for n, p in enumerate(prova):
            t0, L, rep = p.split(':'); steps.append((f'prova{n}', None, float(t0), int(L), int(rep), p))
        bpms = bpms[:1]
    todo = []
    for mid, wid, t0, L, rep, name in steps:
        lift_k = 1.0
        while True:                                   # lo stacco non deve far uscire le mani dal riquadro (braccia al cielo)
            seg, height, info = prepare_new(vd, fr, fps, raw, hgt, t0, L, rep, lift_k)
            top, half = v24.extents(seg, scale_ref)
            if top <= Q * (v24.FEET_Y - 1.0) / v24.CANVAS or lift_k < 0.3: break
            lift_k *= 0.9
        info['stacco_ridotto_a'] = round(lift_k, 2)
        info['alto_px_su_160'] = round(float(top) * v24.CANVAS / Q, 1); info['mezzo_largo_px_su_160'] = round(float(half) * v24.CANVAS / Q, 1)
        info['esce_dal_riquadro'] = bool(top > Q * v24.FEET_Y / v24.CANVAS or half > Q / 2)
        report[name] = info; print(name, info, flush=True)
        todo.append((mid, wid, seg, height))

    for woman in (False, True):
        for mid, wid, seg, height in todo:
            ident = wid if woman else mid
            if ident is None or (solo and ident not in solo): continue
            t = time.time(); dressed = v24.dress(seg, fps, height, woman)
            for bpm in bpms:
                fo = vd.retime(dressed, vd.n_frames(bpm, 4))
                outs = v24.render_frames(fo, scale_ref, woman, Q)
                p = out / f'{ident}{v24.SUFFIX}@{bpm}.webp'; v24.save_webp(outs, p, int(round(4 * 60000.0 / vd.REAL_BPM[bpm])))
                print(f'  {p.name}: {len(outs)} immagini, {p.stat().st_size} o, {time.time() - t:.0f} s', flush=True)
    if not prova: (out / 'v25_passi.json').write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    main()
