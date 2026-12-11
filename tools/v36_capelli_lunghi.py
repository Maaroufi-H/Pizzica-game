"""V36 — CAPELLI LUNGHI DI LUI (aspetto 2), PROTOTIPO da validare. Opzione come le scarpe: corti (di sempre) / lunghi.

    python tools/v36_capelli_lunghi.py <cartella_pose> <cartella_bvh> <cartella_uscita> [--solo m14,m21,m9] [--bianche] [--capelli hl|hs]

V37: --capelli hs = capelli lisci, taglio normale (m14ds@96 / m14dws@96, m9es / m9ews).

Stessi motori, catture, boucle, scala e riquadro dell'aspetto 2; cambia solo il disegno dei capelli
(`v26_aspetto2.HAIR_LONG = True`: massa mezzo-lunga fino al fondo della nuca, punte ondulate che seguono la testa,
frangia morbida di lato con la riga; viso libero). Nomi nuovi:
  scarpe nere    -> m14dh@96.webp …  m9eh.webp
  --bianche (V35)-> m14dwh@96.webp … m9ewh.webp
"""
import json, os, sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
TEMPO_IDS = [f'm{i}' for i in range(14, 31)]
CMU_IDS = ['m9', 'm10', 'm11', 'm12', 'm13']
BPMS = (96, 99, 129, 144)


def main():
    args = sys.argv[1:]; solo = None
    white = '--bianche' in args
    if white: args.remove('--bianche')
    hair = 'hl'                                  # V37: --capelli hl (lunghi, V36) | hs (lisci)
    if '--capelli' in args:
        i = args.index('--capelli'); hair = args[i + 1]; del args[i:i + 2]
    assert hair in ('hl', 'hs')
    if '--solo' in args:
        i = args.index('--solo'); solo = set(args[i + 1].split(',')); del args[i:i + 2]
    if len(args) != 3: raise SystemExit(__doc__)
    pose, bvh, out = (Path(a).resolve() for a in args); out.mkdir(parents=True, exist_ok=True)
    cwd = os.getcwd(); os.chdir(out)
    import bvh_dancer, v26_aspetto2, v33_aspetto2_cmu, v35_scarpe_bianche2 as v35
    os.chdir(cwd)
    v26_aspetto2.HAIR_LONG = hair == 'hl'; v26_aspetto2.HAIR_SLEEK = hair == 'hs'
    k = 'h' if hair == 'hl' else 's'
    tsuf, csuf = ('dw' + k, 'w' + k) if white else ('d' + k, k)
    if white:                                   # le scarpe bianche V35, come in tools/v35_scarpe_bianche2.py
        bvh_dancer.SHOE = v35.WHITE
        v35._orig_shoe2 = v26_aspetto2.shoe2
        orig_taper = v26_aspetto2.taper

        def taper_rec(d, pts, widths, color, line=None):
            v35._last_taper['v'] = (pts, widths, color)
            return orig_taper(d, pts, widths, color, line)
        v26_aspetto2.taper = taper_rec
        v26_aspetto2.shoe2 = v35.white_shoe
    ids = [m for m in TEMPO_IDS if not solo or m in solo]
    if ids:
        v26_aspetto2.SUFFIX = tsuf
        sys.argv = [sys.argv[0], str(pose), str(out), '--solo', ','.join(ids)]
        v26_aspetto2.main()
    v33_aspetto2_cmu.MAN = [(mid, new + csuf, clip, n, yaw, up, old) for mid, new, clip, n, yaw, up, old in v33_aspetto2_cmu.MAN if not solo or mid in solo]
    v33_aspetto2_cmu.WOMAN = []
    if v33_aspetto2_cmu.MAN:
        sys.argv = [sys.argv[0], str(bvh), str(out)]
        v33_aspetto2_cmu.main()
    rep = {}
    names = [f'{m}{tsuf}@{b}.webp' for m in ids for b in BPMS] + [f'{m}e{csuf}.webp' for m in CMU_IDS if not solo or m in solo]
    for n in names:
        p = out / n; rep[n] = getattr(Image.open(p), 'n_frames', 1) if p.exists() else 'MANCA'
    print(json.dumps(rep))


if __name__ == '__main__':
    main()
