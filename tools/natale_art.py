#!/usr/bin/env python3
"""V42 — Edizione di Natale: genera i disegni vettoriali (SVG) della cartella natale/.

Tutti i disegni sono fatti qui, a mano (forme piatte, contorno scuro sottile, visi a puntini come i
ballerini): nessuna immagine presa altrove, nessun servizio esterno. Uso:

    python tools/natale_art.py            # riscrive natale/*.svg

Un file = un disegno. Le luci che lampeggiano sono file separati (…-a / …-b): il gioco ne anima solo
l'opacita' (lavoro del compositore, nessun ridisegno).
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'natale'
INK = '#1b2a4a'          # contorno
RED, RED_D, RED_L = '#d8202f', '#b01522', '#ee4a55'
GREEN, GREEN_D, GREEN_L = '#1f7d46', '#125a31', '#2c9a59'
GOLD, GOLD_D = '#ffd257', '#e2a21f'
SNOW, SNOW_S, SNOW_D = '#ffffff', '#d7e8f6', '#b7d3ea'
SKIN, BLUSH = '#f6c9a4', '#f4a097'
COAL, WOOD = '#232a3d', '#7a4f2e'
BULBS = ['#ff4b55', '#ffd257', '#39d98a', '#62c8ff', '#fff3c9', '#ff9d3c']


def svg(viewbox, body, extra=''):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}" {extra}>'
            f'{body}</svg>\n').replace('\n\n', '\n')


def ball(cx, cy, r, cid, dx=-9, dy=-11):
    """Palla di neve: ombra azzurra in basso a destra, contorno."""
    return (f'<clipPath id="{cid}"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{SNOW_S}"/>'
            f'<circle cx="{cx + dx}" cy="{cy + dy}" r="{r}" fill="{SNOW}" clip-path="url(#{cid})"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{INK}" stroke-width="2.6"/>')


def eyes(x1, x2, y, r=3.7):
    return (f'<circle cx="{x1}" cy="{y}" r="{r}" fill="{INK}"/><circle cx="{x2}" cy="{y}" r="{r}" fill="{INK}"/>'
            f'<circle cx="{x1 + 1.2}" cy="{y - 1.3}" r="{r * .32:.2f}" fill="#fff"/>'
            f'<circle cx="{x2 + 1.2}" cy="{y - 1.3}" r="{r * .32:.2f}" fill="#fff"/>')


def hat(ox=0, oy=0, s=1.0):
    """Cappello di Babbo Natale: punta che ricade a destra, bordo di pelliccia, pompon."""
    return (f'<g transform="translate({ox} {oy}) scale({s})">'
            f'<path d="M80 78 C84 40 120 18 146 34 C164 46 174 66 178 88 C168 80 158 76 148 80 C136 62 104 62 80 78 Z" '
            f'fill="{RED}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>'
            f'<path d="M118 30 C140 30 160 50 170 76 C160 72 154 74 148 80 C142 60 132 44 118 30 Z" fill="{RED_D}" opacity=".55"/>'
            f'<path d="M76 88 Q112 64 148 88" fill="none" stroke="{INK}" stroke-width="21.5" stroke-linecap="round"/>'
            f'<path d="M76 88 Q112 64 148 88" fill="none" stroke="{SNOW}" stroke-width="16.5" stroke-linecap="round"/>'
            f'<path d="M80 93 Q112 72 144 93" fill="none" stroke="{SNOW_S}" stroke-width="4" stroke-linecap="round"/>'
            f'<circle cx="180" cy="96" r="11.5" fill="{SNOW}" stroke="{INK}" stroke-width="2.6"/>'
            f'<path d="M174 101 Q180 106 187 100" fill="none" stroke="{SNOW_S}" stroke-width="3" stroke-linecap="round"/>'
            f'</g>')


# ---------------------------------------------------------------- pupazzo di neve
def pupazzo():
    arm_l = 'M78 142 L32 110 M50 122 L35 132 M43 117 L39 100'
    arm_r = 'M142 140 L188 98 M172 112 L191 116 M180 105 L178 87'
    b = f'<g stroke-linecap="round" stroke-linejoin="round">'
    b += f'<ellipse cx="110" cy="276" rx="82" ry="9" fill="#123f7a" opacity=".2"/>'
    for d in (arm_l, arm_r):
        b += f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="8.6"/>'
        b += f'<path d="{d}" fill="none" stroke="{WOOD}" stroke-width="4.6"/>'
    # guanto rosso che saluta
    b += f'<path d="M180 100 C174 90 180 78 190 78 C200 78 206 88 202 98 C200 104 188 108 180 100 Z" fill="{RED}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<path d="M181 96 C174 96 171 104 177 107" fill="{RED}" stroke="{INK}" stroke-width="2.4"/>'
    b += ball(110, 214, 60, 'p1') + ball(110, 140, 44, 'p2', -7, -9) + ball(110, 82, 33, 'p3', -6, -7)
    # bottoni
    for x, y in ((104, 150), (104, 170), (108, 200), (108, 224)):
        b += f'<circle cx="{x}" cy="{y}" r="4.7" fill="{COAL}"/><circle cx="{x - 1.3}" cy="{y - 1.4}" r="1.3" fill="#6b7693"/>'
    # sciarpa
    b += f'<path d="M122 118 L143 114 L153 164 L130 167 Z" fill="{RED}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<path d="M126 140 L148 136 M128 151 L150 147" fill="none" stroke="#fff" stroke-width="3.2" opacity=".92"/>'
    b += f'<path d="M132 167 L131 175 M138 166 L138 174 M144 165 L145 173 M150 164 L152 172" fill="none" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<path d="M78 101 Q110 123 142 101 L146 115 Q110 139 74 115 Z" fill="{RED}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<path d="M92 112 L90 126 M110 118 L110 132 M128 112 L130 126" fill="none" stroke="#fff" stroke-width="3.2" opacity=".92"/>'
    b += f'<rect x="119" y="108" width="25" height="16" rx="7" fill="{RED_D}" stroke="{INK}" stroke-width="2.6" transform="rotate(-9 131 116)"/>'
    # viso
    b += eyes(98, 122, 76)
    b += f'<circle cx="90" cy="88" r="5.6" fill="{BLUSH}" opacity=".75"/><circle cx="130" cy="88" r="5.6" fill="{BLUSH}" opacity=".75"/>'
    b += f'<path d="M97 92 Q110 103 123 92" fill="none" stroke="{INK}" stroke-width="2.5"/>'
    b += f'<path d="M107 80 L137 88 L107 92 Z" fill="#f08a24" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<path d="M114 83 L115 89 M121 85 L122 89" fill="none" stroke="#c9690f" stroke-width="1.5"/>'
    b += f'<g transform="translate(220 0) scale(-1 1)">{hat(13.7, -12, .86)}</g>'
    b += '</g>'
    return svg('0 0 220 290', b)


# ---------------------------------------------------------------- abete
T1 = 'M120 40 L168 128 Q155 121 144 132 Q120 120 96 132 Q85 121 72 128 Z'
T2 = 'M120 92 L192 198 Q176 190 163 202 Q142 190 120 204 Q98 190 77 202 Q64 190 48 198 Z'
T3 = 'M120 150 L216 272 Q197 262 182 276 Q164 262 144 278 Q120 264 96 278 Q76 262 58 276 Q43 262 24 272 Z'
E1 = 'M168 128 Q155 121 144 132 Q120 120 96 132 Q85 121 72 128'
E2 = 'M192 198 Q176 190 163 202 Q142 190 120 204 Q98 190 77 202 Q64 190 48 198'
E3 = 'M216 272 Q197 262 182 276 Q164 262 144 278 Q120 264 96 278 Q76 262 58 276 Q43 262 24 272'
GARL = [((88, 104), (120, 123), (150, 96), (.18, .5, .82)),
        ((66, 170), (120, 197), (172, 160), (.1, .36, .63, .9)),
        ((46, 240), (120, 272), (194, 232), (.06, .28, .5, .72, .94))]


def qpt(p0, p1, p2, t):
    u = 1 - t
    return (u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1])


def tree_bulbs():
    pts, i = [], 0
    for p0, p1, p2, ts in GARL:
        for t in ts:
            x, y = qpt(p0, p1, p2, t)
            pts.append((round(x, 1), round(y + 3.5, 1), BULBS[(i * 3 + 1) % 5 if i % 5 != 2 else 0], i))
            i += 1
    return pts


def star_pts(cx, cy, R, r, n=5, rot=-90):
    import math
    out = []
    for k in range(n * 2):
        a = math.radians(rot + k * 180 / n)
        rad = R if k % 2 == 0 else r
        out.append(f'{cx + rad * math.cos(a):.1f},{cy + rad * math.sin(a):.1f}')
    return ' '.join(out)


def gift(x, y, w, h, col, rib, lid=None):
    lid = lid or col
    g = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2.5" fill="{col}" stroke="{INK}" stroke-width="2.4"/>'
    g += f'<rect x="{x + w / 2 - 4}" y="{y}" width="8" height="{h}" fill="{rib}"/>'
    g += f'<rect x="{x - 3}" y="{y - 8}" width="{w + 6}" height="10" rx="3" fill="{lid}" stroke="{INK}" stroke-width="2.4"/>'
    g += f'<rect x="{x + w / 2 - 4}" y="{y - 8}" width="8" height="10" fill="{rib}"/>'
    cx = x + w / 2
    g += (f'<path d="M{cx} {y - 8} C{cx - 14} {y - 22} {cx - 20} {y - 6} {cx} {y - 8} C{cx + 14} {y - 22} {cx + 20} {y - 6} {cx} {y - 8} Z" '
          f'fill="{rib}" stroke="{INK}" stroke-width="2.2" stroke-linejoin="round"/>')
    return g


def abete(glow=None):
    """glow=None: l'albero; 'a' / 'b': solo gli aloni delle luci di quel gruppo (stesso riquadro)."""
    bulbs = tree_bulbs()
    if glow:
        b = '<defs>'
        for c in sorted(set(c for _, _, c, _ in bulbs)) + [GOLD]:
            b += (f'<radialGradient id="g{c[1:]}"><stop offset="0" stop-color="{c}" stop-opacity=".95"/>'
                  f'<stop offset=".35" stop-color="{c}" stop-opacity=".5"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient>')
        b += '</defs>'
        for x, y, c, i in bulbs:
            if (i % 2 == 0) == (glow == 'a'):
                b += f'<circle cx="{x}" cy="{y}" r="17" fill="url(#g{c[1:]})"/><circle cx="{x}" cy="{y}" r="3.4" fill="#fffdf0"/>'
        # la stella brilla con i due gruppi (resta sempre accesa, respira appena)
        b += f'<circle cx="120" cy="30" r="{34 if glow == "a" else 28}" fill="url(#g{GOLD[1:]})"/>'
        return svg('0 0 240 330', b)
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += f'<ellipse cx="120" cy="312" rx="98" ry="10" fill="#123f7a" opacity=".2"/>'
    b += f'<rect x="108" y="268" width="24" height="36" fill="{WOOD}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<defs><clipPath id="c3"><path d="{T3}"/></clipPath><clipPath id="c2"><path d="{T2}"/></clipPath><clipPath id="c1"><path d="{T1}"/></clipPath></defs>'
    for tier, edge, cid, col, up in ((T3, E3, 'c3', '#1b7340', T2), (T2, E2, 'c2', '#21854a', T1), (T1, E1, 'c1', '#28975a', None)):
        b += f'<path d="{tier}" fill="{col}"/>'
        b += f'<path d="M120 0 L240 0 L240 330 L150 330 Z" fill="{GREEN_D}" opacity=".28" clip-path="url(#{cid})"/>'
        if up:
            b += f'<g clip-path="url(#{cid})"><path d="{up}" transform="translate(0 10)" fill="#0c4324" opacity=".5"/></g>'
        b += f'<path d="{edge}" fill="none" stroke="{SNOW}" stroke-width="11" clip-path="url(#{cid})"/>'
        b += f'<path d="{tier}" fill="none" stroke="{INK}" stroke-width="2.6"/>'
    # neve sulla punta
    b += f'<path d="M120 40 L139 76 Q131 70 126 79 Q120 70 114 79 Q109 70 101 76 Z" fill="{SNOW}" stroke="{INK}" stroke-width="2"/>'
    # fili dorati
    for (p0, p1, p2, _), cid in zip(GARL, ('c1', 'c2', 'c3')):
        b += f'<path d="M{p0[0]} {p0[1]} Q{p1[0]} {p1[1]} {p2[0]} {p2[1]}" fill="none" stroke="#f6c544" stroke-width="2.4" clip-path="url(#{cid})"/>'
    # palline
    for x, y, c in ((96, 140, RED), (163, 211, GOLD), (77, 211, RED), (120, 213, '#62c8ff'), (58, 285, GOLD), (144, 287, RED), (182, 285, '#62c8ff')):
        b += f'<rect x="{x - 2.2}" y="{y - 10.5}" width="4.4" height="4.5" fill="{GOLD_D}" stroke="{INK}" stroke-width="1.2"/>'
        b += f'<circle cx="{x}" cy="{y}" r="7" fill="{c}" stroke="{INK}" stroke-width="1.8"/>'
        b += f'<path d="M{x - 4} {y - 1.5} Q{x - 3.4} {y - 4.4} {x - 0.6} {y - 4.6}" fill="none" stroke="#fff" stroke-width="1.7" opacity=".8"/>'
    # lampadine
    for x, y, c, i in bulbs:
        b += f'<circle cx="{x}" cy="{y}" r="4.7" fill="{c}" stroke="{INK}" stroke-width="1.5"/><circle cx="{x - 1.4}" cy="{y - 1.5}" r="1.3" fill="#fff" opacity=".85"/>'
    # stella
    b += f'<polygon points="{star_pts(120, 30, 22, 9.6)}" fill="{GOLD}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<polygon points="{star_pts(120, 30, 11, 4.6)}" fill="#fff1b0"/>'
    # regali e neve ai piedi
    b += gift(42, 274, 46, 34, RED, GOLD, RED_L)
    b += gift(152, 282, 38, 26, '#2a8fd6', '#ffffff', '#4aa8e8')
    b += gift(186, 292, 24, 17, GREEN_L, RED, GREEN_L)
    b += f'<path d="M14 316 C40 300 70 304 96 310 C130 302 170 302 226 316 C190 324 60 324 14 316 Z" fill="{SNOW}" stroke="{SNOW_D}" stroke-width="1.6"/>'
    b += '</g>'
    return svg('0 0 240 330', b)


