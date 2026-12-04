"""V23 — rifà TUTTI gli sprite del ballerino col nuovo disegno (render_man2: maniche lunghe, colletto,
gambe a due toni, lembi della fascia simulati) partendo dalle STESSE catture di movimento, e rimette
gli sprite «a tempo» (lui e lei) alla durata esatta di 4 / 48 battiti.

    python tools/v23_uomo.py <cartella_bvh> <cartella_pose> <cartella_uscita> [--prima <cartella_sprite_V22>]

  cartella_bvh    55_01.bvh 61_02.bvh 93_05.bvh 60_01.bvh 49_02.bvh   (CMU Mocap, mirror GitHub una-dinosauria/cmu-mocap)
  cartella_pose   pose_training.npz pose_basic.npz                    (pose_extract.py sui due tutorial video, vedi docs/DANZA.md §7)
  cartella_uscita riceve m9b.webp … m13b.webp, m14b@96.webp … m20b@144.webp, w8b@96.webp … w14b@144.webp
  --prima         cartella con gli sprite della V22: controllo (col VECCHIO disegno si ritrova lo sprite di
                  partenza?), sprite di lei da rimettere a tempo, tavole prima / dopo

Cosa NON cambia: le finestre di movimento (stessi clip, stessi istanti, stessi parametri della V16–V22),
i fotogrammi di lei (solo la durata di ogni immagine, senza ricodifica), il personaggio (testa, gilet, fascia).
"""
import json, math, os, sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
bd = vd = None      # importati in main(): video_dancer crea la cartella «v21_sprites» là dove viene importato

# (id, nuovo file, clip, immagini, --maxyaw, --upper, file V22)
BVH = [('m9', 'm9b', '55_01', 40, None, None, 'm9.webp'),
       ('m10', 'm10c', '61_02', 80, 50.0, None, 'm10b.webp'),
       ('m11', 'm11c', '93_05', 64, 50.0, None, 'm11b.webp'),
       ('m12', 'm12c', '60_01', 40, 50.0, None, 'm12b.webp'),
       ('m13', 'm13b', '49_02', 40, None, '55_01', 'm13.webp')]
FORCE_L = {'pose_training.npz': 72, 'pose_basic.npz': 84}      # cicli di passo documentati: 2 x 1,20 s e 2 x 1,40 s


def frames_of(path):
    im = Image.open(path); out = []
    for i in range(getattr(im, 'n_frames', 1)):
        im.seek(i); out.append(im.convert('RGBA').copy())
    return out


def alpha_bbox(im):
    return im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()


def diff(a, b):
    a = np.asarray(a).astype(np.int16); b = np.asarray(b).astype(np.int16)
    return float(np.abs(a[..., :3] * (a[..., 3:4] / 255.0) - b[..., :3] * (b[..., 3:4] / 255.0)).mean())


