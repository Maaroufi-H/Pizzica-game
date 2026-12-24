"""Controles HTTP du jeu publie (sans navigateur).  python tools/check_cloudflare.py https://pizzica-master.pages.dev [--write]
--write : essaie aussi les ecritures (joueur de test + relecture), a ne lancer qu'une fois."""
import json, sys, urllib.request, urllib.error

BASE = sys.argv[1].rstrip('/')
WRITE = '--write' in sys.argv
ok = True

def req(path, method='GET', data=None, headers=None):
    r = urllib.request.Request(BASE + path, method=method, data=data, headers={'User-Agent': 'Mozilla/5.0 check', **(headers or {})})
    try:
        with urllib.request.urlopen(r, timeout=40) as resp:
            return resp.status, dict((k.lower(), v) for k, v in resp.getheaders()), resp.read()
    except urllib.error.HTTPError as e:
        return e.code, dict((k.lower(), v) for k, v in e.headers.items()), e.read()

def check(label, cond, detail=''):
    global ok
    ok = ok and bool(cond)
    print(('OK   ' if cond else 'FAIL ') + label + (' — ' + detail if detail else ''))

# pages et fichiers
for path, ctype in [('/', 'text/html'), ('/index.html', 'text/html'), ('/admin.html', 'text/html'), ('/game.js', 'javascript'),
                    ('/style.css', 'text/css'), ('/looks.js', 'javascript'), ('/sw.js', 'javascript'), ('/manifest.webmanifest', 'manifest'),
                    ('/m14dwh@96.webp', 'image/webp'), ('/w4e.webp', 'image/webp'), ('/tile-antico.jpg', 'image/jpeg'), ('/icon-192.png', 'image/png'),
                    ('/Beppe%20Junior-%20Pizzica%20Tarantata.mp3', 'audio/mpeg')]:
    s, h, b = req(path)
    check(f'GET {path}', s == 200 and ctype in h.get('content-type', ''), f"{s} {h.get('content-type')} {len(b)} o cache=[{h.get('cache-control')}]")

s, h, b = req('/')
check('la racine est bien le jeu', b'game.js' in b and b'Pizzica' in b)
s, h, b = req('/admin.html')
check('admin.html est bien la page admin (pas de redirection)', s == 200 and b'dance-config' in b)
for path in ['/nope-xyz.webp', '/package.json', '/_worker.js', '/deploy/server.mjs', '/cloudflare/_worker.js', '/players.json', '/.git/config']:
    s, h, b = req(path)
    check(f'404 attendu {path}', s == 404, str(s))

# Range (audio/video)
for path in ['/bg-video.mp4', '/musica-accoglienza.mp3']:
    s, h, b = req(path, headers={'Range': 'bytes=100-199'})
    check(f'Range {path}', s == 206 and len(b) == 100, f"{s} len={len(b)} cr={h.get('content-range')}")

# API en lecture
s, h, b = req('/dance-config.json')
cfg = json.loads(b) if s == 200 else None
check('GET /dance-config.json (matrice enregistree)', s == 200 and cfg and cfg.get('man', {}).get('LOOK') and 'no-store' in h.get('cache-control', ''), f"{s} LOOK={cfg and cfg['man'].get('LOOK')} SHOES={cfg and cfg['man'].get('SHOES')} cache=[{h.get('cache-control')}]")
s, h, b = req('/api/dance-history')
hist = json.loads(b) if s == 200 else []
check('GET /api/dance-history', s == 200 and isinstance(hist, list) and len(hist) >= 1, f"{s} {len(hist)} entrees, 1re: {hist[0]['name'] if hist else None}")
s, h, b = req('/api/players')
check('GET /api/players', s == 200 and isinstance(json.loads(b), list), f"{s} {b[:120]!r}")
s, h, b = req('/api/zzz')
check('API inconnue -> 404', s == 404, str(s))
s, h, b = req('/api/player/login')
check('GET sur une route POST -> 405', s == 405, str(s))
s, h, b = req('/api/player/login', 'POST', b'{"name":"<b>x"}')
check('nom invalide -> 400', s == 400, f"{s} {b[:40]!r}")
s, h, b = req('/api/player/progress', 'POST', b'{"name":"Fantasma Mai Visto","level":3}')
check('joueur inconnu -> 404', s == 404, f"{s} {b[:40]!r}")

if WRITE:
    name = 'Prova Claude'
    s, h, b = req('/api/player/login', 'POST', json.dumps({'name': name}).encode())
    check('POST login (joueur de test)', s == 200 and json.loads(b)['name'] == name, f"{s} {b[:120]!r}")
    s, h, b = req('/api/player/progress', 'POST', json.dumps({'name': name, 'level': 2}).encode())
    check('POST progress', s == 200 and json.loads(b)['level'] == 2, f"{s} {b[:120]!r}")
    s, h, b = req('/api/players')
    rows = json.loads(b) if s == 200 else []
    check('le joueur de test est relu tout de suite', any(r['name'] == name and r['level'] == 2 for r in rows), f"{len(rows)} joueurs")

print('\nRESULTAT:', 'TOUT OK' if ok else 'ECHECS CI-DESSUS')
sys.exit(0 if ok else 1)