# ---------------------------------------------------------------- Babbo Natale
def babbo_head():
    """Testa (cappello, viso, barba): stessa per il Babbo Natale intero e per quello che sbircia."""
    h = ''
    # barba (dietro il viso, scende sul petto)
    h += (f'<path d="M77 100 C62 132 74 168 92 176 C96 184 106 184 112 180 C118 184 128 184 132 176 C150 168 162 132 147 100 Z" '
          f'fill="{SNOW}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>')
    h += f'<path d="M84 150 Q90 160 98 156 M104 166 Q112 174 120 166 M126 156 Q134 160 140 150" fill="none" stroke="{SNOW_D}" stroke-width="2.4" stroke-linecap="round"/>'
    # viso
    h += f'<path d="M80 96 C80 76 144 76 144 96 C146 116 132 128 112 128 C92 128 78 116 80 96 Z" fill="{SKIN}" stroke="{INK}" stroke-width="2.4"/>'
    h += f'<circle cx="90" cy="107" r="6.2" fill="{BLUSH}" opacity=".8"/><circle cx="134" cy="107" r="6.2" fill="{BLUSH}" opacity=".8"/>'
    h += eyes(100, 124, 98, 3.6)
    for d in ('M93 89 Q100 84 106 88', 'M118 88 Q124 84 131 89'):
        h += f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round"/><path d="{d}" fill="none" stroke="{SNOW}" stroke-width="4.2" stroke-linecap="round"/>'
    # bocca, baffi, naso
    h += f'<path d="M103 125 Q112 134 121 125 Z" fill="#8f1420" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/>'
    h += (f'<path d="M112 114 C104 106 88 108 82 120 C92 128 106 126 112 119 C118 126 132 128 142 120 C136 108 120 106 112 114 Z" '
          f'fill="{SNOW}" stroke="{INK}" stroke-width="2.4" stroke-linejoin="round"/>')
    h += f'<circle cx="112" cy="110" r="6.6" fill="#f3a08f" stroke="{INK}" stroke-width="2.2"/><circle cx="110" cy="108" r="1.8" fill="#fff" opacity=".7"/>'
    h += hat(0, -8)
    return h


