"""V33 — ASPETTO 2 anche per i passi a–e (motion capture CMU, non a tempo): whirl, salsa b, charleston c,
salsa d, pizzica e, per lui e per lei. Stessi clip, stesse boucle, stesso numero di immagini degli sprite
dell'aspetto 1 (m9b, m10c, m11c, m12c, m13b / w4b, w5c, w6c, w7c); cambia SOLO il disegno, che è quello della
V26 (`render_man3`, `render_woman2` di tools/v26_aspetto2.py): un tono fisso per gamba, arti affusolati, vita,
testa più piccola, mani a palmo, scarpe orientate; per lei la gonna lunga. Foulard e lembi della fascia simulati
come prima (stesse corde di Verlet).

    python tools/v33_aspetto2_cmu.py <cartella_bvh> <cartella_uscita> [--solo m9,w4] [--prima <cartella sprite aspetto 1>]

  cartella_bvh     55_01.bvh 61_02.bvh 93_05.bvh 93_04.bvh 60_01.bvh 49_02.bvh (CMU, mirror GitHub una-dinosauria/cmu-mocap)
  cartella_uscita  riceve m9e.webp m10e.webp m11e.webp m12e.webp m13e.webp w4e.webp w5e.webp w6e.webp w7e.webp
                   (suffisso «e»: gli sprite «b»/«c» dell'aspetto 1 non si toccano; cache di 24 h)
  --prima          cartella con gli sprite dell'aspetto 1: tavole di confronto prima / dopo (confronto_<id>.png)

Inquadratura: come gli sprite di partenza (tools/v23_uomo.py `normalise`, tools/build_man_sprite.py): riquadro
del CORPO senza fascia / foulard, 156 px di altezza su tela 160, piedi in basso; per lei margine laterale del 28 %
per il foulard. Il personaggio ha quindi la stessa taglia dell'aspetto 1 e degli sprite a tempo.
"""
import json, math, os, sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
bd = v26 = None

# (id, file nuovo, clip, immagini, --maxyaw, --upper, file aspetto 1)
MAN = [('m9', 'm9e', '55_01', 40, None, None, 'm9b.webp'),
       ('m10', 'm10e', '61_02', 80, 50.0, None, 'm10c.webp'),
       ('m11', 'm11e', '93_05', 64, 50.0, None, 'm11c.webp'),
       ('m12', 'm12e', '60_01', 40, 50.0, None, 'm12c.webp'),
       ('m13', 'm13e', '49_02', 40, None, '55_01', 'm13b.webp')]
WOMAN = [('w4', 'w4e', '55_01', 40, None, None, 'w4b.webp'),
         ('w5', 'w5e', '61_02', 80, 50.0, None, 'w5c.webp'),
         ('w6', 'w6e', '93_04', 64, 50.0, None, 'w6c.webp'),
         ('w7', 'w7e', '49_02', 40, None, '55_01', 'w7c.webp')]


def frames_of(path):
    im = Image.open(path); out = []
    for i in range(getattr(im, 'n_frames', 1)):
        im.seek(i); out.append(im.convert('RGBA').copy())
    return out


def alpha_bbox(im):
    return im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()


