"""V26 — ASPETTO 2 dei due ballerini: stessi passi, stesse durate, stessi tempi, un secondo gioco di sprite.

    python tools/v26_aspetto2.py <cartella_pose> <cartella_uscita> [--solo m21,w15] [--bpms 96,99,129,144] [--senza-medley] [--solo-v24 | --solo-v25]

  cartella_uscita  riceve m14d@96.webp … m30d@144.webp, w8d@96.webp … w24d@144.webp (suffisso «d»; gli sprite «c» non si toccano)

Motore, pose, scala e riquadro sono quelli della V24 / V25 (tools/v24_danza.py, tools/v25_passi.py): qui cambia
solo il DISEGNO (render_man3, render_woman2) e l'ordine di disegno delle gambe.

1. IL DIFETTO DEI PANTALONI (aspetto 1). render_man2 colorava le gambe a due toni secondo la profondità: la gamba
   «dietro» scura, quella «davanti» blu. La profondità (z) viene dalla posa stimata sul video ed è rumorosa: in una
   boucle di 4 battiti le due gambe si scambiano di posto 4–12 volte, a volte per UNA sola immagine. A ogni scambio
   i due toni si invertono: la gamba lampeggia nero / blu. Qui: ogni gamba ha il SUO tono, fisso; l'ordine di
   disegno viene dalla differenza di profondità lisciata sulla boucle, con isteresi (stable_sign): niente scambi
   di una sola immagine.
2. LUI: arti affusolati (coscia più larga del polpaccio, braccio più largo dell'avambraccio), spalle rotonde,
   vita più stretta delle spalle, testa un po' più piccola, mani a palmo con pollice (non più quattro dita aperte),
   scarpe orientate (la punta scende quando il piede si stacca da terra).
3. LEI: gonna lunga fino a metà polpaccio che parte dai fianchi e segue ogni gamba (l'orlo sale dal lato della gamba
   alzata): le gambe escono dall'orlo, i piedi non «galleggiano» più sotto una gonna corta; vita segnata, spalle
   rotonde, arti affusolati, scarpe orientate, testa un po' più piccola.
"""
import math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import uniform_filter1d

sys.path.insert(0, str(Path(__file__).resolve().parent))
import v24_danza as v24
import v25_passi as v25

SUFFIX = 'd'
bd = None

PANTS_L = (50, 55, 80); PANTS_R = (37, 41, 62)          # un tono per gamba, FISSO
SHIRT = (253, 252, 248); SHIRT_SH = (238, 235, 228)


# ------------------------------------------------------------ ordine di disegno stabile
def stable_sign(x, win, thr_ratio=0.30):
    """segno di un segnale periodico, lisciato, con isteresi: cambia solo quando lo scarto è netto"""
    x = np.asarray(x, dtype=float); n = len(x)
    if n < 4: return np.where(x >= 0, 1.0, -1.0)
    s = uniform_filter1d(x, max(3, win) | 1, mode='wrap')
    thr = thr_ratio * (np.std(s) + 1e-9)
    out = np.zeros(n); state = 1.0 if s[int(np.argmax(np.abs(s)))] >= 0 else -1.0
    i0 = int(np.argmax(np.abs(s)))
    for k in range(2 * n):                               # due giri: lo stato iniziale non conta più
        i = (i0 + k) % n
        if s[i] > thr: state = 1.0
        elif s[i] < -thr: state = -1.0
        out[i] = state
    return out


def add_order(seg):
    L = len(seg) - 1; win = max(5, L // 9)
    leg = stable_sign([f['LeftLeg'][2] - f['RightLeg'][2] for f in seg[:L]], win)
    al = stable_sign([f['LeftForeArm'][2] for f in seg[:L]], win, 0.20)
    ar = stable_sign([f['RightForeArm'][2] for f in seg[:L]], win, 0.20)
    for i in range(L + 1):
        j = i % L; seg[i]['_ord'] = np.array([leg[j], al[j], ar[j]])
    return seg


# ------------------------------------------------------------ forme
def _quad(a, b, wa, wb):
    dx, dy = b[0] - a[0], b[1] - a[1]; n = math.hypot(dx, dy) or 1.0; px, py = -dy / n, dx / n
    return [(a[0] + px * wa / 2, a[1] + py * wa / 2), (b[0] + px * wb / 2, b[1] + py * wb / 2),
            (b[0] - px * wb / 2, b[1] - py * wb / 2), (a[0] - px * wa / 2, a[1] - py * wa / 2)]


def _disc(d, p, r, fill):
    d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=fill)