def babbo():
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += f'<ellipse cx="140" cy="327" rx="118" ry="10" fill="#123f7a" opacity=".2"/>'
    # sacco dei regali (a terra, a destra)
    b += f'<rect x="196" y="176" width="24" height="26" rx="2" fill="{GREEN_L}" stroke="{INK}" stroke-width="2.4" transform="rotate(-10 208 189)"/>'
    b += f'<rect x="205" y="175" width="6" height="27" fill="{GOLD}" transform="rotate(-10 208 189)"/>'
    cane = 'M232 214 L232 178 C232 164 252 164 252 180'
    b += f'<path d="{cane}" fill="none" stroke="{INK}" stroke-width="11"/><path d="{cane}" fill="none" stroke="#fff" stroke-width="6.6"/>'
    b += f'<path d="{cane}" fill="none" stroke="{RED}" stroke-width="6.6" stroke-dasharray="6 8" stroke-linecap="butt"/>'
    b += f'<path d="M192 216 C196 198 230 196 238 212 C228 224 202 224 192 216 Z" fill="#cf9151" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<path d="M198 228 C168 240 158 286 176 308 C190 324 240 324 252 306 C266 284 254 240 228 228 Z" fill="#b9793f" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<path d="M236 236 C252 252 258 284 248 304 C240 316 222 320 206 320 C230 312 244 290 240 262 C238 250 238 242 236 236 Z" fill="#9a5f2c" opacity=".6"/>'
    b += f'<path d="M196 226 Q213 236 230 226" fill="none" stroke="{INK}" stroke-width="7"/><path d="M196 226 Q213 236 230 226" fill="none" stroke="{GOLD}" stroke-width="3.6"/>'
    b += f'<rect x="212" y="268" width="18" height="18" rx="2" fill="#dca861" stroke="{INK}" stroke-width="1.8" stroke-dasharray="3.5 3" transform="rotate(10 221 277)"/>'
    # stivali, gambe
    b += f'<path d="M72 296 C64 296 55 302 54 310 C54 316 59 318 68 318 L101 318 L101 290 L75 290 Z" fill="{COAL}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<path d="M152 296 C160 296 169 302 170 310 C170 316 165 318 156 318 L123 318 L123 290 L149 290 Z" fill="{COAL}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<path d="M60 309 Q64 303 72 302 M164 309 Q160 303 152 302" fill="none" stroke="#5b6785" stroke-width="2.4"/>'
    b += f'<rect x="76" y="258" width="26" height="34" fill="{RED}" stroke="{INK}" stroke-width="2.6"/><rect x="122" y="258" width="26" height="34" fill="{RED}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<rect x="71" y="283" width="34" height="12" rx="6" fill="{SNOW}" stroke="{INK}" stroke-width="2.4"/><rect x="119" y="283" width="34" height="12" rx="6" fill="{SNOW}" stroke="{INK}" stroke-width="2.4"/>'
    # cappotto
    coat = 'M52 172 C40 216 48 262 66 272 L158 272 C176 262 184 216 172 172 C162 134 62 134 52 172 Z'
    b += f'<defs><clipPath id="cc"><path d="{coat}"/></clipPath></defs>'
    b += f'<path d="{coat}" fill="{RED}"/>'
    b += f'<path d="M140 120 L200 120 L200 290 L150 290 C168 250 166 190 140 120 Z" fill="{RED_D}" opacity=".5" clip-path="url(#cc)"/>'
    b += f'<path d="{coat}" fill="none" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<rect x="103" y="150" width="18" height="118" fill="{SNOW}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<path d="M58 258 Q112 276 166 258 L168 274 Q112 292 56 274 Z" fill="{SNOW}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<path d="M46 214 Q112 228 178 214 L178 232 Q112 246 46 232 Z" fill="{COAL}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<rect x="97" y="212" width="30" height="27" rx="4" fill="{GOLD}" stroke="{INK}" stroke-width="2.4"/><rect x="104.5" y="219" width="15" height="13" rx="1.5" fill="{COAL}"/>'
    # braccio destro (a destra di chi guarda), appoggiato al sacco
    b += f'<path d="M160 158 C182 162 198 184 200 212 L178 218 C176 200 166 186 150 178 Z" fill="{RED}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<rect x="174" y="208" width="30" height="13" rx="6.5" fill="{SNOW}" stroke="{INK}" stroke-width="2.4" transform="rotate(-14 189 214)"/>'
    b += f'<path d="M180 222 C176 232 182 242 192 242 C202 242 208 232 204 222 Z" fill="{GREEN}" stroke="{INK}" stroke-width="2.4"/>'
    # braccio sinistro alzato che saluta
    b += f'<path d="M62 160 C44 150 30 128 26 104 L52 96 C56 116 66 134 82 146 Z" fill="{RED}" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<rect x="22" y="92" width="34" height="14" rx="7" fill="{SNOW}" stroke="{INK}" stroke-width="2.4" transform="rotate(-16 39 99)"/>'
    b += f'<path d="M21 92 C12 82 14 64 28 60 C44 56 54 70 50 86 Z" fill="{GREEN}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<path d="M48 84 C56 80 60 70 54 66 C50 64 46 68 45 74" fill="{GREEN}" stroke="{INK}" stroke-width="2.4"/>'
    b += babbo_head()
    b += '</g>'
    return svg('0 0 280 340', b)