def normalise(ims, bodies, side_margin=None):
    """riquadro del CORPO (unione su tutta la boucle), 156 px di altezza, piedi in basso, tela 160×160.
    side_margin None: si allarga fino a riempire la tela (v23_uomo); altrimenti margine laterale = frazione
    della larghezza del corpo (build_man_sprite.py col foulard: 0,28)"""
    boxes = [alpha_bbox(b) for b in bodies]
    l = min(b[0] for b in boxes); t = min(b[1] for b in boxes); r = max(b[2] for b in boxes); btm = max(b[3] for b in boxes)
    scale = 156 / (btm - t); nw = max(1, round((r - l) * scale)); out = []
    if side_margin is None: m = int(math.ceil((160 - nw) / 2 / scale)) if nw < 160 else 0
    else: m = int(side_margin * (r - l))
    W0 = ims[0].size[0]
    for im in ims:
        l2, r2 = max(0, l - m), min(W0, r + m)
        cw = max(1, round((r2 - l2) * scale)); crop = im.crop((l2, t, r2, btm)).resize((cw, 156), Image.LANCZOS)
        o = Image.new('RGBA', (160, 160), (0, 0, 0, 0)); o.paste(crop, ((160 - cw) // 2, 4), crop); out.append(o)
    return out


def loop_of(bvh, clip, maxyaw, upper):
    bd.MAX_YAW = maxyaw
    seg, L = bd.load_loop(str(bvh / f'{clip}.bvh'))
    if upper:
        bd.MAX_YAW = None
        seg_u, _ = bd.load_loop(str(bvh / f'{upper}.bvh')); seg = bd.compose(seg, seg_u); L = len(seg) - 1
    hts = [f['Head'][1] - min(f['LeftFoot'][1], f['RightFoot'][1]) for f in seg]
    return seg, L, float(np.median(hts))


def sample(seg, L, nout):
    for n, fi in enumerate(np.linspace(0, L, nout, endpoint=False)):
        a, b = int(math.floor(fi)), min(int(math.floor(fi)) + 1, L); t = fi - a
        fv = {k: seg[a][k] * (1 - t) + seg[b][k] * t for k in seg[a]}
        a2, b2 = max(a - 3, 0), min(a + 3, L)
        for hnd, key in (('LeftHand', '_vL'), ('RightHand', '_vR')):
            fv[key] = (seg[b2][hnd] - seg[a2][hnd]) / max(1, b2 - a2)
        fv['_n'] = np.array([n, nout, 0.0])
        yield fv


def sheet(old, new, path, step=5):
    """tavola: sopra l'aspetto 1, sotto l'aspetto 2, un'immagine ogni «step»"""
    sel = list(range(0, len(new), step)); cell = 120
    im = Image.new('RGBA', (cell * len(sel), cell * 2 + 4), (40, 34, 48, 255))
    for col, i in enumerate(sel):
        if old and i < len(old): im.paste(old[i].resize((cell, cell), Image.LANCZOS), (col * cell, 0), old[i].resize((cell, cell), Image.LANCZOS))
        im.paste(new[i].resize((cell, cell), Image.LANCZOS), (col * cell, cell + 4), new[i].resize((cell, cell), Image.LANCZOS))
    im.save(path)


def main():
    global bd, v26
    args = sys.argv[1:]; prima = None; solo = None
    if '--prima' in args:
        i = args.index('--prima'); prima = Path(args[i + 1]).resolve(); del args[i:i + 2]
    if '--solo' in args:
        i = args.index('--solo'); solo = set(args[i + 1].split(',')); del args[i:i + 2]
    if len(args) != 2: raise SystemExit(__doc__)
    bvh, out = (Path(a).resolve() for a in args); out.mkdir(parents=True, exist_ok=True)
    cwd = os.getcwd(); os.chdir(out)            # video_dancer (importato da v24) crea una cartella dove viene importato
    import bvh_dancer, v26_aspetto2
    os.chdir(cwd)
    bd = bvh_dancer; v26 = v26_aspetto2; v26.bd = bd
    report = {}
    for role, table in (('man', MAN), ('woman', WOMAN)):
        for mid, new, clip, nout, maxyaw, upper, old in table:
            if solo and mid not in solo: continue
            bd.MODE = 'man2' if role == 'man' else 'woman'; bd.HANKY = role == 'woman'
            seg, L, height = loop_of(bvh, clip, maxyaw, upper)
            if role == 'man':
                seg = bd.add_sash(seg, L, height); sim_key = '_sash'
            else:
                hi = sum(1 for f in seg if f['LeftHand'][1] > f['RightHand'][1])
                seg = bd.simulate_scarf(seg, L, 'LeftHand' if hi > len(seg) / 2 else 'RightHand', height); sim_key = '_scarf'
            seg = v26.add_order(seg)              # ordine di disegno delle gambe lisciato (niente scambi di una immagine)
            scale_ref = height * 1.12
            render = v26.render_man3 if role == 'man' else v26.render_woman2
            news, bodies = [], []
            for fv in sample(seg, L, nout):
                nos = {k: v for k, v in fv.items() if k != sim_key}
                news.append(render(fv, scale_ref)); bodies.append(render(nos, scale_ref))
            frames = normalise(news, bodies, None if role == 'man' else 0.28)
            frames[0].save(out / f'{new}.webp', save_all=True, append_images=frames[1:], duration=40, loop=0, quality=62, method=4)
            report[mid] = {'file': f'{new}.webp', 'immagini': len(frames), 'clip': clip + (f' + {upper}' if upper else '')}
            if prima and (prima / old).exists():
                olds = frames_of(prima / old)
                sheet(olds, frames, out / f'confronto_{mid}.png')
                report[mid]['aspetto1'] = old; report[mid]['immagini_aspetto1'] = len(olds)
            print(mid, report[mid], flush=True)
    (out / 'v33_aspetto2_cmu.json').write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(report, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