def taper(d, pts, widths, color, line=None):
    """arto affusolato: catena di punti, una larghezza per punto; contorno prima, colore dopo (nessuna riga alle giunture)"""
    line = line or bd.LINE; o = bd.OUTL
    for i in range(len(pts) - 1): d.polygon(_quad(pts[i], pts[i + 1], widths[i] + o, widths[i + 1] + o), fill=line)
    for p, w in zip(pts, widths): _disc(d, p, (w + o) / 2, line)
    for i in range(len(pts) - 1): d.polygon(_quad(pts[i], pts[i + 1], widths[i], widths[i + 1]), fill=color)
    for p, w in zip(pts, widths): _disc(d, p, w / 2, color)


def hand2(d, wrist, ang, u, sgn, skin, size=1.0):
    """mano a palmo: dorso + dita unite, pollice dal lato interno"""
    ux, uy = math.cos(ang), math.sin(ang); nx, ny = -uy, ux; s = u * size
    a = (wrist[0] + ux * 1.2 * s, wrist[1] + uy * 1.2 * s); b = (wrist[0] + ux * 4.4 * s, wrist[1] + uy * 4.4 * s)
    c = (wrist[0] + ux * 7.4 * s, wrist[1] + uy * 7.4 * s)
    ts = -sgn
    t0 = (a[0] + ux * 1.0 * s + nx * ts * 1.6 * s, a[1] + uy * 1.0 * s + ny * ts * 1.6 * s)
    t1 = (t0[0] + (ux * 0.55 + nx * ts * 0.85) * 2.9 * s, t0[1] + (uy * 0.55 + ny * ts * 0.85) * 2.9 * s)
    taper(d, [t0, t1], [2.2 * s, 1.7 * s], skin)                          # pollice
    taper(d, [a, b, c], [4.0 * s, 4.6 * s, 3.0 * s], skin)                # palmo e dita
    for off in (-0.9, 0.0, 0.9):                                            # tre righe: le dita, visibili solo in grande
        p0 = (b[0] + ux * 0.6 * s + nx * off * s, b[1] + uy * 0.6 * s + ny * off * s); p1 = (p0[0] + ux * 2.0 * s, p0[1] + uy * 2.0 * s)
        d.line([p0, p1], fill=bd.SKIN_D if skin == bd.SKIN else bd.W_SKIN_D, width=max(1, int(0.5 * s)))


def shoe2(d, sole, sgn, u, ground, color, length, thick, heel=False):
    """scarpa orientata: «sole» è il punto d'appoggio (caviglia a terra). Staccato da terra, la punta scende."""
    h = max(0.0, ground - sole[1]); a = math.radians(48.0) * min(1.0, h / (9.0 * u))
    hx, hy = sole[0] - sgn * thick * 0.55, sole[1] - thick / 2
    tx, ty = hx + sgn * math.cos(a) * length, hy + math.sin(a) * length
    if heel and a < 0.25:
        d.rectangle([hx - 1.0 * u, hy, hx + 1.0 * u, sole[1] + 1.9 * u], fill=color, outline=bd.LINE)
    taper(d, [(hx, hy), ((hx + tx) / 2, (hy + ty) / 2), (tx, ty)], [thick, thick * 0.96, thick * 0.72], color)
    return (hx, hy)


# ------------------------------------------------------------ V36: capelli lunghi di lui (opzione, prototipo)
HAIR_LONG = False                   # False = capelli corti di sempre (sprite identici a prima)
HAIR_SLEEK = False                  # V37: capelli lisci, taglio normale (se HAIR_LONG è False)
HAIR_HI = (84, 58, 42)              # riflesso delle ciocche, stessa famiglia del bruno scuro bd.HAIR


def _hp(hc, r, tilt, pts):
    """punti in unità di raggio, attaccati alla testa: ruotano con l'inclinazione della testa"""
    a = math.radians(tilt); ca, sa = math.cos(a), math.sin(a)
    return [(hc[0] + (x * ca - y * sa) * r, hc[1] + (x * sa + y * ca) * r) for x, y in pts]