def babbo_sbircia():
    """Babbo Natale che guarda da sopra un bordo: la linea del bordo e' a y=120 (88,5 % dell'altezza)."""
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += '<defs><clipPath id="cut"><rect x="40" y="0" width="180" height="120"/></clipPath></defs>'
    b += f'<g clip-path="url(#cut)">{babbo_head()}</g>'
    for x in (60, 136):
        b += (f'<path d="M{x} 132 L{x} 114 C{x} 100 {x + 28} 100 {x + 28} 114 L{x + 28} 132 Z" '
              f'fill="{GREEN}" stroke="{INK}" stroke-width="2.4"/>')
        b += f'<path d="M{x + 3} 121 L{x + 25} 121" fill="none" stroke="{GREEN_D}" stroke-width="2"/>'
    b += '</g>'
    return svg('52 4 150 131', b)


# ---------------------------------------------------------------- ghirlanda di luci (si ripete in orizzontale)
def ghirlanda(glow=None):
    def y_at(t):
        return 7 + 96 * t * (1 - t)
    b = ''
    if glow:
        b += '<defs>'
        for c in BULBS:
            b += (f'<radialGradient id="g{c[1:]}"><stop offset="0" stop-color="{c}" stop-opacity=".95"/>'
                  f'<stop offset=".35" stop-color="{c}" stop-opacity=".5"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient>')
        b += '</defs>'
    else:
        b += f'<path d="M0 7 Q120 55 240 7" fill="none" stroke="#1e3b2b" stroke-width="2.4"/>'
    for i in range(6):
        t = (i + .5) / 6
        x, y, c = 240 * t, y_at(t), BULBS[i]
        if glow:
            if (i % 2 == 0) == (glow == 'a'):
                b += f'<circle cx="{x:.1f}" cy="{y + 12:.1f}" r="17" fill="url(#g{c[1:]})"/><ellipse cx="{x:.1f}" cy="{y + 12:.1f}" rx="3" ry="4.4" fill="#fffdf0"/>'
        else:
            b += f'<rect x="{x - 3:.1f}" y="{y:.1f}" width="6" height="5.5" rx="1" fill="#33415e" stroke="{INK}" stroke-width="1"/>'
            b += f'<ellipse cx="{x:.1f}" cy="{y + 12:.1f}" rx="5.4" ry="7.2" fill="{c}" stroke="{INK}" stroke-width="1.5"/>'
            b += f'<ellipse cx="{x - 1.8:.1f}" cy="{y + 9.6:.1f}" rx="1.4" ry="2.3" fill="#fff" opacity=".75"/>'
    if not glow:
        for x in (0, 240):
            b += f'<circle cx="{x}" cy="7" r="3.4" fill="{GOLD}" stroke="{INK}" stroke-width="1.3"/>'
    return svg('0 0 240 64', b)


