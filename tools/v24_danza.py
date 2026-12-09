"""V24 — una danza più viva, con le STESSE catture di movimento (i due tutorial video, docs/DANZA.md §7).

    python tools/v24_danza.py <cartella_pose> <cartella_uscita> [--solo m18,w12] [--bpms 96,99,129,144] [--senza-medley]

  cartella_pose    pose_training.npz pose_basic.npz   (pose_extract.py sui due tutorial)
  cartella_uscita  riceve m14c@96.webp … m20c@144.webp, w8c@96.webp … w14c@144.webp, v24_danza.json

Che cosa fa in più rispetto alla V23 (tutto è misurato o derivato dalla cattura, niente pose inventate):
  1. SPOSTAMENTO LATERALE vero: la pipeline centrava il bacino a ogni immagine; qui lo spostamento del
     bacino letto nel video (in larghezze di busto) torna nel disegno -> il passo laterale si sposta davvero.
  2. AMPIEZZA: ogni osso (coscia, gamba, braccio, avambraccio, busto) ruota attorno alla sua direzione
     media della boucle; lo scarto angolare è moltiplicato (GAIN). Le lunghezze delle ossa non cambiano,
     i tempi nemmeno: è lo stesso gesto, più ampio (il tutorial è ballato «da lezione», piano).
  3. SALTELLO: il renderer incollava al suolo il piede più basso a ogni immagine. Qui, quando il bacino
     sale sopra la sua quota bassa, il corpo stacca da terra in proporzione (LIFT): i tempi del rimbalzo
     sono quelli veri, l'altezza dello stacco è ricostruita (il video non permette di misurarla bene).
  4. A TEMPO: la boucle è ruotata perché il punto più basso del rimbalzo (l'appoggio) cada sul battito.
  5. OMBRA al suolo nel disegno (si restringe quando il corpo stacca), GONNA e CAPELLI che seguono il
     movimento (pendolo simulato appeso al bacino, come il foulard), foulard e fascia risimulati.
  6. STESSA TAGLIA per tutti i passi: un solo riquadro di ritaglio (prima ogni sprite era normalizzato sul
     proprio ingombro: il personaggio rimpiccioliva del 10–15 % quando alzava le braccia).
"""
import json, math, os, sys, time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.signal import savgol_filter
from scipy.ndimage import maximum_filter1d, uniform_filter1d

sys.path.insert(0, str(Path(__file__).resolve().parent))
bd = vd = None

# (lui, lei, sorgente, inizio s, nome) — gli stessi istanti della V21–V23
STEPS = [('m14', 'w8',  'pose_training.npz', 131.5, 'f braccia al cielo'),
         ('m15', 'w9',  'pose_training.npz',  90.3, 'g passo laterale'),
         ('m16', 'w10', 'pose_training.npz', 165.9, 'h mani ai fianchi'),
         ('m17', 'w11', 'pose_training.npz',  45.7, 'i fianchi e piede alzato'),
         ('m18', 'w12', 'pose_basic.npz',     26.0, 'j braccia alte, spostamento'),
         ('m19', 'w13', 'pose_basic.npz',     32.9, 'k saltello puntato')]
MEDLEY = ('m20', 'w14')
FORCE_L = {'pose_training.npz': 72, 'pose_basic.npz': 84}
ASPECT = {'pose_training.npz': 352 / 640, 'pose_basic.npz': 360 / 640}     # larghezza / altezza del video
SUFFIX = 'c'                       # nome nuovo (cache di 24 h): m18c@96.webp
BPMS = (96, 99, 129, 144)

GAIN = {'spine': 1.45, 'head': 1.0, 'uarm': 1.30, 'farm': 1.30, 'thigh': 1.35, 'shin': 1.35}
Z_LEAN = 0.18                      # inclinazione massima del busto verso la camera (seno dell'angolo)
CROUCH = 0.045                     # il bacino non scende più di 4,5 % dell'altezza sotto la sua quota mediana (poi compressione x0,3)
GAIN_MAX_DEG = 28.0                # scarto angolare aggiunto, al massimo
LIFT = 1.15                        # stacco da terra = LIFT x (salita del bacino sopra la quota bassa)
LIFT_MAX = 0.075                   # ... al massimo 7,5 % dell'altezza del corpo
LIFT_MIN = 0.045                   # ... e almeno 4,5 % nel punto più alto (la pizzica è un passo saltellato), fattore x3 al massimo
DX_GAIN = 1.0; DX_MAX = 0.14       # spostamento laterale reale, al massimo 14 % dell'altezza
SCARF_G = float(os.environ.get('SCARF_G', 1.20)); SCARF_FLUTTER = float(os.environ.get('SCARF_FLUTTER', 0.10)); SCARF_DRAG = float(os.environ.get('SCARF_DRAG', 0.45))
CANVAS = 160; FEET_Y = 154         # i piedi a 6 px dal bordo basso: posto per l'ombra
RENDER_PX = 560                    # tela di resa (il personaggio resta alto come su 420)