def long_hair_back(d, hc, r, tilt):
    """massa dietro la testa: calotta + due bande che scendono fino al fondo della nuca / inizio spalle, punte ondulate.
    Le punte restano un po' indietro rispetto all'inclinazione (sway), mai staccate dalla testa."""
    sw = -math.sin(math.radians(tilt)) * 0.22
    pts = [(-0.70, 0.95), (-0.80 + sw, 1.30), (-0.98 + sw, 1.22), (-1.20 + sw, 1.42), (-1.12 + sw * 0.6, 1.02),
           (-1.12, 0.50), (-1.10, -0.15), (-0.98, -0.62), (-0.66, -0.98), (0.0, -1.12), (0.66, -0.98), (0.98, -0.62),
           (1.08, -0.15), (1.06, 0.40), (1.04 + sw * 0.6, 0.86), (1.16 + sw, 1.12), (0.94 + sw, 1.06), (0.80 + sw, 1.14),
           (0.74, 0.80), (0.60, 0.30), (0.0, 0.10), (-0.60, 0.30)]
    P = _hp(hc, r, tilt, pts)
    d.polygon(P, fill=bd.HAIR, outline=bd.LINE, width=max(1, int(bd.SS * 0.9)))
    for side in (-1, 1):                    # due ciocche chiare che seguono la caduta
        for x0 in (0.94,):
            c = _hp(hc, r, tilt, [(side * x0, 0.0), (side * (x0 + 0.04) + sw * 0.5, 0.55), (side * (x0 - 0.02) + sw, 0.95 if side > 0 else 1.15)])
            d.line(c, fill=HAIR_HI, width=max(1, int(bd.SS * 0.8)), joint='curve')


def long_hair_front(d, hc, r, tilt):
    """calotta sopra la fronte con frangia morbida spostata di lato e riga; lascia liberi occhi e bocca"""
    pts = [(-1.04, 0.32), (-1.06, -0.25), (-0.86, -0.78), (-0.40, -1.08), (0.20, -1.10), (0.72, -0.86), (1.02, -0.40),
           (1.04, 0.00), (0.90, -0.34), (0.60, -0.54), (0.20, -0.58), (-0.20, -0.50), (-0.55, -0.30), (-0.82, 0.02)]
    P = _hp(hc, r, tilt, pts)
    d.polygon(P, fill=bd.HAIR)
    d.line(P + [P[0]], fill=bd.LINE, width=max(1, int(bd.SS * 0.9)), joint='curve')
    d.line(_hp(hc, r, tilt, [(0.30, -1.06), (0.26, -0.80), (0.18, -0.56)]), fill=HAIR_HI, width=max(1, int(bd.SS * 0.8)), joint='curve')
    d.line(_hp(hc, r, tilt, [(-0.55, -0.92), (-0.75, -0.55), (-0.88, -0.05)]), fill=HAIR_HI, width=max(1, int(bd.SS * 0.8)), joint='curve')


def sleek_hair_back(d, hc, r, tilt):
    """V37 lisci: poco più grande della calotta, scende ai lati fino al sommo delle orecchie; nuca libera"""
    pts = [(-1.06, 0.25), (-1.09, -0.30), (-0.92, -0.80), (-0.45, -1.10), (0.15, -1.15), (0.70, -0.98), (1.02, -0.60),
           (1.08, -0.10), (1.05, 0.28), (0.90, 0.34), (0.0, 0.05), (-0.90, 0.38)]
    d.polygon(_hp(hc, r, tilt, pts), fill=bd.HAIR, outline=bd.LINE, width=max(1, int(bd.SS * 0.9)))


def sleek_hair_front(d, hc, r, tilt):
    """riga a sinistra, capelli pettinati verso destra, una ciocca che ricade appena sulla fronte; copre il sommo
    dell'orecchio; nessun volume a casco"""
    pts = [(-1.04, 0.16), (-1.06, -0.35), (-0.88, -0.82), (-0.40, -1.10), (0.20, -1.13), (0.72, -0.92), (1.02, -0.50),
           (1.07, 0.10), (0.95, 0.20), (0.90, -0.22), (0.72, -0.44), (0.46, -0.50), (0.26, -0.36), (0.12, -0.50),
           (-0.20, -0.58), (-0.50, -0.55), (-0.76, -0.36), (-0.92, 0.02)]
    P = _hp(hc, r, tilt, pts)
    d.polygon(P, fill=bd.HAIR)
    d.line(P + [P[0]], fill=bd.LINE, width=max(1, int(bd.SS * 0.9)), joint='curve')
    w = max(1, int(bd.SS * 0.8))
    d.line(_hp(hc, r, tilt, [(-0.36, -1.08), (-0.40, -0.86), (-0.46, -0.62)]), fill=HAIR_HI, width=w, joint='curve')   # riga
    for pts2 in ([(-0.24, -1.0), (0.25, -0.86), (0.62, -0.62)], [(-0.22, -0.78), (0.10, -0.66), (0.30, -0.44)]):     # pettinatura
        d.line(_hp(hc, r, tilt, pts2), fill=HAIR_HI, width=w, joint='curve')