# ---------------------------------------------------------------- decorazioni appese
def pallina(col, col_d, band):
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += f'<circle cx="30" cy="5" r="3.2" fill="none" stroke="{GOLD_D}" stroke-width="2"/>'
    b += f'<rect x="24" y="8" width="12" height="9" rx="2" fill="{GOLD}" stroke="{INK}" stroke-width="2"/>'
    b += f'<clipPath id="k"><circle cx="30" cy="44" r="25"/></clipPath>'
    b += f'<circle cx="30" cy="44" r="25" fill="{col}"/>'
    b += f'<circle cx="42" cy="54" r="25" fill="{col_d}" opacity=".45" clip-path="url(#k)"/>'
    b += f'<g clip-path="url(#k)">{band}</g>'
    b += f'<circle cx="30" cy="44" r="25" fill="none" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<path d="M12 40 Q13 27 24 22" fill="none" stroke="#fff" stroke-width="3.4" opacity=".75"/>'
    b += '</g>'
    return svg('0 0 60 72', b)


def stella_appesa():
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += f'<circle cx="35" cy="5" r="3.2" fill="none" stroke="{GOLD_D}" stroke-width="2"/>'
    b += f'<polygon points="{star_pts(35, 42, 31, 13.5)}" fill="{GOLD}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<polygon points="{star_pts(35, 42, 15, 6.6)}" fill="#fff1b0"/>'
    b += '</g>'
    return svg('0 0 70 78', b)