def normalise(ims, bodies):
    """inquadratura di build_man_sprite.py: riquadro del CORPO (unione), 156 px di altezza, piedi in basso;
    si ritaglia tutta la larghezza della tela per non tagliare i lembi della fascia"""
    boxes = [alpha_bbox(b) for b in bodies]
    l = min(b[0] for b in boxes); t = min(b[1] for b in boxes); r = max(b[2] for b in boxes); btm = max(b[3] for b in boxes)
    scale = 156 / (btm - t); nw = max(1, round((r - l) * scale)); out = []
    m = int(math.ceil((160 - nw) / 2 / scale)) if nw < 160 else 0
    for im in ims:
        cw = max(1, round((r - l + 2 * m) * scale)); crop = im.crop((l - m, t, r + m, btm)).resize((cw, 156), Image.LANCZOS)
        o = Image.new('RGBA', (160, 160), (0, 0, 0, 0)); o.paste(crop, ((160 - cw) // 2, 4), crop); out.append(o)
    return out


def retime_webp(src, dst, total_ms):
    """stesso file, stesse immagini: cambia solo la durata scritta in ogni blocco ANMF (nessuna ricodifica)"""
    b = bytearray(Path(src).read_bytes()); assert b[:4] == b'RIFF' and b[8:12] == b'WEBP'
    pos = 12; offs = []
    while pos + 8 <= len(b):
        cc = bytes(b[pos:pos + 4]); size = int.from_bytes(b[pos + 4:pos + 8], 'little')
        if cc == b'ANMF': offs.append(pos + 8 + 12)
        pos += 8 + size + (size & 1)
    for o, ms in zip(offs, vd.frame_durations(len(offs), total_ms)): b[o:o + 3] = int(ms).to_bytes(3, 'little')
    Path(dst).write_bytes(bytes(b)); return len(offs)


def main():
    args = sys.argv[1:]; prima = None
    if '--prima' in args:
        i = args.index('--prima'); prima = Path(args[i + 1]).resolve(); del args[i:i + 2]
    if len(args) != 3: raise SystemExit(__doc__)
    bvh, pose, out = (Path(a).resolve() for a in args); out.mkdir(parents=True, exist_ok=True)
    global bd, vd
    os.chdir(out)
    import bvh_dancer, video_dancer
    bd, vd = bvh_dancer, video_dancer
    report = {}

    # ---- a..e: motion capture CMU
    for mid, new, clip, nout, maxyaw, upper, old in BVH:
        bd.MAX_YAW = maxyaw; bd.N_OUT = nout; bd.MODE = 'man'; bd.HANKY = False
        seg, L = bd.load_loop(str(bvh / f'{clip}.bvh'))
        if upper:
            bd.MAX_YAW = None
            seg_u, _ = bd.load_loop(str(bvh / f'{upper}.bvh')); seg = bd.compose(seg, seg_u); L = len(seg) - 1
        hts = [f['Head'][1] - min(f['LeftFoot'][1], f['RightFoot'][1]) for f in seg]; scale_ref = float(np.median(hts)) * 1.12
        seg = bd.add_sash(seg, L, float(np.median(hts)))
        olds, news, bodies = [], [], []
        for fi in np.linspace(0, L, nout, endpoint=False):
            a, b = int(math.floor(fi)), min(int(math.floor(fi)) + 1, L); t = fi - a
            fv = {k: seg[a][k] * (1 - t) + seg[b][k] * t for k in seg[a]}; nos = {k: v for k, v in fv.items() if k != '_sash'}
            news.append(bd.render_man2(fv, scale_ref)); bodies.append(bd.render_man2(nos, scale_ref))
            if prima: olds.append(bd.render(nos, scale_ref))
        frames = normalise(news, bodies)
        frames[0].save(out / f'{new}.webp', save_all=True, append_images=frames[1:], duration=40, loop=0, quality=62, method=4)
        report[mid] = {'file': f'{new}.webp', 'immagini': len(frames)}
        if prima:      # controllo: col vecchio disegno si ritrova lo sprite della V22?
            boxes = [alpha_bbox(o) for o in olds]
            l = min(b[0] for b in boxes); t = min(b[1] for b in boxes); r = max(b[2] for b in boxes); btm = max(b[3] for b in boxes)
            scale = 156 / (btm - t); nw = max(1, round((r - l) * scale)); ref = frames_of(prima / old); d = []
            for im, rf in zip(olds, ref):
                o = Image.new('RGBA', (160, 160), (0, 0, 0, 0)); crop = im.crop((l, t, r, btm)).resize((nw, 156), Image.LANCZOS)
                o.paste(crop, ((160 - nw) // 2, 4), crop); d.append(diff(o, rf))
            report[mid]['scarto_dal_V22_col_vecchio_disegno'] = round(float(np.mean(d)), 2)
        print(mid, report[mid], flush=True)

    # ---- f..l: passi dai tutorial video, a tempo esatto
    cwd = os.getcwd(); os.chdir(pose)
    try:
        (out / 'v21_sprites').rmdir() if (out / 'v21_sprites').exists() else None
        bd.MODE = 'man2'; bd.HANKY = False; bd.MAX_YAW = None
        vd.EXACT = True; vd.BPMS = (96, 99, 129, 144); vd.FORCE_L = FORCE_L
        vd.OUT = out / '_video'; vd.OUT.mkdir(exist_ok=True)
        vd.export_all(False)
        for p in sorted(vd.OUT.glob('m*@*.webp')):
            ident, tag = p.stem.split('@'); p.replace(out / f'{ident}b@{tag}.webp')
        for p in vd.OUT.iterdir(): p.unlink()
        vd.OUT.rmdir()
    finally:
        os.chdir(cwd)

    # ---- lei: stessi fotogrammi, durata esatta
    if prima:
        n = 0
        for wid, beats in [(f'w{i}', 4) for i in range(8, 14)] + [('w14', 48)]:
            for tag in (96, 99, 129, 144):
                retime_webp(prima / f'{wid}@{tag}.webp', out / f'{wid}b@{tag}.webp', int(round(beats * 60000.0 / vd.REAL_BPM[tag]))); n += 1
        report['lei'] = f'{n} sprite rimessi a tempo senza ricodifica'
    (out / 'v23_uomo.json').write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(report, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