# ------------------------------------------------------------ lui
def render_man3(fv, scale_ref):
    W, H, SS, BASE_PX, LINE, OUTL = bd.W, bd.H, bd.SS, bd.BASE_PX, bd.LINE, bd.OUTL
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    CH = BASE_PX * 0.86; ground = H - BASE_PX * 0.045; cx = W * 0.5; u = CH / 100.0; k = 100.0 / scale_ref
    lift = float(fv['_lift'][0]) if '_lift' in fv else 0.0; dx0 = float(fv['_dx'][0]) if '_dx' in fv else 0.0
    feet_y = min(fv['LeftFoot'][1], fv['RightFoot'][1]) - lift
    def P(name):
        v = fv[name]; return (cx + (v[0] + dx0) * k * u, ground - (v[1] - feet_y) * k * u)
    if '_shadow' in fv: bd.ground_shadow(d, cx + (dx0 + (fv['LeftFoot'][0] + fv['RightFoot'][0]) * 0.25) * k * u, ground, u, lift * k)
    hips = P('Hips'); neck = P('Neck'); head = P('Head')
    lsh, lel, lwr = P('LeftArm'), P('LeftForeArm'), P('LeftHand'); rsh, rel, rwr = P('RightArm'), P('RightForeArm'), P('RightHand')
    lhip, lkn, lan = P('LeftUpLeg'), P('LeftLeg'), P('LeftFoot'); rhip, rkn, ran = P('RightUpLeg'), P('RightLeg'), P('RightFoot')
    sgnL = 1 if lsh[0] > rsh[0] else -1
    if '_ord' in fv: o = fv['_ord']; zleg = float(o[0]); zal = float(o[1]); zar = float(o[2])
    else: zleg = fv['LeftLeg'][2] - fv['RightLeg'][2]; zal = fv['LeftForeArm'][2]; zar = fv['RightForeArm'][2]
    parts = [(-2.0 + (0.5 if zleg >= 0 else -0.5), 'legL'), (-2.0, 'legR'), (0.0, 'body'), (zal if zal != 0 else 1e-6, 'armL'), (zar if zar != 0 else 1e-6, 'armR')]
    parts.sort(key=lambda t: t[0])

    def draw_leg(hp, kn, an, sgn, col):
        an2 = (an[0], an[1] - 4.2 * u)
        taper(d, [hp, kn, an2], [10.6 * u, 8.6 * u, 6.6 * u], col)
        shoe2(d, an, sgn, u, ground, bd.SHOE, 11.5 * u, 6.0 * u)

    def draw_arm(sh, el, wr, sgn, far):
        cuff = (el[0] + (wr[0] - el[0]) * 0.88, el[1] + (wr[1] - el[1]) * 0.88)
        hand2(d, wr, math.atan2(wr[1] - el[1], wr[0] - el[0]), u, sgn, bd.SKIN, 1.08)
        taper(d, [sh, el, cuff], [7.8 * u, 6.6 * u, 5.4 * u], SHIRT_SH if far else SHIRT)

    def draw_sash_ends():
        if '_sash' not in fv: return
        pr = lambda v: (cx + (v[0] + dx0) * k * u, ground - (v[1] - feet_y) * k * u)
        chain = [pr(v) for v in fv['_sash']]; n = len(chain)
        short = [(x - 2.4 * u, y) for x, y in chain[:max(2, int(round(n * 0.70)))]]
        bd.ribbon(d, short, 4.0 * u, 3.0 * u, bd.SASH_D, LINE); bd.ribbon(d, chain, 4.2 * u, 3.0 * u, bd.SASH, LINE)

    def draw_body():
        xl, xr = min(lsh[0], rsh[0]), max(lsh[0], rsh[0]); yl = lsh[1] if lsh[0] < rsh[0] else rsh[1]; yr = rsh[1] if lsh[0] < rsh[0] else lsh[1]
        hxl, hxr = min(lhip[0], rhip[0]) - 4.2 * u, max(lhip[0], rhip[0]) + 4.2 * u
        sl = (xl - 1.6 * u, yl + 0.6 * u); sr = (xr + 1.6 * u, yr + 0.6 * u)
        wy = hips[1] - 7.5 * u                                           # vita: sopra la fascia
        mid_s = (sl[0] + sr[0]) / 2; half_s = (sr[0] - sl[0]) / 2
        wl = (hips[0] - max(hips[0] - hxl, half_s * 0.80) * 0.94, wy); wr_ = (hips[0] + max(hxr - hips[0], half_s * 0.80) * 0.94, wy)
        cl = (sl[0] + (wl[0] - sl[0]) * 0.45 - 0.4 * u, sl[1] + (wy - sl[1]) * 0.45); cr = (sr[0] + (wr_[0] - sr[0]) * 0.45 + 0.4 * u, sr[1] + (wy - sr[1]) * 0.45)
        # fascia
        d.polygon([(wl[0] - 0.6 * u, wy - 0.6 * u), (wr_[0] + 0.6 * u, wy - 0.6 * u), (hxr - 0.6 * u, hips[1] + 3.2 * u), (hxl + 0.6 * u, hips[1] + 3.2 * u)], fill=bd.SASH, outline=LINE)
        # collo
        d.polygon([(neck[0] - 3.3 * u, neck[1] + 3.5 * u), (neck[0] + 3.3 * u, neck[1] + 3.5 * u), (head[0] + 2.8 * u, head[1] + 2 * u), (head[0] - 2.8 * u, head[1] + 2 * u)], fill=bd.SKIN_D)
        # camicia: spalle rotonde -> vita
        torso = [sl, sr, cr, wr_, wl, cl]
        d.polygon(torso, fill=SHIRT, outline=LINE)
        # gilet: due falde
        wspan = wr_[0] - wl[0]
        d.polygon([(sl[0] + 0.6 * u, sl[1]), (mid_s - 3.6 * u, (sl[1] + sr[1]) / 2 + 2.6 * u), (wl[0] + wspan * 0.30, wy), wl, cl], fill=bd.VEST_D, outline=LINE)
        d.polygon([(sr[0] - 0.6 * u, sr[1]), (mid_s + 3.6 * u, (sl[1] + sr[1]) / 2 + 2.6 * u), (wl[0] + wspan * 0.70, wy), wr_, cr], fill=bd.VEST, outline=LINE)
        # colletto aperto a V
        ct = (neck[0] + (head[0] - neck[0]) * 0.36, neck[1] + (head[1] - neck[1]) * 0.36)
        d.polygon([(neck[0] - 6.0 * u, neck[1] + 1.4 * u), (ct[0] - 3.6 * u, ct[1]), (ct[0] + 3.6 * u, ct[1]), (neck[0] + 6.0 * u, neck[1] + 1.4 * u)], fill=SHIRT, outline=LINE)
        d.polygon([(ct[0] - 2.3 * u, ct[1] + 0.7 * u), (ct[0] + 2.3 * u, ct[1] + 0.7 * u), (neck[0], neck[1] + 6.0 * u)], fill=bd.SKIN_D)
        draw_sash_ends()
        d.ellipse([hxr - 3.6 * u, hips[1] - 6.0 * u, hxr + 2.4 * u, hips[1] + 1.2 * u], fill=bd.SASH, outline=LINE, width=int(OUTL))
        # testa: lo stesso viso, un po' più piccola (9,6 -> 8,7)
        r = 8.7 * u; hc = (head[0], head[1] - 3.0 * u)
        tilt = math.degrees(math.atan2(head[0] - neck[0], neck[1] - head[1]))
        d.ellipse([hc[0] + r * 0.82 - 1.5 * u, hc[1] - 0.5 * u, hc[0] + r * 0.82 + 1.5 * u, hc[1] + 3.2 * u], fill=bd.SKIN_D)
        if HAIR_LONG: long_hair_back(d, hc, r, tilt)
        elif HAIR_SLEEK: sleek_hair_back(d, hc, r, tilt)
        d.ellipse([hc[0] - r, hc[1] - r, hc[0] + r, hc[1] + r * 1.04], fill=bd.SKIN)
        if HAIR_LONG: long_hair_front(d, hc, r, tilt)
        elif HAIR_SLEEK: sleek_hair_front(d, hc, r, tilt)
        else:
            d.pieslice([hc[0] - r * 1.03, hc[1] - r * 1.08, hc[0] + r * 1.03, hc[1] + r * 0.30], start=180 + tilt, end=360 + tilt, fill=bd.HAIR)
            d.ellipse([hc[0] - r, hc[1] - r * 0.35, hc[0] - r * 0.62, hc[1] + r * 0.35], fill=bd.HAIR)
        for ex in (-0.36 * r, 0.32 * r):
            d.ellipse([hc[0] + ex - 0.09 * r, hc[1] + 0.04 * r, hc[0] + ex + 0.09 * r, hc[1] + 0.23 * r], fill=LINE)
        d.arc([hc[0] - 0.40 * r, hc[1] + 0.24 * r, hc[0] + 0.40 * r, hc[1] + 0.70 * r], start=20, end=160, fill=LINE, width=int(OUTL))

    for z, part in parts:
        if part == 'legL': draw_leg(lhip, lkn, lan, sgnL, PANTS_L)
        elif part == 'legR': draw_leg(rhip, rkn, ran, -sgnL, PANTS_R)
        elif part == 'body': draw_body()
        elif part == 'armL': draw_arm(lsh, lel, lwr, sgnL, z < 0)
        elif part == 'armR': draw_arm(rsh, rel, rwr, -sgnL, z < 0)
    return img.resize((W // SS, H // SS), Image.LANCZOS)


# ------------------------------------------------------------ lei
def render_woman2(fv, scale_ref):
    W, H, SS, BASE_PX, LINE, OUTL = bd.W, bd.H, bd.SS, bd.BASE_PX, bd.LINE, bd.OUTL
    SK, SKD, HAIR, DRESS, DRESS_D, HEEL = bd.W_SKIN, bd.W_SKIN_D, bd.W_HAIR, bd.DRESS, bd.DRESS_D, bd.HEEL
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    CH = BASE_PX * 0.86; ground = H - BASE_PX * 0.045; cx = W * 0.5; u = CH / 100.0; k = 100.0 / scale_ref
    lift = float(fv['_lift'][0]) if '_lift' in fv else 0.0; dx0 = float(fv['_dx'][0]) if '_dx' in fv else 0.0
    feet_y = min(fv['LeftFoot'][1], fv['RightFoot'][1]) - lift
    def P(name):
        v = fv[name]; return (cx + (v[0] + dx0) * k * u, ground - (v[1] - feet_y) * k * u)
    if '_shadow' in fv: bd.ground_shadow(d, cx + (dx0 + (fv['LeftFoot'][0] + fv['RightFoot'][0]) * 0.25) * k * u, ground, u, lift * k)
    hips = P('Hips'); neck = P('Neck'); head = P('Head')
    lsh, lel, lwr = P('LeftArm'), P('LeftForeArm'), P('LeftHand'); rsh, rel, rwr = P('RightArm'), P('RightForeArm'), P('RightHand')
    lhip, lkn, lan = P('LeftUpLeg'), P('LeftLeg'), P('LeftFoot'); rhip, rkn, ran = P('RightUpLeg'), P('RightLeg'), P('RightFoot')
    sgnL = 1 if lsh[0] > rsh[0] else -1
    if '_ord' in fv: o = fv['_ord']; zleg = float(o[0]); zal = float(o[1]); zar = float(o[2])
    else: zleg = fv['LeftLeg'][2] - fv['RightLeg'][2]; zal = fv['LeftForeArm'][2]; zar = fv['RightForeArm'][2]
    parts = [(-2.0 + (0.5 if zleg >= 0 else -0.5), 'legL'), (-2.0, 'legR'), (0.0, 'body'), (zal if zal != 0 else 1e-6, 'armL'), (zar if zar != 0 else 1e-6, 'armR')]
    parts.sort(key=lambda t: t[0])

    def leg(hp, kn, an, sgn):
        an2 = (an[0], an[1] - 3.2 * u)
        taper(d, [hp, kn, an2], [6.0 * u, 6.4 * u, 4.3 * u], SK)                # l'attacco della coscia resta sotto la gonna
        shoe2(d, an, sgn, u, ground, HEEL, 9.6 * u, 4.4 * u, heel=True)

    def arm(sh, el, wr, sgn):
        hand2(d, wr, math.atan2(wr[1] - el[1], wr[0] - el[0]), u, sgn, SK, 0.86)
        taper(d, [sh, el, wr], [5.4 * u, 4.5 * u, 3.5 * u], SK)

    def body():
        xl, xr = min(lsh[0], rsh[0]), max(lsh[0], rsh[0])
        sy = (lsh[1] + rsh[1]) / 2 + 1.2 * u
        sl = (xl - 0.8 * u, sy); sr = (xr + 0.8 * u, sy)
        wy = hips[1] - 6.5 * u; half_s = (sr[0] - sl[0]) / 2
        wh = max(5.2 * u, half_s * 0.62)                                  # mezza vita
        waist_l = (hips[0] - wh, wy); waist_r = (hips[0] + wh, wy)
        hh = max(8.6 * u, half_s * 0.98)                                  # mezzi fianchi
        hxl = min(hips[0] - hh, min(lhip[0], rhip[0]) - 4.4 * u); hxr = max(hips[0] + hh, max(lhip[0], rhip[0]) + 4.4 * u)   # i fianchi coprono l'attacco delle cosce
        hyt = max(wy + 1.5 * u, min(lhip[1], rhip[1]) - 4.5 * u)
        hip_l = (hxl, hips[1] + 3.0 * u); hip_r = (hxr, hips[1] + 3.0 * u); hip_lt = (hxl + (waist_l[0] - hxl) * 0.45, hyt); hip_rt = (hxr + (waist_r[0] - hxr) * 0.45, hyt)   # curva del fianco
        # orlo: a metà polpaccio, un punto per gamba (la gamba alzata si porta dietro la gonna)
        # la stoffa PENDE dal ginocchio (lunghezza fissa): un piede alzato dietro resta nascosto, un ginocchio alto alza l'orlo
        def hang(kn, an):
            sh = math.hypot(an[0] - kn[0], an[1] - kn[1])
            return (kn[0] + (an[0] - kn[0]) * 0.22, kn[1] + 0.46 * max(sh, 20.0 * u))
        a = hang(lkn, lan); b = hang(rkn, ran)
        if a[0] > b[0]: a, b = b, a
        ymin = hips[1] + 15.0 * u                                          # la gonna non sparisce mai
        a = (a[0], max(a[1], ymin)); b = (b[0], max(b[1], ymin))
        flare = 9.5 * u + (b[0] - a[0]) * 0.22
        hs = fv['_hem'] * k * u if '_hem' in fv else np.zeros(3)
        sw = float(hs[0]); up = max(0.0, float(hs[1]))
        flare += min(8 * u, up * 1.5 + abs(sw) * 0.35); rise = min(5 * u, up * 0.8)
        tl, tr = max(0.0, -sw) * 0.45, max(0.0, sw) * 0.45
        el_ = (min(a[0] - flare, hip_l[0] - 1.5 * u) + sw, a[1] - rise - tl); er = (max(b[0] + flare, hip_r[0] + 1.5 * u) + sw, b[1] - rise - tr)
        low = max(a[1], b[1]) - rise
        hem = [el_, (a[0] - flare * 0.25 + sw, a[1] - rise + 2.6 * u - tl * 0.5), ((a[0] + b[0]) / 2 + sw, (a[1] + b[1]) / 2 - rise + 1.6 * u + (low - (a[1] + b[1]) / 2 + rise) * 0.5),
               (b[0] + flare * 0.25 + sw, b[1] - rise + 2.6 * u - tr * 0.5), er]
        d.polygon([waist_l, hip_lt, hip_l] + hem + [hip_r, hip_rt, waist_r], fill=DRESS, outline=LINE)
        # pieghe leggere dalla vita verso l'orlo, e volant
        for t in (0.30, 0.70):
            top = (waist_l[0] + (waist_r[0] - waist_l[0]) * t, hips[1] + 3.0 * u); bot = (el_[0] + (er[0] - el_[0]) * t, hem[2][1] - 4.0 * u)
            d.line([top, bot], fill=DRESS_D, width=max(1, int(0.9 * u)))
        d.line(hem, fill=DRESS_D, width=int(2.8 * u), joint='curve')
        # corpetto: spalle rotonde, vita stretta
        cl = (sl[0] + 0.9 * u, sy + (wy - sy) * 0.55); cr = (sr[0] - 0.9 * u, sy + (wy - sy) * 0.55)
        d.polygon([sl, sr, cr, waist_r, waist_l, cl], fill=DRESS, outline=LINE)
        d.line([waist_l, waist_r], fill=DRESS_D, width=int(1.6 * u))      # cintura
        # scollo e spalle (pelle)
        d.polygon([(sl[0] + 2.4 * u, sy - 0.2 * u), (sr[0] - 2.4 * u, sy - 0.2 * u), ((sl[0] + sr[0]) / 2, sy + 5.2 * u)], fill=SK, outline=LINE)
        # collo
        d.polygon([(neck[0] - 2.7 * u, neck[1] + 3 * u), (neck[0] + 2.7 * u, neck[1] + 3 * u), (head[0] + 2.3 * u, head[1] + 2 * u), (head[0] - 2.3 * u, head[1] + 2 * u)], fill=SKD)
        # testa e capelli: lo stesso viso, un po' più piccola (9,2 -> 8,4)
        r = 8.4 * u; hc = (head[0], head[1] - 3.0 * u)
        tilt = math.atan2(head[0] - neck[0], neck[1] - head[1])
        for sgn in (-1, 1):
            hx = hc[0] + sgn * r * 0.75 - math.sin(tilt) * 4 * u + (float(fv['_hem'][0]) * k * u * 0.55 if '_hem' in fv else 0.0)
            d.polygon([(hc[0] + sgn * r * 0.4, hc[1] - r * 0.9), (hx + sgn * 3 * u, hc[1] + r * 0.4), (hx + sgn * 4.6 * u, hc[1] + r * 2.4), (hx - sgn * 2 * u, hc[1] + r * 2.6), (hc[0] + sgn * r * 0.2, hc[1] + r * 0.6)], fill=HAIR, outline=LINE)
        d.ellipse([hc[0] - r, hc[1] - r, hc[0] + r, hc[1] + r * 1.04], fill=SK, outline=LINE, width=int(OUTL * 0.6))
        td = math.degrees(tilt)
        d.pieslice([hc[0] - r * 1.04, hc[1] - r * 1.08, hc[0] + r * 1.04, hc[1] + r * 0.2], start=185 + td, end=355 + td, fill=HAIR)
        fx, fy = hc[0] + r * 0.72, hc[1] - r * 0.55
        d.ellipse([fx - 2.9 * u, fy - 2.9 * u, fx + 2.9 * u, fy + 2.9 * u], fill=DRESS, outline=LINE)
        for ex in (-0.34 * r, 0.30 * r):
            d.ellipse([hc[0] + ex - 0.095 * r, hc[1] + 0.04 * r, hc[0] + ex + 0.095 * r, hc[1] + 0.25 * r], fill=LINE)
        d.arc([hc[0] - 0.36 * r, hc[1] + 0.26 * r, hc[0] + 0.36 * r, hc[1] + 0.68 * r], start=20, end=160, fill=(160, 30, 40), width=int(OUTL))

    for _, part in parts:
        if part == 'legL': leg(lhip, lkn, lan, sgnL)
        elif part == 'legR': leg(rhip, rkn, ran, -sgnL)
        elif part == 'body': body()
        elif part == 'armL': arm(lsh, lel, lwr, sgnL)
        elif part == 'armR': arm(rsh, rel, rwr, -sgnL)
    if bd.HANKY and '_scarf' in fv:                                        # foulard: identico all'aspetto 1
        pr = lambda v: (cx + (v[0] + dx0) * k * u, ground - (v[1] - feet_y) * k * u)
        chain = [pr(v) for v in fv['_scarf']]
        nn = fv.get('_n', np.array([0, 40, 0])); tw = 2 * math.pi * 3 * nn[0] / max(1, nn[1])
        n = len(chain); left, right = [], []
        for j, c in enumerate(chain):
            a = chain[max(j - 1, 0)]; b = chain[min(j + 1, n - 1)]
            tx, ty = b[0] - a[0], b[1] - a[1]; nrm = math.hypot(tx, ty) or 1.0; px, py = -ty / nrm, tx / nrm
            t = j / (n - 1); hw = 3.5 * u * (1 - 0.30 * t) * (0.80 + 0.20 * math.cos(2.4 * math.pi * t + tw))
            if j == 0: hw = 1.2 * u
            left.append((c[0] + px * hw, c[1] + py * hw)); right.append((c[0] - px * hw, c[1] - py * hw))
        for j in range(n - 1): d.polygon([left[j], left[j + 1], right[j + 1], right[j]], fill=(250, 248, 240))
        d.line(chain, fill=(222, 216, 200), width=int(1.0 * u), joint='curve')
        d.line(left, fill=(200, 30, 40), width=int(1.1 * u), joint='curve'); d.line(right, fill=(200, 30, 40), width=int(1.1 * u), joint='curve')
        wr0 = chain[0]
        d.ellipse([wr0[0] - 2.4 * u, wr0[1] - 2.4 * u, wr0[0] + 2.4 * u, wr0[1] + 2.4 * u], fill=(250, 248, 240), outline=LINE)
    return img.resize((W // SS, H // SS), Image.LANCZOS)


# ------------------------------------------------------------ guida: gli stessi motori, col disegno nuovo
def main():
    global bd
    args = sys.argv[1:]; which = ('v24', 'v25')
    if '--solo-v24' in args: which = ('v24',); args.remove('--solo-v24')
    if '--solo-v25' in args: which = ('v25',); args.remove('--solo-v25')
    import bvh_dancer
    bd = bvh_dancer
    bd.render_man2 = render_man3; bd.render_woman = render_woman2          # v24.render_frames chiama questi due nomi
    v24.SUFFIX = SUFFIX
    dress0 = v24.dress
    v24.dress = lambda seg, fps, height, woman, cycles=4: add_order(dress0(seg, fps, height, woman, cycles))
    for w in which:
        if w == 'v24': sys.argv = [sys.argv[0]] + list(args); v24.main()
        else: sys.argv = [sys.argv[0]] + [x for x in args if x != '--senza-medley']; v25.main()


if __name__ == '__main__':
    main()