# ---------------------------------------------------------------- personaggini: stellina e fiocco con la sciarpa
def stellina(scarf=True):
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += f'<polygon points="{star_pts(55, 56, 45, 23)}" fill="{GOLD}" stroke="{INK}" stroke-width="2.8"/>'
    b += f'<polygon points="{star_pts(55, 56, 45, 23)}" fill="none" stroke="#ffe590" stroke-width="5" transform="translate(55 56) scale(.74) translate(-55 -56)" opacity=".8"/>'
    b += f'<path d="M55 11 L68.5 39 Q62 34 58.5 41 Q55 34 51.5 41 Q48 34 41.5 39 Z" fill="{SNOW}" stroke="{INK}" stroke-width="2"/>'
    b += eyes(45, 65, 53, 3.5)
    b += f'<circle cx="38" cy="62" r="4.6" fill="{BLUSH}" opacity=".85"/><circle cx="72" cy="62" r="4.6" fill="{BLUSH}" opacity=".85"/>'
    b += f'<path d="M47 62 Q55 70 63 62" fill="none" stroke="{INK}" stroke-width="2.4"/>'
    if scarf:
        b += f'<path d="M60 84 L73 82 L79 107 L66 109 Z" fill="{RED}" stroke="{INK}" stroke-width="2.4"/>'
        b += f'<path d="M63 96 L77 94" fill="none" stroke="#fff" stroke-width="2.6" opacity=".92"/>'
        b += f'<path d="M30 74 Q55 86 80 74 L82 84 Q55 98 28 84 Z" fill="{RED}" stroke="{INK}" stroke-width="2.4"/>'
        b += f'<path d="M43 81 L42 90 M55 84 L55 93 M67 81 L68 90" fill="none" stroke="#fff" stroke-width="2.6" opacity=".92"/>'
    b += '</g>'
    return svg('0 0 110 114', b)


def flake_arms(cx, cy, L, br, w_out, w_in, col_out, col_in):
    import math
    d = ''
    for k in range(6):
        a = math.radians(-90 + k * 60)
        ex, ey = cx + L * math.cos(a), cy + L * math.sin(a)
        d += f'M{cx:.1f} {cy:.1f} L{ex:.1f} {ey:.1f} '
        for frac in (.55, .8):
            px, py = cx + L * frac * math.cos(a), cy + L * frac * math.sin(a)
            for s in (-1, 1):
                a2 = a + s * math.radians(55)
                d += f'M{px:.1f} {py:.1f} L{px + br * (1.25 - frac) * math.cos(a2):.1f} {py + br * (1.25 - frac) * math.sin(a2):.1f} '
    out = ''
    if col_out:
        out += f'<path d="{d}" fill="none" stroke="{col_out}" stroke-width="{w_out}"/>'
    out += f'<path d="{d}" fill="none" stroke="{col_in}" stroke-width="{w_in}"/>'
    return out


def fiocchetto():
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += flake_arms(55, 52, 46, 17, 9.4, 5, INK, '#e9f6ff')
    b += f'<circle cx="55" cy="52" r="21" fill="{SNOW}" stroke="{INK}" stroke-width="2.6"/>'
    b += eyes(47.5, 62.5, 48, 3.2)
    b += f'<circle cx="42.5" cy="56" r="3.8" fill="{BLUSH}" opacity=".85"/><circle cx="67.5" cy="56" r="3.8" fill="{BLUSH}" opacity=".85"/>'
    b += f'<path d="M49 56 Q55 62 61 56" fill="none" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<path d="M59 72 L71 70 L77 94 L65 96 Z" fill="{RED}" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<path d="M62 84 L75 82" fill="none" stroke="#fff" stroke-width="2.6" opacity=".92"/>'
    b += f'<path d="M36 63 Q55 76 74 63 L76 72 Q55 87 34 72 Z" fill="{RED}" stroke="{INK}" stroke-width="2.4"/>'
    b += '</g>'
    return svg('0 0 110 104', b)


def fiocco():
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    b += flake_arms(50, 50, 44, 18, 0, 5, None, '#ffffff')
    b += '<circle cx="50" cy="50" r="5" fill="#ffffff"/>'
    b += '</g>'
    return svg('0 0 100 100', b)


def scintilla():
    return svg('0 0 40 40', '<path d="M20 1 C21.5 13 27 18.5 39 20 C27 21.5 21.5 27 20 39 C18.5 27 13 21.5 1 20 C13 18.5 18.5 13 20 1 Z" fill="#fff6cf"/>')


# ---------------------------------------------------------------- piccoli ornamenti dell'interfaccia
def cappello():
    return svg('66 14 130 98', f'<g stroke-linecap="round" stroke-linejoin="round">{hat()}</g>')