BONES = [('Hips', 'Neck', 'spine'), ('Neck', 'Head', 'head'),
         ('LeftArm', 'LeftForeArm', 'uarm'), ('LeftForeArm', 'LeftHand', 'farm'),
         ('RightArm', 'RightForeArm', 'uarm'), ('RightForeArm', 'RightHand', 'farm'),
         ('LeftUpLeg', 'LeftLeg', 'thigh'), ('LeftLeg', 'LeftFoot', 'shin'),
         ('RightUpLeg', 'RightLeg', 'thigh'), ('RightLeg', 'RightFoot', 'shin')]
# chi segue quando l'estremità di un osso si sposta (tutta la catena a valle)
CHILD_OF = {'Neck': ['Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'],
            'LeftForeArm': ['LeftHand'], 'RightForeArm': ['RightHand'], 'LeftLeg': ['LeftFoot'], 'RightLeg': ['RightFoot']}


# ------------------------------------------------------------ 1. spostamento laterale letto nel video
def lateral(npz_path, aspect, L, torso_units, frames):
    d = np.load(npz_path); I = d['img'].astype(np.float64); fps = float(d['fps']); n = len(I); idx = np.arange(n)
    for j in (11, 12, 23, 24):
        for c in range(2):
            v = I[:, j, c]; m = ~np.isnan(v); I[:, j, c] = np.interp(idx, idx[m], v[m])
    I = savgol_filter(I[:, [11, 12, 23, 24]], int(round(fps * 0.25)) | 1, 3, axis=0)
    sh = (I[:, 0] + I[:, 1]) / 2; hip = (I[:, 2] + I[:, 3]) / 2
    torso = uniform_filter1d(np.abs(hip[:, 1] - sh[:, 1]), int(fps * 1.5) | 1, mode='nearest')     # il ballerino può avvicinarsi
    x = hip[:, 0] * aspect
    x = x - uniform_filter1d(x, L | 1, mode='nearest')            # attorno alla posizione media di una boucle
    # verso: lo scheletro del gioco può essere lo specchio dell'immagine (front_view allinea destra-sinistra del bacino)
    img_lr = I[:, 0, 0] - I[:, 1, 0]; fv_lr = np.array([f['LeftArm'][0] - f['RightArm'][0] for f in frames])
    sign = 1.0 if np.median(np.sign(img_lr * fv_lr)) >= 0 else -1.0
    print(f'   spostamento laterale: verso {sign:+.0f}, ampiezza p95 {np.percentile(np.abs(x / torso), 95):.2f} busti')
    return sign * x / torso * torso_units


# ------------------------------------------------------------ 2. ampiezza: scarto angolare di ogni osso
def _rot_towards(dm, d, gain, max_extra):
    c = float(np.clip(np.dot(dm, d), -1.0, 1.0)); th = math.acos(c)
    if th < 1e-4: return d
    ax = np.cross(dm, d); nrm = np.linalg.norm(ax)
    if nrm < 1e-9: return d
    ax /= nrm; th2 = th + min((gain - 1.0) * th, max_extra)
    return dm * math.cos(th2) + np.cross(ax, dm) * math.sin(th2) + ax * np.dot(ax, dm) * (1 - math.cos(th2))


def exaggerate(seg, gain=GAIN):
    L = len(seg) - 1; out = [dict(f) for f in seg]
    for a, b, kind in BONES:
        g = gain[kind]
        dirs = []; lens = []
        for f in seg[:L]:
            v = f[b] - f[a]; ln = np.linalg.norm(v); dirs.append(v / (ln or 1.0)); lens.append(ln)
        if kind in ('spine', 'head'):
            # busto: la profondità stimata dal video (inclinazione verso la camera) non è affidabile e, vista di
            # fronte, accorcia il busto: se ne tiene al massimo Z_LEAN
            for d in dirs:
                if abs(d[2]) > Z_LEAN: d[2] = math.copysign(Z_LEAN, d[2]); d /= np.linalg.norm(d)
        dm = np.mean(dirs, axis=0); dm /= (np.linalg.norm(dm) or 1.0)
        # ossa di lunghezza COSTANTE (mediana della boucle): la stima 3D del video le accorciava e allungava
        # da un'immagine all'altra (il personaggio «a fisarmonica», fino a -25 % in certi fotogrammi)
        lens = [float(np.median(lens))] * L
        for i in range(L):
            nd = _rot_towards(dm, dirs[i], g, math.radians(GAIN_MAX_DEG)) if g != 1.0 else dirs[i]
            newb = out[i][a] + nd * lens[i]
            old_b = out[i][b]; out[i][b] = newb
            for ch in CHILD_OF.get(b, []):
                out[i][ch] = out[i][ch] + (newb - old_b)
    out[L] = dict(out[0])
    return out


