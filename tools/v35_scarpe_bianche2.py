"""V35 — SCARPE BIANCHE DI LUI RIDISEGNATE (aspetto 2). Le bianche V34 erano la forma della scarpa nera (un salsicciotto
affusolato col contorno nero spesso) riempita di bianco: senza volume, senza tacco, senza suola, e la scarpa copriva
l'orlo del pantalone. Qui la scarpa bianca ha una FORMA DISEGNATA: tomaia con punta arrotondata e collo del piede,
tacco basso distinto, suola beige-grigia, ombra sotto e dietro, cucitura della mascherina, contorno fine e caldo;
l'orlo del pantalone ricade sopra il collo della scarpa.

    python tools/v35_scarpe_bianche2.py <cartella_pose> <cartella_bvh> <cartella_uscita> [--solo m14,m9] [--solo-tempo | --solo-cmu]

Stessi motori, catture, boucle, scala e riquadro di V34 (tools/v34_scarpe_bianche.py): cambia solo la funzione che
disegna la scarpa di lui (`v26_aspetto2.shoe2`, sostituita solo quando il colore è quello bianco). Nomi nuovi:
`m14dw2…m30dw2@{96,99,129,144}.webp` (68) e `m9ew2…m13ew2.webp` (5). Le «dw»/«ew» V34 e le nere non si toccano.
Le scarpe nere NON cambiano (il vecchio disegno resta per il colore nero).
"""
import json, math, os, sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

WHITE = (246, 246, 242)         # tomaia
SHADE = (214, 210, 202)         # ombra sotto e dietro (volume)
SEAM = (196, 190, 180)          # cucitura della mascherina
SOLE = (198, 186, 166)          # suola: beige-grigio
HEEL = (170, 158, 140)          # tacco, un po' più scuro
EDGE = (96, 86, 78)             # contorno fine e caldo (non il nero LINE)
TEMPO_IDS = [f'm{i}' for i in range(14, 31)]
CMU_IDS = ['m9', 'm10', 'm11', 'm12', 'm13']
BPMS = (96, 99, 129, 144)

# profilo della scarpa, in unità «u», punta verso +x, y verso il basso, y=0 = suolo, caviglia a x=3.3
UPPER = [(0.3, -1.7), (-0.3, -3.0), (-0.1, -4.6), (0.6, -5.5), (3.4, -5.4), (5.8, -4.9), (8.2, -4.3), (10.6, -3.9),
         (12.3, -3.4), (13.2, -2.6), (13.3, -1.7), (12.9, -1.1), (4.0, -1.0), (3.2, -1.6)]
SHADOW = [(-0.2, -3.0), (0.3, -1.7), (3.2, -1.6), (4.0, -1.0), (12.9, -1.1), (13.3, -1.6), (11.0, -1.5), (7.0, -1.55),
          (3.6, -1.9), (1.0, -2.3), (0.4, -3.4)]
SOLE_P = [(3.6, -1.2), (12.9, -1.25), (12.7, -0.45), (12.1, 0.0), (7.4, 0.0), (4.3, -0.55)]
HEEL_P = [(0.2, -1.9), (3.4, -1.8), (3.2, 0.0), (0.45, 0.0)]
SEAM_L = [(8.6, -4.2), (8.0, -3.0), (8.2, -1.6)]
PIVOT = (3.3, -2.6)
ANKLE_X = 3.3
SC = 1.30                       # la scarpa di prima era piccola rispetto alla gamba: tutto il profilo x1,3
HEM_Y = -4.3                    # orlo del pantalone: copre il collo della scarpa, lascia vedere tomaia, tacco e suola

_last_taper = {}