def agrifoglio():
    leaf = ('M0 0 C5 -9 10 -13 15 -8 C19 -17 26 -17 28 -9 C34 -16 41 -14 41 -6 C47 -9 52 -5 55 0 '
            'C52 5 47 9 41 6 C41 14 34 16 28 9 C26 17 19 17 15 8 C10 13 5 9 0 0 Z')
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    for rot, col in ((-152, GREEN), (-28, GREEN_L), (-90, GREEN)):
        b += f'<g transform="translate(50 46) rotate({rot})"><path d="{leaf}" fill="{col}" stroke="{INK}" stroke-width="2.2"/><path d="M4 0 L50 0" fill="none" stroke="{GREEN_D}" stroke-width="1.6"/></g>'
    for x, y in ((43, 50), (57, 50), (50, 60)):
        b += f'<circle cx="{x}" cy="{y}" r="7.4" fill="{RED}" stroke="{INK}" stroke-width="2.2"/><circle cx="{x - 2.2}" cy="{y - 2.4}" r="2" fill="#fff" opacity=".8"/>'
    b += '</g>'
    return svg('0 0 100 72', b)


def neve_bordo():
    top = 'M0 9 Q9 2 21 6 Q33 0 47 5 Q61 1 74 6 Q88 0 100 5 Q110 2 120 9'
    bottom = 'L120 14 Q113 23 105 15 Q99 9 92 15 Q86 25 78 15 Q72 8 64 14 Q56 21 48 14 Q42 7 34 14 Q28 23 20 15 Q12 8 0 14 Z'
    b = f'<path d="{top} {bottom}" fill="{SNOW}"/>'
    b += (f'<path d="M120 14 Q113 23 105 15 Q99 9 92 15 Q86 25 78 15 Q72 8 64 14 Q56 21 48 14 Q42 7 34 14 Q28 23 20 15 Q12 8 0 14" '
          f'fill="none" stroke="{SNOW_D}" stroke-width="1.3"/>')
    return svg('0 0 120 26', b, 'preserveAspectRatio="none"')


# ---------------------------------------------------------------- paesaggio
def colline():
    b = '<path d="M0 96 C110 44 220 66 330 100 C440 62 560 30 690 78 C735 94 772 92 800 84 V200 H0 Z" fill="#8fbfe8"/>'
    b += '<path d="M0 132 C100 98 240 104 360 134 C480 102 640 98 800 128 V200 H0 Z" fill="#bcdaf2"/>'
    return svg('0 0 800 200', b, 'preserveAspectRatio="none"')


def terreno():
    b = '<path d="M0 70 C140 28 300 40 420 68 C540 40 680 32 800 60 V200 H0 Z" fill="#f4faff"/>'
    b += '<path d="M0 70 C140 28 300 40 420 68 C540 40 680 32 800 60" fill="none" stroke="#ffffff" stroke-width="5"/>'
    b += '<path d="M60 120 C160 104 280 108 380 126 M470 112 C570 96 680 98 770 116 M180 166 C300 152 440 156 560 172" fill="none" stroke="#d5e8f6" stroke-width="5" stroke-linecap="round"/>'
    return svg('0 0 800 200', b, 'preserveAspectRatio="none"')


def borgo():
    """Striscia lontana (si ripete): abeti, casette con le finestre accese, un campanile."""
    def fir(x, base, h, col):
        w = h * .46
        return (f'<path d="M{x} {base - h} L{x + w * .55:.1f} {base - h * .52:.1f} L{x + w * .3:.1f} {base - h * .52:.1f} '
                f'L{x + w:.1f} {base} L{x - w:.1f} {base} L{x - w * .3:.1f} {base - h * .52:.1f} L{x - w * .55:.1f} {base - h * .52:.1f} Z" fill="{col}"/>'
                f'<path d="M{x} {base - h} L{x + w * .3:.1f} {base - h * .74:.1f} L{x - w * .3:.1f} {base - h * .74:.1f} Z" fill="#eaf5fd"/>')

    def house(x, base, w, h, roof):
        s = f'<rect x="{x}" y="{base - h}" width="{w}" height="{h}" fill="#2f4470"/>'
        s += f'<path d="M{x - 5} {base - h} L{x + w / 2} {base - h - roof} L{x + w + 5} {base - h} Z" fill="#f2f9ff"/>'
        s += f'<path d="M{x - 5} {base - h} L{x + w + 5} {base - h} L{x + w + 2} {base - h + 4} L{x - 2} {base - h + 4} Z" fill="#cfe3f3"/>'
        for wx in (x + w * .2, x + w * .62):
            s += f'<circle cx="{wx + 4:.1f}" cy="{base - h * .5:.1f}" r="11" fill="#ffd257" opacity=".22"/>'
            s += f'<rect x="{wx:.1f}" y="{base - h * .5 - 5:.1f}" width="8" height="10" rx="1" fill="#ffd257"/>'
        return s

    b = ''
    for x, h, c in ((18, 44, '#2f6f95'), (58, 62, '#28618a'), (92, 40, '#2f6f95'), (254, 52, '#28618a'), (286, 70, '#235880'), (322, 46, '#2f6f95'),
                    (470, 58, '#28618a'), (506, 42, '#2f6f95'), (566, 66, '#235880')):
        b += fir(x, 110, h, c)
    b += house(128, 110, 46, 30, 20) + house(184, 110, 36, 24, 16)
    # campanile
    b += '<rect x="372" y="44" width="22" height="66" fill="#2f4470"/><path d="M368 44 L383 18 L398 44 Z" fill="#f2f9ff"/>'
    b += '<circle cx="383" cy="60" r="12" fill="#ffd257" opacity=".22"/><rect x="379" y="54" width="8" height="12" rx="4" fill="#ffd257"/>'
    b += house(398, 110, 54, 32, 22)
    return svg('0 0 600 110', b)


