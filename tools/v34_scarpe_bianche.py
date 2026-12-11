"""V34 — SCARPE BIANCHE per lui nell'aspetto «Nuovo» (aspetto 2), a scelta: «nere» (sprite di sempre) / «bianche».

    python tools/v34_scarpe_bianche.py <cartella_pose> <cartella_bvh> <cartella_uscita> [--solo m14,m9] [--solo-tempo | --solo-cmu] [--prima <cartella sprite aspetto 2>]

  cartella_pose    pose_training.npz, pose_basic.npz (tutorial, MediaPipe; vedi docs/DANZA.md §9.2)
  cartella_bvh     55_01.bvh 61_02.bvh 93_05.bvh 60_01.bvh 49_02.bvh (CMU, mirror GitHub una-dinosauria/cmu-mocap)
  cartella_uscita  riceve m14dw@96.webp … m30dw@144.webp (68 file) e m9ew.webp … m13ew.webp (5 file)
  --prima          cartella con gli sprite dell'aspetto 2 a scarpe nere (m14d@96.webp …, m9e.webp …): tavole di confronto
                   sopra/sotto (confronto_<id>.png) e verifica pixel per pixel (v34_verifica.json): fuori dalle scarpe
                   nessun pixel cambia

NON si ricolorano i pixel: gli sprite sono RI-RESI dagli stessi motori dell'aspetto 2 (tools/v26_aspetto2.py per i passi
a tempo f…v, tools/v33_aspetto2_cmu.py per i passi a–e CMU), con le stesse catture, le stesse boucle, la stessa scala e
lo stesso riquadro; cambia solo il colore di riempimento della scarpa (`bvh_dancer.SHOE`): bianco, col contorno scuro
di sempre (`taper` disegna prima il contorno `LINE`, poi il colore), così la scarpa resta leggibile sul lastricato chiaro.
Nomi nuovi (suffisso «dw» / «ew»): gli sprite a scarpe nere («d» / «e») non si toccano (cache di 24 h).
"""
import json, os, sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

WHITE = (246, 246, 242)                    # scarpa bianca (il contorno resta bd.LINE)
TEMPO_IDS = [f'm{i}' for i in range(14, 31)]   # f…v + medley l (m20): sprite «…d@tempo» -> «…dw@tempo»
CMU_IDS = ['m9', 'm10', 'm11', 'm12', 'm13']   # a–e: «…e.webp» -> «…ew.webp»
BPMS = (96, 99, 129, 144)


def frames_of(path):
    im = Image.open(path); out = []
    for i in range(getattr(im, 'n_frames', 1)):
        im.seek(i); out.append(im.convert('RGBA').copy())
    return out


def sheet(old, new, path, step):
    """tavola: sopra scarpe nere, sotto scarpe bianche, le stesse immagini, su fondo chiaro come il lastricato"""
    sel = list(range(0, len(new), step)); cell = 120
    im = Image.new('RGBA', (cell * len(sel), cell * 2 + 4), (214, 200, 176, 255))
    for col, i in enumerate(sel):
        if old and i < len(old):
            o = old[i].resize((cell, cell), Image.LANCZOS); im.paste(o, (col * cell, 0), o)
        n = new[i].resize((cell, cell), Image.LANCZOS); im.paste(n, (col * cell, cell + 4), n)
    im.save(path)


def verify(old, new):
    """pixel cambiati fra scarpe nere e bianche: devono essere pochi (solo le scarpe) e, dove cambiano, il vecchio
    era scuro (scarpa nera o il suo contorno) o il nuovo è chiaro. Ritorna il conto per lo sprite intero."""
    tot = changed = suspicious = 0
    for a, b in zip(old, new):
        A = np.asarray(a, dtype=np.int16); B = np.asarray(b, dtype=np.int16)
        diff = np.abs(A - B).max(axis=2) > 6
        tot += diff.size; changed += int(diff.sum())
        # sospetto: un pixel cambiato che non era scuro prima né chiaro dopo (es. pantalone o capelli)
        old_dark = A[..., :3].max(axis=2) < 70; new_light = B[..., :3].min(axis=2) > 150; alpha_edge = (A[..., 3] < 250) | (B[..., 3] < 250)
        suspicious += int((diff & ~old_dark & ~new_light & ~alpha_edge).sum())
    return dict(immagini=len(new), pixel=tot, cambiati=changed, percento=round(100.0 * changed / max(1, tot), 3), sospetti=suspicious)


def main():
    args = sys.argv[1:]; prima = None; solo = None; which = ('tempo', 'cmu')
    if '--prima' in args:
        i = args.index('--prima'); prima = Path(args[i + 1]).resolve(); del args[i:i + 2]
    if '--solo' in args:
        i = args.index('--solo'); solo = set(args[i + 1].split(',')); del args[i:i + 2]
    if '--solo-tempo' in args: which = ('tempo',); args.remove('--solo-tempo')
    if '--solo-cmu' in args: which = ('cmu',); args.remove('--solo-cmu')
    if len(args) != 3: raise SystemExit(__doc__)
    pose, bvh, out = (Path(a).resolve() for a in args); out.mkdir(parents=True, exist_ok=True)
    cwd = os.getcwd(); os.chdir(out)        # video_dancer crea una cartella dove viene importato
    import bvh_dancer, v26_aspetto2, v33_aspetto2_cmu
    os.chdir(cwd)
    bvh_dancer.SHOE = WHITE                 # l'unica differenza di disegno

    if 'tempo' in which:
        ids = [m for m in TEMPO_IDS if not solo or m in solo]
        if ids:
            v26_aspetto2.SUFFIX = 'dw'
            sys.argv = [sys.argv[0], str(pose), str(out), '--solo', ','.join(ids)]
            v26_aspetto2.main()
    if 'cmu' in which:
        v33_aspetto2_cmu.MAN = [(mid, new + 'w', clip, n, yaw, up, old) for mid, new, clip, n, yaw, up, old in v33_aspetto2_cmu.MAN if not solo or mid in solo]
        v33_aspetto2_cmu.WOMAN = []
        if v33_aspetto2_cmu.MAN:
            sys.argv = [sys.argv[0], str(bvh), str(out)]
            v33_aspetto2_cmu.main()

    # tavole di confronto e verifica
    report = {}
    pairs = []
    if 'tempo' in which:
        for m in TEMPO_IDS:
            if solo and m not in solo: continue
            for bpm in BPMS: pairs.append((f'{m}d@{bpm}.webp', f'{m}dw@{bpm}.webp'))
    if 'cmu' in which:
        for m in CMU_IDS:
            if solo and m not in solo: continue
            pairs.append((f'{m}e.webp', f'{m}ew.webp'))
    for old_name, new_name in pairs:
        p = out / new_name
        if not p.exists(): report[new_name] = 'MANCA'; continue
        new = frames_of(p); report[new_name] = {'immagini': len(new)}
        if prima and (prima / old_name).exists():
            old = frames_of(prima / old_name)
            report[new_name] = verify(old, new); report[new_name]['immagini_prima'] = len(old)
            if old_name.endswith('@96.webp') or '@' not in old_name:
                sheet(old, new, out / f"confronto_{new_name.split('@')[0].replace('.webp', '')}.png", max(1, len(new) // 10))
        print(new_name, report[new_name], flush=True)
    (out / 'v34_verifica.json').write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    main()