def limit_crouch(seg, height):
    """se il bacino scende troppo sotto la sua quota mediana (stima 3D sbagliata: il personaggio «si accorcia»),
    i piedi vengono riallontanati dal bacino e il ginocchio ricalcolato (due ossa di lunghezza fissa, stesso piano)"""
    L = len(seg) - 1; h = np.array([-min(f['LeftFoot'][1], f['RightFoot'][1]) for f in seg[:L]])
    lo = float(np.median(h)) - CROUCH * height; n = 0
    for i in range(L):
        if h[i] >= lo: continue
        delta = (lo - h[i]) * 0.7; n += 1
        f = seg[i]
        for hipk, kneek, footk in (('LeftUpLeg', 'LeftLeg', 'LeftFoot'), ('RightUpLeg', 'RightLeg', 'RightFoot')):
            hp, kn, ft = f[hipk], f[kneek], f[footk]
            l1 = np.linalg.norm(kn - hp); l2 = np.linalg.norm(ft - kn)
            tgt = ft + np.array([0.0, -delta, 0.0]); v = tgt - hp; D = np.linalg.norm(v)
            if D > (l1 + l2) * 0.985: v *= (l1 + l2) * 0.985 / D; D = np.linalg.norm(v); tgt = hp + v
            ax = v / D; a = (l1 * l1 - l2 * l2 + D * D) / (2 * D); b = math.sqrt(max(0.0, l1 * l1 - a * a))
            side = (kn - hp) - ax * np.dot(kn - hp, ax); ns = np.linalg.norm(side)
            side = side / ns if ns > 1e-6 else np.array([0.0, 0.0, 1.0])
            f[kneek] = hp + ax * a + side * b; f[footk] = tgt
    seg[L] = dict(seg[0])
    return seg, n


# ------------------------------------------------------------ 3. saltello
def hip_height(seg):
    return np.array([-min(f['LeftFoot'][1], f['RightFoot'][1]) for f in seg])


def add_lift(seg, height):
    L = len(seg) - 1; h = hip_height(seg[:L])
    low = np.percentile(h, 12)
    rise = np.clip(h - low, 0.0, None); k = LIFT
    if rise.max() > 1e-6 and k * rise.max() < LIFT_MIN * height: k = min(3.0 * LIFT, LIFT_MIN * height / rise.max())
    lift = np.clip(k * rise, 0.0, LIFT_MAX * height)
    ext = np.concatenate([lift[-9:], lift, lift[:9]]); lift = np.clip(savgol_filter(ext, 7, 2)[9:-9], 0.0, None)   # periodico
    for i in range(L):
        dx = float(seg[i]['_dx'][0]) if '_dx' in seg[i] else 0.0
        seg[i]['_lift'] = np.array([lift[i], 0.0, 0.0])
        seg[i]['_hipsW'] = np.array([dx, h[i] + lift[i], 0.0])           # quota vera del bacino: fisica di foulard, fascia, gonna
    seg[L] = dict(seg[0])
    return seg, h, lift


# ------------------------------------------------------------ 4. l'appoggio sul battito
def beat_align(seg, h, lift):
    L = len(seg) - 1; b = h + lift; F = np.fft.rfft(b - b.mean())
    a2, a4 = abs(F[2]), abs(F[4]) if len(F) > 4 else 0.0
    m = 4 if a4 >= 0.6 * a2 else 2
    phi = float(np.angle(F[m]))
    t0 = int(round(((math.pi - phi) % (2 * math.pi)) * L / (2 * math.pi * m))) % L
    out = [dict(f) for f in seg[t0:L]] + [dict(f) for f in seg[:t0]]
    out.append(dict(out[0]))
    return out, t0, m, float(a2), float(a4)