# ---------------------------------------------------------------- angoli innevati delle tessere
def angolo(kind):
    b = '<g stroke-linecap="round" stroke-linejoin="round">'
    if kind == 'abete':
        b += f'<path d="M0 100 L0 50 C26 50 52 66 68 100 Z" fill="{SNOW}"/><path d="M0 50 C26 50 52 66 68 100" fill="none" stroke="{SNOW_D}" stroke-width="1.8"/>'
        b += f'<rect x="21" y="68" width="6" height="10" fill="{WOOD}" stroke="{INK}" stroke-width="1.6"/>'
        b += f'<path d="M24 34 L40 70 L8 70 Z" fill="#1b7340" stroke="{INK}" stroke-width="1.8"/>'
        b += f'<path d="M24 14 L36 44 L12 44 Z" fill="#28975a" stroke="{INK}" stroke-width="1.8"/>'
        b += f'<path d="M24 14 L30 28 Q27 26 24 30 Q21 26 18 28 Z" fill="{SNOW}"/>'
        b += f'<polygon points="{star_pts(24, 11, 8, 3.5)}" fill="{GOLD}" stroke="{INK}" stroke-width="1.4"/>'
        for x, y, c in ((19, 38, RED), (29, 54, GOLD), (16, 60, '#62c8ff'), (30, 36, GOLD), (24, 64, RED)):
            b += f'<circle cx="{x}" cy="{y}" r="2.8" fill="{c}" stroke="{INK}" stroke-width="1"/>'
    else:
        b += f'<path d="M100 100 L100 50 C74 50 48 66 32 100 Z" fill="{SNOW}"/><path d="M100 50 C74 50 48 66 32 100" fill="none" stroke="{SNOW_D}" stroke-width="1.8"/>'
        b += f'<g transform="translate(22 -12) scale(.62)">{gift(66, 112, 40, 30, RED, GOLD, RED_L)}</g>'
        b += f'<g transform="translate(46 12) scale(.5)">{gift(62, 118, 34, 24, "#2a8fd6", "#ffffff", "#4aa8e8")}</g>'
    b += '</g>'
    return svg('0 0 100 100', b)


FILES = {
    'pupazzo.svg': pupazzo,
    'abete.svg': abete, 'abete-luci-a.svg': lambda: abete('a'), 'abete-luci-b.svg': lambda: abete('b'),
    'babbo.svg': babbo, 'babbo-sbircia.svg': babbo_sbircia,
    'ghirlanda.svg': ghirlanda, 'ghirlanda-a.svg': lambda: ghirlanda('a'), 'ghirlanda-b.svg': lambda: ghirlanda('b'),
    'pallina-rossa.svg': lambda: pallina(RED, RED_D, '<path d="M2 44 Q16 34 30 44 T58 44" fill="none" stroke="#fff" stroke-width="3.6" opacity=".95"/><circle cx="16" cy="54" r="2.4" fill="#fff"/><circle cx="30" cy="57" r="2.4" fill="#fff"/><circle cx="44" cy="54" r="2.4" fill="#fff"/>'),
    'pallina-oro.svg': lambda: pallina(GOLD, GOLD_D, f'<path d="M2 40 L12 48 L21 40 L30 48 L39 40 L48 48 L58 40" fill="none" stroke="{RED}" stroke-width="4"/>'),
    'pallina-verde.svg': lambda: pallina(GREEN_L, GREEN_D, f'<rect x="0" y="38" width="60" height="11" fill="{GOLD}"/><path d="M0 38 H60 M0 49 H60" fill="none" stroke="{INK}" stroke-width="1.4"/>'),
    'stella-appesa.svg': stella_appesa,
    'stellina.svg': stellina, 'stellina-semplice.svg': lambda: stellina(False),
    'fiocchetto.svg': fiocchetto, 'fiocco.svg': fiocco, 'scintilla.svg': scintilla,
    'cappello.svg': cappello, 'agrifoglio.svg': agrifoglio, 'neve-bordo.svg': neve_bordo,
    'colline.svg': colline, 'terreno.svg': terreno, 'borgo.svg': borgo,
    'angolo-abete.svg': lambda: angolo('abete'), 'angolo-doni.svg': lambda: angolo('doni'),
}

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    total = 0
    for name, fn in FILES.items():
        data = fn().encode('utf-8')
        (OUT / name).write_bytes(data)
        total += len(data)
        print(f'{name:24s} {len(data):6d} B')
    print(f'{len(FILES)} file, {total} B in tutto')