def white_shoe(d, sole, sgn, u, ground, color, length, thick, heel=False):
    """scarpa da uomo, vista di lato; staccata da terra la punta scende (stesso angolo del disegno di prima)"""
    import bvh_dancer as bd, v26_aspetto2 as v26
    if color != WHITE: return _orig_shoe2(d, sole, sgn, u, ground, color, length, thick, heel)
    h = max(0.0, ground - sole[1]); a = math.radians(48.0) * min(1.0, h / (9.0 * u)); ca, sa = math.cos(a), math.sin(a)
    px, py = PIVOT

    def T(p):
        dx, dy = p[0] - px, p[1] - py
        x = px + dx * ca - dy * sa; y = py + dx * sa + dy * ca
        return (sole[0] + sgn * (x - ANKLE_X) * SC * u, sole[1] + y * SC * u)
    w = max(1, int(0.9 * bd.SS))
    d.polygon([T(p) for p in HEEL_P], fill=HEEL, outline=EDGE, width=w)
    d.polygon([T(p) for p in SOLE_P], fill=SOLE, outline=EDGE, width=w)
    d.polygon([T(p) for p in UPPER], fill=WHITE)
    d.polygon([T(p) for p in SHADOW], fill=SHADE)
    d.line([T(p) for p in SEAM_L], fill=SEAM, width=w, joint='curve')
    d.line([T(p) for p in UPPER] + [T(UPPER[0])], fill=EDGE, width=w, joint='curve')
    # orlo del pantalone sopra il collo della scarpa: prolunga l'ultimo tratto della gamba disegnata subito prima
    lt = _last_taper.get('v')
    if lt:
        pts, widths, col = lt; an2 = pts[-1]; wb = widths[-1] * 1.06
        top = T((ANKLE_X, -5.9)); y1 = min(an2[1], top[1]) - 2.0 * u; y2 = T((ANKLE_X, HEM_Y))[1]
        xc = an2[0]
        d.polygon([(xc - wb / 2, y1), (xc + wb / 2, y1), (xc + wb / 2 + 0.4 * u, y2), (xc - wb / 2 - 0.4 * u, y2)], fill=col)
        d.line([(xc - wb / 2 - 0.4 * u, y2), (xc + wb / 2 + 0.4 * u, y2)], fill=EDGE, width=w)
        d.line([(xc - wb / 2, y1), (xc - wb / 2 - 0.4 * u, y2)], fill=bd.LINE, width=int(bd.OUTL))
        d.line([(xc + wb / 2, y1), (xc + wb / 2 + 0.4 * u, y2)], fill=bd.LINE, width=int(bd.OUTL))
    return (sole[0], sole[1])


def main():
    global _orig_shoe2
    args = sys.argv[1:]; solo = None; which = ('tempo', 'cmu')
    if '--solo' in args:
        i = args.index('--solo'); solo = set(args[i + 1].split(',')); del args[i:i + 2]
    if '--solo-tempo' in args: which = ('tempo',); args.remove('--solo-tempo')
    if '--solo-cmu' in args: which = ('cmu',); args.remove('--solo-cmu')
    if len(args) != 3: raise SystemExit(__doc__)
    pose, bvh, out = (Path(a).resolve() for a in args); out.mkdir(parents=True, exist_ok=True)
    cwd = os.getcwd(); os.chdir(out)
    import bvh_dancer, v26_aspetto2, v33_aspetto2_cmu
    os.chdir(cwd)
    bvh_dancer.SHOE = WHITE
    _orig_shoe2 = v26_aspetto2.shoe2
    orig_taper = v26_aspetto2.taper

    def taper_rec(d, pts, widths, color, line=None):
        _last_taper['v'] = (pts, widths, color)
        return orig_taper(d, pts, widths, color, line)
    v26_aspetto2.taper = taper_rec
    v26_aspetto2.shoe2 = white_shoe

    if 'tempo' in which:
        ids = [m for m in TEMPO_IDS if not solo or m in solo]
        if ids:
            v26_aspetto2.SUFFIX = 'dw2'
            sys.argv = [sys.argv[0], str(pose), str(out), '--solo', ','.join(ids)]
            v26_aspetto2.main()
    if 'cmu' in which:
        v33_aspetto2_cmu.MAN = [(mid, new + 'w2', clip, n, yaw, up, old) for mid, new, clip, n, yaw, up, old in v33_aspetto2_cmu.MAN if not solo or mid in solo]
        v33_aspetto2_cmu.WOMAN = []
        if v33_aspetto2_cmu.MAN:
            sys.argv = [sys.argv[0], str(bvh), str(out)]
            v33_aspetto2_cmu.main()

    report = {}
    names = []
    if 'tempo' in which: names += [f'{m}dw2@{b}.webp' for m in TEMPO_IDS if not solo or m in solo for b in BPMS]
    if 'cmu' in which: names += [f'{m}ew2.webp' for m in CMU_IDS if not solo or m in solo]
    for n in names:
        p = out / n
        report[n] = getattr(Image.open(p), 'n_frames', 1) if p.exists() else 'MANCA'
    (out / 'v35_verifica.json').write_text(json.dumps(report, indent=1), encoding='utf-8')
    print(json.dumps(report))


if __name__ == '__main__':
    main()