# ------------------------------------------------------------ 5. gonna: pendolo appeso al bacino
def add_hem(seg, fps, height, cycles=4):
    L = len(seg) - 1
    for f in seg: f['_zero'] = np.zeros(3)
    bd.SRC_FPS = fps; ratio = 0.27
    seg = bd.simulate_scarf(seg, L, '_zero', height, n_pts=4, length_ratio=ratio, cycles=cycles, key='_hemc', g_factor=0.9, flutter=0.0, drag_n=0.10)
    cap = 0.055 * height
    for f in seg:
        end = f.pop('_hemc')[-1]; f.pop('_zero')
        f['_hem'] = np.array([float(np.clip(end[0], -cap, cap)), float(np.clip(end[1] + ratio * height, -cap, cap)), 0.0])
    return seg


# ------------------------------------------------------------ preparazione di un passo
def prepare(frames, fps, i0, L):
    seg = vd.make_loop(frames, fps, i0, L)
    seg = exaggerate(seg)
    height = float(np.median([f['Head'][1] - min(f['LeftFoot'][1], f['RightFoot'][1]) for f in seg]))
    seg, n_crouch = limit_crouch(seg, height)
    seg, h, lift = add_lift(seg, height)
    seg, t0, m, a2, a4 = beat_align(seg, h, lift)
    info = dict(altezza=round(height, 2), rimbalzo_bacino_pct=round(float(h.max() - h.min()) / height * 100, 1),
                stacco_max_pct=round(float(lift.max()) / height * 100, 1), spostamento_laterale_pct=round(float(np.ptp([f['_dx'][0] for f in seg])) / height * 100, 1),
                rotazione_boucle=t0, appoggi_per_boucle=m, immagini_accovacciamento_corretto=n_crouch)
    return seg, height, info


def dress(seg, fps, height, woman, cycles=4):
    """accessori simulati sulla boucle già ruotata"""
    seg = [dict(f) for f in seg]
    if woman:
        # foulard: stessa corda di Verlet della V20, tenuta nella mano più spesso alta; con i saltelli veri la seta
        # leggerissima della V20 (gravità x0,45) restava in aria e si annodava: qui pesa di più (SCARF_G)
        hi = sum(1 for f in seg if f['LeftHand'][1] > f['RightHand'][1]); hand = 'LeftHand' if hi > len(seg) / 2 else 'RightHand'
        bd.SRC_FPS = fps
        seg = bd.simulate_scarf(seg, len(seg) - 1, hand, height, cycles=cycles, g_factor=SCARF_G, flutter=SCARF_FLUTTER, drag_n=SCARF_DRAG)
        seg = add_hem(seg, fps, height, cycles)
    else:
        bd.SRC_FPS = fps; seg = bd.add_sash(seg, len(seg) - 1, height, cycles=cycles)
    for f in seg: f['_shadow'] = np.ones(3)
    return seg


# ------------------------------------------------------------ 6. resa a taglia fissa
def extents(seg, scale_ref):
    """ingombro del CORPO (senza foulard) in px della tela di resa: (alto sopra il suolo, mezzo largo)"""
    u = bd.BASE_PX / bd.SS * 0.86 / 100.0; k = 100.0 / scale_ref; top = 0.0; half = 0.0
    for f in seg:
        fy = min(f['LeftFoot'][1], f['RightFoot'][1]) - float(f['_lift'][0]); dx = float(f['_dx'][0])
        top = max(top, (max(f['Head'][1] + 0.0, f['LeftHand'][1] - 2.5 / k, f['RightHand'][1] - 2.5 / k) - fy) * k * u + 14.0 * u)
        for key in ('LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftFoot', 'RightFoot'):
            half = max(half, abs(f[key][0] + dx) * k * u + 11.5 * u)
    return top, half


def render_frames(frames_out, scale_ref, woman, Q):
    bd.W = bd.H = RENDER_PX * bd.SS
    ground = RENDER_PX - bd.BASE_PX / bd.SS * 0.045; cx = RENDER_PX / 2
    bottom = ground + Q * (CANVAS - FEET_Y) / CANVAS
    box = (int(round(cx - Q / 2)), int(round(bottom - Q)), int(round(cx + Q / 2)), int(round(bottom)))
    outs = []
    for fv in frames_out:
        if woman:
            bd.HANKY = True; im = bd.render_woman(fv, scale_ref)
        else:
            im = bd.render_man2(fv, scale_ref)
        outs.append(im.crop(box).resize((CANVAS, CANVAS), Image.LANCZOS))
    return outs


def save_webp(outs, path, total_ms):
    outs[0].save(path, save_all=True, append_images=outs[1:], duration=vd.frame_durations(len(outs), total_ms),
                 loop=0, quality=62, method=4, minimize_size=False, allow_mixed=False)


def main():
    global bd, vd, BPMS
    args = sys.argv[1:]; solo = None; medley = True
    if '--solo' in args: i = args.index('--solo'); solo = set(args[i + 1].split(',')); del args[i:i + 2]
    if '--bpms' in args: i = args.index('--bpms'); BPMS = tuple(int(x) for x in args[i + 1].split(',')); del args[i:i + 2]
    if '--senza-medley' in args: medley = False; args.remove('--senza-medley')
    if len(args) != 2: raise SystemExit(__doc__)
    pose, out = (Path(a).resolve() for a in args); out.mkdir(parents=True, exist_ok=True)
    os.chdir(out)
    import bvh_dancer, video_dancer
    bd, vd = bvh_dancer, video_dancer
    if (out / 'v21_sprites').exists() and not any((out / 'v21_sprites').iterdir()): (out / 'v21_sprites').rmdir()
    bd.MODE = 'man2'; bd.MAX_YAW = None
    report = {'parametri': dict(GAIN=GAIN, GAIN_MAX_DEG=GAIN_MAX_DEG, LIFT=LIFT, LIFT_MAX=LIFT_MAX, LIFT_MIN=LIFT_MIN, DX_GAIN=DX_GAIN, DX_MAX=DX_MAX)}

    # ---- preparazione dei sei passi (una volta: la stessa boucle serve a lui e a lei)
    cache = {}; steps = []
    for mid, wid, src, t0, name in STEPS:
        if src not in cache:
            fr, fps = vd.load_frames(str(pose / src)); L = FORCE_L[src]
            torso_u = float(np.median([np.linalg.norm(f['Neck'] - f['Hips']) for f in fr]))
            hgt = float(np.median([f['Head'][1] - min(f['LeftFoot'][1], f['RightFoot'][1]) for f in fr]))
            dx = np.clip(lateral(pose / src, ASPECT[src], L, torso_u, fr) * DX_GAIN, -DX_MAX * hgt, DX_MAX * hgt)
            for f, x in zip(fr, dx): f['_dx'] = np.array([x, 0.0, 0.0])
            cache[src] = (fr, fps, L)
        fr, fps, L = cache[src]
        seg, height, info = prepare(fr, fps, int(t0 * fps), L)
        steps.append((mid, wid, name, seg, fps, height)); report[name] = info
        print(name, info, flush=True)
    med_fps = steps[0][4]
    scale_ref = float(np.median([s[5] for s in steps])) * 1.12            # una sola scala per tutti
    tops, halves = zip(*[extents(s[3], scale_ref) for s in steps])
    Q = max(max(tops) / (FEET_Y / CANVAS) * 1.01, 2 * max(halves) * 0.92)
    u = bd.BASE_PX / bd.SS * 0.86 / 100.0
    report['taglia'] = dict(riquadro_px=round(Q, 1), corpo_px_su_160=round(100.0 / 1.12 * u * CANVAS / Q + 13.9 * u * CANVAS / Q, 1),
                            alto_max_px=round(max(tops) * CANVAS / Q, 1), mezzo_largo_max_px=round(max(halves) * CANVAS / Q, 1))
    print('taglia', report['taglia'], flush=True)

    def export(ident, seg, fps, height, woman, beats):
        t = time.time(); seg = dress(seg, fps, height, woman)
        for bpm in BPMS:
            fo = vd.retime(seg, vd.n_frames(bpm, beats))
            outs = render_frames(fo, scale_ref, woman, Q)
            p = out / f'{ident}{SUFFIX}@{bpm}.webp'; save_webp(outs, p, int(round(beats * 60000.0 / vd.REAL_BPM[bpm])))
            print(f'  {p.name}: {len(outs)} immagini, {p.stat().st_size} o, {time.time() - t:.0f} s', flush=True)

    for woman in (False, True):
        for mid, wid, name, seg, fps, height in steps:
            ident = wid if woman else mid
            if solo and ident not in solo: continue
            export(ident, seg, fps, height, woman, 4)
        ident = MEDLEY[1] if woman else MEDLEY[0]
        if medley and (not solo or ident in solo):
            med = vd.make_medley([s[3] for s in steps], med_fps, 8)
            export(ident, med, med_fps, float(np.median([s[5] for s in steps])), woman, 8 * len(steps))
    (out / 'v24_danza.json').write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    main()
