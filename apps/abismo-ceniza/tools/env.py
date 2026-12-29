# Pre-renderiza el escenario: suelos, piezas de muro por conexiones, arco, columna, antorcha, llama, escombros.
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
from bl import box, prim, frame, render, reset, lights
import bpy

T = 2.0          # lado de la baldosa en metros
WH = 3.1         # altura de muro
WT = 0.85        # grosor de muro
man = {'tile': [128, 64], 'floors': [], 'walls': {}, 'props': {}}
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def want(k): return not ONLY or k in ONLY

bl.WEATHER = {'wall': 0.05, 'cap': 0.04}
def mats():
    return {
        'floor': bl.stone_mat('floor', base=(0.1, 0.092, 0.084), var=0.6, rough=0.75, bump=1.2, scale=4, wet=0.0, dirt=1.0, streaks=0.5),
        'dirt': bl.simple_mat('dirt', (0.04, 0.032, 0.025), rough=0.95, bump=1.0, bscale=30, noise_col=0.5),
        'mortar': bl.simple_mat('mortar', (0.025, 0.022, 0.02), rough=1, bump=0.5),
        'wall': bl.stone_mat('wall', base=(0.17, 0.155, 0.14), var=0.4, rough=0.85, bump=0.9, scale=5, wet=0.6, dirt=0.9, streaks=0.7),
        'cap': bl.stone_mat('cap', base=(0.045, 0.04, 0.036), var=0.4, rough=0.95, bump=1.0, scale=5),
    }

# ---------------- Suelo ----------------
def split(rect, rng, minw=0.45, depth=0):
    x, y, w, h = rect
    if (w < minw * 2 and h < minw * 2) or (depth > 1 and rng.random() < 0.25):
        return [rect]
    if w >= h and w >= minw * 2:
        c = rng.uniform(minw, w - minw); return split((x, y, c, h), rng, minw, depth + 1) + split((x + c, y, w - c, h), rng, minw, depth + 1)
    c = rng.uniform(minw, h - minw); return split((x, y, w, c), rng, minw, depth + 1) + split((x, y + c, w, h - c), rng, minw, depth + 1)

def floor_tile(M, v):
    rng = random.Random(100 + v)
    box('mortar', (0, 0, -0.03), (T + 0.03, T + 0.03, 0.06), M['dirt'], bevel=0)
    # baldosas alineadas al borde para que encajen sin costuras
    for (x, y, w, h) in split((-T / 2, -T / 2, T, T), rng, minw=0.42 if v % 2 else 0.6):
        g = rng.uniform(0.025, 0.05)
        if rng.random() < 0.03: continue   # losa perdida: se ve el mortero/tierra
        z = rng.uniform(-0.015, 0.02)
        o = box('s', (x + w / 2, y + h / 2, z), (w - g, h - g, 0.08), M['floor'],
                rot=(rng.uniform(-0.035, 0.035), rng.uniform(-0.035, 0.035), rng.uniform(-0.03, 0.03)), bevel=rng.uniform(0.03, 0.07), seg=3)
        if rng.random() < 0.35:
            for k in range(rng.randint(2, 5)):
                r = rng.uniform(0.02, 0.06); box('peb', (rng.uniform(-0.95, 0.95), rng.uniform(-0.95, 0.95), 0.05), (r * 2, r * 1.5, r), M['wall'], rot=(0, 0, rng.uniform(0, 3)), bevel=r * 0.4)
        if rng.random() < 0.25:  # grieta: partir la losa en dos
            pass

def build_floors(n=8):
    for v in range(n):
        reset(40); lights(key=3.4, fill=0.9)
        M = mats(); floor_tile(M, v)
        frame(132, 68, (0, 0, 0), 66, 34)
        render(f'env/floor{v}.png'); man['floors'].append(f'env/floor{v}.png')

# ---------------- Suelo continuo sin cuadrícula ----------------
def build_floor_sheet(N=6, seed=11):
    """Losas irregulares sobre un área de N x N baldosas que se repite sin costuras."""
    reset(56); lights(key=3.4, fill=0.9)
    M = mats(); rng = random.Random(seed); S = N * T
    box('mortar', (S / 2, -S / 2, -0.03), (S * 3, S * 3, 0.06), M['dirt'], bevel=0)
    stones = []
    # hiladas de losas de anchura variable; las juntas no coinciden con la cuadrícula del juego
    y = 0.0
    while y < S - 0.01:
        h = rng.uniform(0.45, 0.95)
        if S - (y + h) < 0.4: h = S - y
        x = rng.uniform(0, 0.8); x0 = x
        while x < x0 + S - 0.01:
            w = rng.uniform(0.5, 1.25)
            if x0 + S - (x + w) < 0.4: w = x0 + S - x
            stones.append((x, y, w, h)); x += w
        y += h
    for (x, yy, w, h) in stones:
        if rng.random() < 0.18 and w > 0.8:
            sub = [(x, yy, w / 2, h), (x + w / 2, yy, w / 2, h)]
        else: sub = [(x, yy, w, h)]
        for (a, b, ww, hh) in sub:
            g = rng.uniform(0.03, 0.06); z = rng.uniform(-0.02, 0.02); tint = rng.random()
            rot = (rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), rng.uniform(-0.025, 0.025)); bv = rng.uniform(0.03, 0.07)
            miss = rng.random() < 0.025
            for ox in (-S, 0, S):
                for oy in (-S, 0, S):
                    cx, cy = a + ww / 2 + ox, -(b + hh / 2 + oy)
                    if cx < -1.5 or cx > S + 1.5 or cy > 1.5 or cy < -S - 1.5 or miss: continue
                    o = box('s', (cx, cy, z), (ww - g, hh - g, 0.08), M['floor'], rot=rot, bevel=bv, seg=3); o['tint'] = tint
    # piedrecillas sueltas
    for k in range(int(N * N * 1.2)):
        r = rng.uniform(0.02, 0.05); px, py = rng.uniform(0, S), rng.uniform(0, S)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                o = box('peb', (px + ox, -(py + oy), 0.05), (r * 2, r * 1.5, r), M['wall'], rot=(0, 0, k), bevel=r * 0.4); o['tint'] = 0.5
    import mathutils
    W, Hh = N * 128 + 8, N * 64 + 8
    frame(W, Hh, (S / 2, -S / 2, 0), W // 2, Hh // 2)
    render('env/floorsheet.png')
    from PIL import Image
    im = Image.open(os.path.join(bl.OUT, 'env/floorsheet.png'))
    man['floors'] = []; man['floorN'] = N
    for j in range(N):
        for i in range(N):
            # centro de la baldosa (i, j) relativo al centro de la hoja
            dx = ((i + 0.5) - (j + 0.5)) * 64; dy = ((i + 0.5) + (j + 0.5)) * 32 - N * 32
            cx, cy = W // 2 + dx, Hh // 2 + dy
            crop = im.crop((int(cx - 66), int(cy - 34), int(cx + 66), int(cy + 34)))
            # recortar a rombo (con 2 px de margen) para que no tape a los vecinos
            mask = Image.new('L', (132, 68), 0)
            from PIL import ImageDraw
            ImageDraw.Draw(mask).polygon([(66, -1), (134, 34), (66, 69), (-2, 34)], fill=255)
            crop.putalpha(Image.composite(crop.getchannel('A'), mask, mask))
            fn = f'env/fl_{i}_{j}.png'; crop.save(os.path.join(bl.OUT, fn)); man['floors'].append(fn)


# ---------------- Suelo de losas irregulares (Voronoi periódico) ----------------
def _clip(poly, a, b, c):
    """Recorta el polígono al semiplano a*x + b*y <= c."""
    out = []
    for i in range(len(poly)):
        P, Q = poly[i], poly[(i + 1) % len(poly)]
        fp, fq = a * P[0] + b * P[1] - c, a * Q[0] + b * Q[1] - c
        if fp <= 0: out.append(P)
        if (fp < 0) != (fq < 0) and fp != fq:
            t = fp / (fp - fq); out.append((P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t))
    return out

def _cells(pts, S):
    rep = [(x + ox, y + oy) for (x, y) in pts for ox in (-S, 0, S) for oy in (-S, 0, S)]
    cells = []
    for (x, y) in pts:
        near = sorted(rep, key=lambda q: (q[0] - x) ** 2 + (q[1] - y) ** 2)[1:40]
        poly = [(x - 3, y - 3), (x + 3, y - 3), (x + 3, y + 3), (x - 3, y + 3)]
        for (qx, qy) in near:
            a, b = qx - x, qy - y; c = (qx * qx + qy * qy - x * x - y * y) / 2
            poly = _clip(poly, a, b, c)
        cells.append(poly)
    return cells

def _periodic_noise(n, sigma, rng):
    import numpy as np
    r = np.random.default_rng(rng.randint(0, 1 << 30)).random((n, n))
    f = np.fft.fft2(r); ky = np.fft.fftfreq(n)[:, None]; kx = np.fft.fftfreq(n)[None, :]
    g = np.exp(-(kx * kx + ky * ky) * (2 * math.pi * sigma) ** 2 / 2)
    o = np.real(np.fft.ifft2(f * g)); o = (o - o.min()) / (o.max() - o.min()); return o

def _poly_obj(name, poly, z, h, mat, bevel):
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((x, y, z - h)) for x, y in poly]; f = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[f]); top = [v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top, vec=(0, 0, h)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = bevel; bv.segments = 3; bv.limit_method = 'ANGLE'
    for pl in me.polygons: pl.use_smooth = True
    return o

def _shrink(poly, g):
    cx = sum(p[0] for p in poly) / len(poly); cy = sum(p[1] for p in poly) / len(poly)
    out = []
    for x, y in poly:
        d = math.hypot(x - cx, y - cy) or 1; k = max(0.3, (d - g) / d); out.append((cx + (x - cx) * k, cy + (y - cy) * k))
    return out

def build_floor_sheet2(N=8, seed=23):
    reset(48); lights(key=3.4, fill=0.9)
    M = mats(); rng = random.Random(seed); S = N * T
    box('mortar', (S / 2, -S / 2, -0.03), (S * 3, S * 3, 0.06), M['dirt'], bevel=0)
    # densidad variable: zonas de losas grandes y zonas de piedra menuda
    dens = _periodic_noise(64, 5, rng)
    pts = []
    tries = 0
    while tries < 60000 and len(pts) < 900:
        tries += 1
        x, y = rng.uniform(0, S), rng.uniform(0, S)
        d = dens[int(y / S * 64) % 64, int(x / S * 64) % 64]
        r = 0.42 + 0.85 * d ** 1.3
        ok = True
        for (px, py) in pts:
            dx = abs(px - x); dy = abs(py - y); dx = min(dx, S - dx); dy = min(dy, S - dy)
            if dx * dx + dy * dy < r * r: ok = False; break
        if ok: pts.append((x, y))
    # una relajación suaviza las formas sin volverlas regulares
    cells = _cells(pts, S)
    pts = [((sum(p[0] for p in c) / len(c)) % S, (sum(p[1] for p in c) / len(c)) % S) for c in cells]
    cells = _cells(pts, S)
    print('losas', len(cells), flush=True)
    for (px, py), poly in zip(pts, cells):
        if rng.random() < 0.02: continue   # losa perdida
        g = rng.uniform(0.025, 0.05); tint = rng.random(); z = rng.uniform(-0.025, 0.015)
        tilt = (rng.uniform(-0.035, 0.035), rng.uniform(-0.035, 0.035))
        pieces = [_shrink(poly, g)]
        if rng.random() < 0.16 and len(poly) > 3:   # losa rota en dos
            a = rng.uniform(0, math.pi); nx, ny = math.cos(a), math.sin(a); c = nx * px + ny * py + rng.uniform(-0.08, 0.08)
            pp = _shrink(poly, g)
            pieces = [_shrink(_clip(pp, nx, ny, c - 0.012), 0.005), _shrink(_clip(pp, -nx, -ny, -c - 0.012), 0.005)]
        for k, pc in enumerate(pieces):
            if len(pc) < 3: continue
            zz = z + (rng.uniform(-0.03, 0.01) if k else 0)
            for ox in (-S, 0, S):
                for oy in (-S, 0, S):
                    if not (-1.8 < px + ox < S + 1.8 and -1.8 < py + oy < S + 1.8): continue
                    ccx = sum(q[0] for q in pc) / len(pc) + ox; ccy = sum(q[1] for q in pc) / len(pc) + oy
                    o = _poly_obj('s', [(x + ox - ccx, -(y + oy - ccy)) for x, y in pc], zz + 0.05, 0.1, M['floor'], rng.uniform(0.025, 0.06))
                    o.location = (ccx, -ccy, 0); o['tint'] = tint
                    o.rotation_euler = (tilt[0] + k * 0.02, tilt[1], 0)
    for k in range(int(N * N * 1.5)):   # gravilla
        r = rng.uniform(0.015, 0.045); px, py = rng.uniform(0, S), rng.uniform(0, S)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                o = box('peb', (px + ox, -(py + oy), 0.055), (r * 2, r * 1.5, r), M['wall'], rot=(0, 0, k), bevel=r * 0.4); o['tint'] = 0.5
    W, Hh = N * 128 + 8, N * 64 + 8
    frame(W, Hh, (S / 2, -S / 2, 0), W // 2, Hh // 2)
    render('env/floorsheet.png')
    # suciedad y humedad pintadas en coordenadas del mundo (periódicas: no generan costuras)
    import numpy as np
    from PIL import Image, ImageDraw
    im = Image.open(os.path.join(bl.OUT, 'env/floorsheet.png')).convert('RGBA'); a = np.asarray(im).astype(np.float32) / 255
    yy, xx = np.mgrid[0:Hh, 0:W]; dx = (xx - W / 2) / 64.0; dy = (yy - Hh / 2) / 32.0
    u = (N / 2 + (dx + dy) / 2) % N; v = (N / 2 + (dy - dx) / 2) % N
    def samp(tex): n = tex.shape[0]; return tex[(v / N * n).astype(int) % n, (u / N * n).astype(int) % n]
    dirt = samp(_periodic_noise(256, 9, rng)); damp = samp(_periodic_noise(256, 14, rng)); fine = samp(_periodic_noise(512, 2, rng))
    dk = np.clip((dirt - 0.4) * 2.0, 0, 1) * (0.5 + 0.5 * fine)
    wk = np.clip((damp - 0.6) * 3.0, 0, 1)
    rgb = a[..., :3]
    rgb *= (1 - 0.55 * dk)[..., None]
    rgb[..., :] = rgb * (1 - 0.35 * wk)[..., None] + wk[..., None] * np.array([0.0, 0.004, 0.006]) 
    a[..., :3] = rgb
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); im.save(os.path.join(bl.OUT, 'env/floorsheet.png'))
    man['floors'] = []; man['floorN'] = N
    for j in range(N):
        for i in range(N):
            ddx = ((i + 0.5) - (j + 0.5)) * 64; ddy = ((i + 0.5) + (j + 0.5)) * 32 - N * 32
            cx, cy = W // 2 + ddx, Hh // 2 + ddy
            crop = im.crop((int(cx - 66), int(cy - 34), int(cx + 66), int(cy + 34)))
            mask = Image.new('L', (132, 68), 0)
            ImageDraw.Draw(mask).polygon([(66, -1), (134, 34), (66, 69), (-2, 34)], fill=255)
            crop.putalpha(Image.composite(crop.getchannel('A'), mask, mask))
            fn = f'env/fl_{i}_{j}.png'; crop.save(os.path.join(bl.OUT, fn)); man['floors'].append(fn)


def build_floor_sheet4(N=8, seed=31):
    """Suelo continuo esculpido desde un mapa pintado de losas irregulares (sin piezas sueltas)."""
    reset(48); lights(key=3.4, fill=0.9)
    t = surf.flagstones('floor', Sm=N * T, seed=seed)
    m = surf.tex_mat('fstone', t, rough=0.8, bump=0.9)
    S = N * T
    # rejilla un poco mayor que el área para que el recorte no muestre bordes
    surf.face('floor', t, m, (-0.5, 0.5, 0), (1, 0, 0), (0, -1, 0), (0, 0, 1), S + 1, S + 1, (S - 0.5) % S, (0.5) % S, 0.06, res=32)
    finish_floor_sheet(N, random.Random(seed))

def build_floor_sheet3(N=8, seed=29):
    """Losas rectangulares grandes por hiladas, con piezas rotas, hundidas y zonas de piedra menuda."""
    reset(48); lights(key=3.4, fill=0.9)
    M = mats(); rng = random.Random(seed); S = N * T
    box('mortar', (S / 2, -S / 2, -0.03), (S * 3, S * 3, 0.06), M['dirt'], bevel=0)
    cob = _periodic_noise(64, 6, rng)
    slabs = []
    y = 0.0
    while y < S - 0.01:
        h = rng.choice([0.55, 0.7, 0.85, 1.0, 1.15])
        if S - (y + h) < 0.45: h = S - y
        x = rng.uniform(0, 1.2); x0 = x
        while x < x0 + S - 0.01:
            w = rng.uniform(0.7, 1.7)
            if x0 + S - (x + w) < 0.5: w = x0 + S - x
            slabs.append((x, y, w, h)); x += w
        y += h
    def emit(poly, z, tint, tilt):
        cx = sum(q[0] for q in poly) / len(poly); cy = sum(q[1] for q in poly) / len(poly)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if not (-1.9 < cx + ox < S + 1.9 and -1.9 < cy + oy < S + 1.9): continue
                o = _poly_obj('s', [(x + ox - cx - ox, -(yy - cy)) for x, yy in poly], z + 0.05, 0.1, M['floor'], rng.uniform(0.03, 0.07))
                o.location = (cx + ox, -(cy + oy), 0); o['tint'] = tint; o.rotation_euler = (tilt[0], tilt[1], 0)
    for (x, y, w, h) in slabs:
        mx, my = (x + w / 2) % S, (y + h / 2) % S
        g = rng.uniform(0.03, 0.055)
        rect = [(x + g / 2, y + g / 2), (x + w - g / 2, y + g / 2), (x + w - g / 2, y + h - g / 2), (x + g / 2, y + h - g / 2)]
        tint = rng.random(); z = rng.uniform(-0.02, 0.015); tilt = (rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03))
        if cob[int(my / S * 64) % 64, int(mx / S * 64) % 64] > 0.72:
            # zona deteriorada: la losa se ha perdido y hay piedra menuda
            pts_ = []
            for k in range(int(w * h * 60)):
                r = rng.uniform(0.08, 0.15); px, py = rng.uniform(x + 0.06, x + w - 0.06), rng.uniform(y + 0.06, y + h - 0.06)
                if any((px - a_) ** 2 + (py - b_) ** 2 < (r + c_) ** 2 * 0.8 for a_, b_, c_ in pts_): continue
                pts_.append((px, py, r))
                poly = [(px + math.cos(a) * r * rng.uniform(0.7, 1.1), py + math.sin(a) * r * rng.uniform(0.7, 1.1)) for a in [i * math.tau / 6 + rng.uniform(-.3, .3) for i in range(6)]]
                emit(poly, rng.uniform(-0.04, -0.01), rng.random() * 0.6, (0, 0))
            continue
        if rng.random() < 0.02: continue
        r = rng.random()
        if r < 0.22:
            # losa partida por una grieta en dos o tres trozos
            cx, cy = x + w / 2, y + h / 2; pieces = [rect]
            for _ in range(rng.choice([1, 1, 2])):
                a = rng.uniform(0, math.pi); nx, ny = math.cos(a), math.sin(a); c = nx * (cx + rng.uniform(-w / 4, w / 4)) + ny * (cy + rng.uniform(-h / 4, h / 4))
                new = []
                for pc in pieces:
                    A_ = _clip(pc, nx, ny, c - 0.01); B_ = _clip(pc, -nx, -ny, -c - 0.01)
                    new += [q for q in (A_, B_) if len(q) >= 3]
                pieces = new
            for k, pc in enumerate(pieces): emit(pc, z - rng.uniform(0, 0.025) * k, tint, (tilt[0] + rng.uniform(-.02, .02), tilt[1] + rng.uniform(-.02, .02)))
        else: emit(rect, z, tint, tilt)
    for k in range(int(N * N * 1.4)):
        rr = rng.uniform(0.015, 0.045); px, py = rng.uniform(0, S), rng.uniform(0, S)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                o = box('peb', (px + ox, -(py + oy), 0.055), (rr * 2, rr * 1.5, rr), M['wall'], rot=(0, 0, k), bevel=rr * 0.4); o['tint'] = 0.5
    finish_floor_sheet(N, rng)

def finish_floor_sheet(N, rng):
    W, Hh = N * 128 + 8, N * 64 + 8; S = N * T
    frame(W, Hh, (S / 2, -S / 2, 0), W // 2, Hh // 2)
    render('env/floorsheet.png')
    import numpy as np
    from PIL import Image, ImageDraw
    im = Image.open(os.path.join(bl.OUT, 'env/floorsheet.png')).convert('RGBA'); a = np.asarray(im).astype(np.float32) / 255
    yy, xx = np.mgrid[0:Hh, 0:W]; dx = (xx - W / 2) / 64.0; dy = (yy - Hh / 2) / 32.0
    u = (N / 2 + (dx + dy) / 2) % N; v = (N / 2 + (dy - dx) / 2) % N
    def samp(tex): n = tex.shape[0]; return tex[(v / N * n).astype(int) % n, (u / N * n).astype(int) % n]
    dirt = samp(_periodic_noise(256, 9, rng)); damp = samp(_periodic_noise(256, 14, rng)); fine = samp(_periodic_noise(512, 2, rng))
    dk = np.clip((dirt - 0.4) * 2.0, 0, 1) * (0.5 + 0.5 * fine)
    wk = np.clip((damp - 0.6) * 3.0, 0, 1)
    rgb = a[..., :3]
    rgb *= (1 - 0.55 * dk)[..., None]
    rgb[..., :] = rgb * (1 - 0.35 * wk)[..., None] + wk[..., None] * np.array([0.0, 0.004, 0.006])
    a[..., :3] = rgb
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); im.save(os.path.join(bl.OUT, 'env/floorsheet.png'))
    man['floors'] = []; man['floorN'] = N
    for j in range(N):
        for i in range(N):
            ddx = ((i + 0.5) - (j + 0.5)) * 64; ddy = ((i + 0.5) + (j + 0.5)) * 32 - N * 32
            cx, cy = W // 2 + ddx, Hh // 2 + ddy
            crop = im.crop((int(cx - 66), int(cy - 34), int(cx + 66), int(cy + 34)))
            mask = Image.new('L', (132, 68), 0)
            ImageDraw.Draw(mask).polygon([(66, -1), (134, 34), (66, 69), (-2, 34)], fill=255)
            crop.putalpha(Image.composite(crop.getchannel('A'), mask, mask))
            fn = f'env/fl_{i}_{j}.png'; crop.save(os.path.join(bl.OUT, fn)); man['floors'].append(fn)

# ---------------- Muros esculpidos (sistema nuevo) ----------------
import surf
_TEX = {}
def wall_tex(): return surf.wall_tex()

def wall_mats():
    t = wall_tex()
    return {'stone': surf.tex_mat('wstone', t, rough=0.88, bump=0.8),
            'core': bl.simple_mat('wcore', (0.02, 0.018, 0.016), rough=1),
            'crest': bl.simple_mat('crest', (0.018, 0.016, 0.014), rough=0.95, bump=1.0, bscale=25, noise_col=0.6)}

def wall_piece2(mask, phase=0, wh=None, M=None):
    """Muro de mampostería continua: caras esculpidas por el mapa de relieve; sin bloques."""
    wh = wh or WH; t = wall_tex(); M = M or wall_mats(); h = WT / 2; A = 0.07
    regs = [('c', -h, h, -h, h)]
    if mask & 2: regs.append(('e', h, T / 2, -h, h))
    if mask & 8: regs.append(('w', -T / 2, -h, -h, h))
    if mask & 1: regs.append(('n', -h, h, h, T / 2))
    if mask & 4: regs.append(('s', -h, h, -T / 2, -h))
    horiz = bool(mask & 10) or not (mask & 5)
    for (k, x0, x1, y0, y1) in regs:
        ix = 0.0 if (k in 'ew') else 2 * (A + 0.03); iy = 0.0 if (k in 'ns') else 2 * (A + 0.03)
        box('core', ((x0 + x1) / 2, (y0 + y1) / 2, wh / 2), (x1 - x0 - ix, y1 - y0 - iy, wh), M['core'], bevel=0)
        south = (k in 'cew') and not (k == 'c' and mask & 4)
        east = (k in 'cns') and not (k == 'c' and mask & 2)
        if k == 'c' and not (mask & 10) and (mask & 5): south = not (mask & 4)
        if south:   # cara visible sur (-Y); u a lo largo de +X
            u0 = (2 * phase + 1 + x0) % t['Lm']
            surf.face('fs', t, M['stone'], (x0, y0, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0), x1 - x0, wh, u0, 0.0, A)
        if east:    # cara visible este (+X); u a lo largo de -Y
            u0 = (2 * phase + 1 - y1) % t['Lm'] + 3.1
            surf.face('fe', t, M['stone'], (x1, y1, 0), (0, -1, 0), (0, 0, 1), (1, 0, 0), y1 - y0, wh, u0, 0.0, A)
        surf.rubble_crest('cr', ((x0 + x1) / 2, (y0 + y1) / 2, wh + 0.02), (x1 - x0 + 0.04, y1 - y0 + 0.04, 0.12), M['crest'], seed=mask)

def build_walls2(masks=range(16), phases=range(4)):
    man['walls2'] = {}
    for mask in masks:
        for ph in phases:
            reset(40); lights(key=3.2, fill=0.8)
            wall_piece2(mask, ph)
            frame(136, 200, (0, 0, 0), 68, 166)
            fn = f'env/w2_{mask}_{ph}.png'; render(fn); man['walls2'][f'{mask}_{ph}'] = fn

# ---------------- Muros ----------------
def course_blocks(M, x0, x1, y0, y1, along, rng, z0=0.0, z1=WH, rowh=(0.26, 0.4)):
    """Rellena una región rectangular con hiladas de sillares irregulares."""
    z = z0; row = 0
    L0, L1 = (x0, x1) if along == 'x' else (y0, y1)
    D0, D1 = (y0, y1) if along == 'x' else (x0, x1)
    depth = D1 - D0; dc = (D0 + D1) / 2
    while z < z1 - 0.05:
        h = min(rng.uniform(*rowh), z1 - z)
        if z1 - (z + h) < 0.12: h = z1 - z
        p = L0 - (rng.uniform(0.1, 0.35) if row % 2 else 0)
        while p < L1 - 0.02:
            ln = rng.uniform(0.34, 0.72)
            a, b = max(p, L0), min(p + ln, L1)
            if b - a > 0.06:
                c = (a + b) / 2; gap = 0.025
                dd = depth + rng.uniform(-0.04, 0.06)
                shift = rng.uniform(-0.03, 0.03)
                if along == 'x': cen, siz = (c, dc + shift, z + h / 2), (b - a - gap, dd, h - gap)
                else: cen, siz = (dc + shift, c, z + h / 2), (dd, b - a - gap, h - gap)
                box('blk', cen, siz, M['wall'], rot=(rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), rng.uniform(-0.02, 0.02)),
                    bevel=rng.uniform(0.025, 0.06), seg=3)
            p += ln
        z += h; row += 1

def wall_piece(M, mask, v):
    """mask: N=1 E=2 S=4 W=8 (vecinos que también son muro). Coordenadas Blender: E=+X, S=-Y."""
    rng = random.Random(1000 + mask * 13 + v * 7)
    h = WT / 2
    # núcleo de mortero
    regs = [(-h, h, -h, h, 'x')]
    if mask & 2: regs.append((h, T / 2, -h, h, 'x'))
    if mask & 8: regs.append((-T / 2, -h, -h, h, 'x'))
    if mask & 1: regs.append((-h, h, h, T / 2, 'y'))
    if mask & 4: regs.append((-h, h, -T / 2, -h, 'y'))
    for (x0, x1, y0, y1, al) in regs:
        box('core', ((x0 + x1) / 2, (y0 + y1) / 2, WH / 2), (x1 - x0 - 0.06, y1 - y0 - 0.06, WH - 0.02), M['mortar'], bevel=0)
        course_blocks(M, x0, x1, y0, y1, al, rng, 0.0, WH)
        # zócalo saliente
        if al == 'x': box('pl', ((x0 + x1) / 2, (y0 + y1) / 2, 0.09), (x1 - x0, y1 - y0 + 0.12, 0.18), M['wall'], bevel=0.04)
        else: box('pl', ((x0 + x1) / 2, (y0 + y1) / 2, 0.09), (x1 - x0 + 0.12, y1 - y0, 0.18), M['wall'], bevel=0.04)
        # remate superior continuo, oscuro y gastado (mismo grosor en núcleo y brazos para que no forme almenas)
        if al == 'x': box('cap', ((x0 + x1) / 2, 0, WH + 0.03), (x1 - x0 + 0.002, WT + 0.06, 0.08), M['cap'], bevel=0.02)
        else: box('cap', (0, (y0 + y1) / 2, WH + 0.03), (WT + 0.06, y1 - y0 + 0.002, 0.08), M['cap'], bevel=0.02)

def gothic_arch_pts(w, spring, rise=1.0, n=10):
    """Perfil de arco apuntado de luz w: dos arcos de radio 0.8*w que se cortan en la clave."""
    r = w * 0.8; cx = -w / 2 + r; a1 = math.acos(-cx / r)
    left = [(cx + r * math.cos(math.pi - (math.pi - a1) * i / n), spring + r * math.sin(math.pi - (math.pi - a1) * i / n) * rise) for i in range(n + 1)]
    return left + [(-x, z) for (x, z) in reversed(left[:-1])]

def wall_feature(M, mask, kind, rng):
    """Detalles en la cara visible (sur = -Y para muros O-E, este = +X para muros N-S)."""
    al = 'x' if mask == 10 else 'y'
    face = -WT / 2 if al == 'x' else WT / 2
    def put(name, a, d, z, sa, sd, sz, mat, rot=(0, 0, 0), bevel=0.03):
        # a: a lo largo del muro, d: hacia fuera de la cara
        if al == 'x': return box(name, (a, face - d, z), (sa, sd, sz), mat, rot=rot, bevel=bevel)
        return box(name, (face + d, a, z), (sd, sa, sz), mat, rot=rot, bevel=bevel)
    if kind == 'buttress':
        put('but', 0, 0.2, 1.1, 0.62, 0.42, 2.2, M['wall'], bevel=0.05)
        put('but2', 0, 0.12, 2.45, 0.56, 0.26, 0.5, M['wall'], bevel=0.05)
        put('butc', 0, 0.22, 2.22, 0.66, 0.46, 0.1, M['cap'], bevel=0.03)
        for z in (0.4, 0.8, 1.2, 1.6, 2.0): put('j', 0, 0.415, z, 0.6, 0.01, 0.02, M['mortar'], bevel=0)
        put('bb', 0, 0.24, 0.12, 0.74, 0.5, 0.24, M['wall'], bevel=0.04)
    elif kind == 'niche':
        # marco apuntado en relieve y hueco oscuro
        pts = gothic_arch_pts(0.8, 1.5, 1.0)
        for i in range(len(pts) - 1):
            (x0, z0), (x1, z1) = pts[i], pts[i + 1]
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2; ln = math.hypot(x1 - x0, z1 - z0) + 0.02; ang = math.atan2(z1 - z0, x1 - x0)
            rot = (0, -ang, 0) if al == 'x' else (ang, 0, 0)
            put('vou', mx if al == 'x' else -mx, 0.06, mz, ln, 0.14, 0.16, M['wall'], rot=rot, bevel=0.025)
        for sx in (-0.48, 0.48):
            put('jamb', sx, 0.06, 0.78, 0.16, 0.14, 1.45, M['wall'], bevel=0.03)
        put('sill', 0, 0.1, 0.62, 1.05, 0.24, 0.1, M['cap'], bevel=0.03)
        # el hueco: caja oscura que tapa el sillar (la cara queda "hundida")
        dark = bl.simple_mat('void', (0.008, 0.006, 0.005), rough=1)
        put('hole', 0, -0.02, 1.25, 0.78, 0.06, 1.15, dark, bevel=0)
        put('hole2', 0, -0.02, 1.95, 0.5, 0.06, 0.3, dark, bevel=0)
        # calavera y hueso en el nicho
        if al == 'x': sk = prim('sphere', 'skull', (0.05, face - 0.05, 0.79), (0.1, 0.11, 0.09), M['bone'])
        else: sk = prim('sphere', 'skull', (face + 0.05, 0.05, 0.79), (0.11, 0.1, 0.09), M['bone'])
        put('bone', -0.2, 0.04, 0.7, 0.3, 0.05, 0.05, M['bone'], rot=(0, 0, 0.3), bevel=0.02)
    elif kind == 'ruin':
        dark = M['mortar']
        for k in range(rng.randint(3, 5)):
            a = rng.uniform(-0.6, 0.6); z = rng.uniform(0.6, 2.6)
            put('gap', a, -0.03, z, rng.uniform(0.3, 0.5), 0.1, rng.uniform(0.22, 0.34), dark, bevel=0)
        for k in range(rng.randint(6, 10)):
            a = rng.uniform(-0.8, 0.8); d = rng.uniform(0.05, 0.55); sz = rng.uniform(0.12, 0.3)
            put('rub', a, d, sz * 0.35, sz, sz * 0.8, sz * 0.7, M['wall'], rot=(rng.uniform(-.4, .4), rng.uniform(-.4, .4), rng.uniform(0, 3)), bevel=0.04)
    elif kind == 'banner':
        iron = bl.metal_mat('iron', (0.3, 0.28, 0.26), rough=0.45, rust=0.4)
        cloth = bl.simple_mat('ban', (0.16, 0.02, 0.015), rough=0.9, bump=0.6, bscale=90, noise_col=0.45, sheen=0.5)
        gold = bl.simple_mat('emb', (0.4, 0.28, 0.08), rough=0.5)
        put('rod', 0, 0.12, 2.75, 1.1, 0.03, 0.03, iron, bevel=0.01)
        for sa in (-0.52, 0.52): put('hook', sa, 0.06, 2.75, 0.04, 0.12, 0.04, iron, bevel=0.01)
        # paño con la punta rasgada, ondulado por desplazamiento
        import bmesh
        pts = [(-0.42, 2.72), (0.42, 2.72), (0.42, 1.25), (0.26, 1.05), (0.12, 1.2), (0.0, 0.92), (-0.14, 1.18), (-0.3, 1.02), (-0.42, 1.2)]
        if al == 'x': v = [(x, face - 0.13, z) for x, z in pts]
        else: v = [(face + 0.13, -x, z) for x, z in pts]
        me = bpy.data.meshes.new('cl'); me.from_pydata(v, [], [tuple(range(len(v)))]); me.update()
        o = bpy.data.objects.new('cl', me); bpy.context.scene.collection.objects.link(o); me.materials.append(cloth)
        sd = o.modifiers.new('s', 'SUBSURF'); sd.levels = sd.render_levels = 3; sd.subdivision_type = 'SIMPLE'
        tx = bpy.data.textures.new('w', 'STUCCI'); tx.noise_scale = 0.25; dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = 0.05
        o.modifiers.new('so', 'SOLIDIFY').thickness = 0.01
        # emblema: rombo y banda dorados
        put('emb', 0, 0.15, 2.05, 0.22, 0.012, 0.22, gold, rot=(0, math.pi / 4, 0) if al == 'x' else (math.pi / 4, 0, 0), bevel=0.005)
        put('band', 0, 0.145, 2.55, 0.84, 0.01, 0.06, gold, bevel=0.003)
    elif kind == 'relief':
        # friso tallado: arquillos ciegos bajo una cornisa y una ménsula con calavera
        put('corn', 0, 0.1, 2.55, 2.0, 0.2, 0.12, M['cap'], bevel=0.03)
        put('corn2', 0, 0.06, 2.45, 2.0, 0.12, 0.08, M['wall'], bevel=0.02)
        pts = gothic_arch_pts(0.34, 1.9)
        for c in (-0.6, -0.2, 0.2, 0.6):
            for i in range(len(pts) - 1):
                (x0, z0), (x1, z1) = pts[i], pts[i + 1]
                mx, mz = (x0 + x1) / 2 + c, (z0 + z1) / 2; ln = math.hypot(x1 - x0, z1 - z0) + 0.01; ang = math.atan2(z1 - z0, x1 - x0)
                rot = (0, -ang, 0) if al == 'x' else (ang, 0, 0)
                put('ar', mx if al == 'x' else -mx, 0.04, mz, ln, 0.06, 0.05, M['wall'], rot=rot, bevel=0.012)
            put('jb', c - 0.17, 0.04, 1.7, 0.05, 0.06, 0.4, M['wall'], bevel=0.012); put('jb', c + 0.17, 0.04, 1.7, 0.05, 0.06, 0.4, M['wall'], bevel=0.012)
            put('dk', c, -0.005, 1.78, 0.28, 0.02, 0.45, M['mortar'], bevel=0)
        put('cons', 0, 0.14, 1.35, 0.3, 0.26, 0.2, M['wall'], bevel=0.04)
        if al == 'x': prim('sphere', 'skull', (0, face - 0.22, 1.5), (0.1, 0.1, 0.11), M['bone'])
        else: prim('sphere', 'skull', (face + 0.22, 0, 1.5), (0.1, 0.1, 0.11), M['bone'])
    elif kind == 'chains':
        iron = bl.metal_mat('iron', (0.35, 0.33, 0.3), rough=0.4, rust=0.35)
        for sa in (-0.35, 0.35):
            put('ring', sa, 0.03, 2.2, 0.08, 0.06, 0.08, iron, bevel=0.02)
            for k in range(9):
                z = 2.1 - k * 0.1
                put('lnk', sa, 0.07, z, 0.05 if k % 2 else 0.02, 0.02 if k % 2 else 0.05, 0.11, iron, bevel=0.008)
            put('cuff', sa, 0.06, 1.2, 0.1, 0.1, 0.06, iron, bevel=0.015)

VARIANTS = {10: ['buttress', 'niche', 'ruin', 'chains', 'banner', 'relief'], 5: ['buttress', 'niche', 'ruin', 'chains', 'banner', 'relief']}

def build_wall_variants():
    man.setdefault('wallv', {})
    for mask, kinds in VARIANTS.items():
        for kind in kinds:
            reset(40); lights(key=3.2, fill=0.8)
            M = mats(); M['bone'] = bl.simple_mat('bone', (0.42, 0.37, 0.28), rough=0.6, bump=0.4, bscale=50, noise_col=0.3)
            rng = random.Random(hash(kind) % 1000 + mask)
            wall_piece2(mask, 0); wall_feature(M, mask, kind, rng)
            frame(136, 200, (0, 0, 0), 68, 166)
            fn = f'env/wall{mask}_{kind}.png'; render(fn); man['wallv'][f'{mask}_{kind}'] = fn

def build_low_walls():
    global WH
    man['low'] = {}
    old = WH; WH = 0.55
    for mask in range(16):
        reset(32); lights(key=3.2, fill=0.8)
        wall_piece2(mask, 0, wh=WH)
        frame(136, 200, (0, 0, 0), 68, 166)
        render(f'env/low{mask}.png'); man['low'][mask] = f'env/low{mask}.png'
    WH = old

def build_walls():
    for mask in range(16):
        reset(40); lights(key=3.2, fill=0.8)
        wall_piece2(mask, 0)
        frame(136, 200, (0, 0, 0), 68, 166)
        render(f'env/wall{mask}.png'); man['walls'][mask] = f'env/wall{mask}.png'

# ---------------- Arco de paso ----------------
def build_arch():
    for ori in ('x', 'y'):   # 'x': muro que corre de O a E; 'y': de N a S
        reset(48); lights(key=3.2, fill=0.8)
        M = mats(); rng = random.Random(77 if ori == 'x' else 78)
        hw = 0.62; spring = 1.85; rad = hw; h = WT / 2
        def reg(a0, a1, z0, z1):
            if ori == 'x':
                box('core', ((a0 + a1) / 2, 0, (z0 + z1) / 2), (a1 - a0 - 0.06, WT - 0.06, z1 - z0), M['mortar'], bevel=0)
                course_blocks(M, a0, a1, -h, h, 'x', rng, z0, z1)
            else:
                box('core', (0, (a0 + a1) / 2, (z0 + z1) / 2), (WT - 0.06, a1 - a0 - 0.06, z1 - z0), M['mortar'], bevel=0)
                course_blocks(M, -h, h, a0, a1, 'y', rng, z0, z1)
        reg(-T / 2, -hw - 0.0, 0, WH); reg(hw, T / 2, 0, WH)
        reg(-hw, hw, spring + rad + 0.32, WH)
        # dovelas del arco
        n = 9
        for i in range(n):
            a = math.pi * (i + 0.5) / n
            cx, cz = -math.cos(a) * (rad + 0.16), spring + math.sin(a) * (rad + 0.16)
            ln = math.pi * (rad + 0.16) / n - 0.025
            if ori == 'x': box('dov', (cx, 0, cz), (ln, WT + 0.08, 0.34), M['wall'], rot=(0, -(a - math.pi / 2), 0), bevel=0.04)
            else: box('dov', (0, -cx, cz), (WT + 0.08, ln, 0.34), M['wall'], rot=((a - math.pi / 2), 0, 0), bevel=0.04)
        # relleno sobre las dovelas
        for side in (-1, 1):
            for k in range(3):
                zz = spring + 0.15 + k * 0.22
                xx = side * (rad + 0.1 + 0.12 * (2 - k))
                ww = max(0.12, hw - abs(xx) + 0.25) if False else 0.3
                if ori == 'x': box('f', (side * (hw - 0.05), 0, zz), (0.2, WT - 0.1, 0.22), M['mortar'], bevel=0)
        # suelo del paso
        box('thr', (0, 0, 0.03), (1.3, 1.3, 0.06) if ori == 'x' else (1.3, 1.3, 0.06), M['cap'], bevel=0.03)
        frame(136, 200, (0, 0, 0), 68, 166)
        render(f'env/arch_{ori}.png'); man['props'][f'arch_{ori}'] = {'img': f'env/arch_{ori}.png', 'w': 136, 'h': 200, 'ax': 68, 'ay': 166}

# ---------------- Columna ----------------
def build_column():
    reset(48); lights(key=3.2, fill=0.8)
    M = mats(); bl.WEATHER = {'wall': 0.085}
    import bmesh
    prof = [(0.0, 0), (0.46, 0), (0.46, 0.2), (0.4, 0.24), (0.4, 0.3), (0.34, 0.36), (0.31, 0.42), (0.29, 0.6),
            (0.275, 1.6), (0.26, WH - 0.62), (0.3, WH - 0.55), (0.3, WH - 0.5), (0.36, WH - 0.4), (0.44, WH - 0.3), (0.46, WH - 0.22), (0.46, WH), (0.0, WH)]
    me = bpy.data.meshes.new('col'); bm = bmesh.new(); vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    for i in range(len(vs) - 1): bm.edges.new((vs[i], vs[i + 1]))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=16, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('col', me); bpy.context.scene.collection.objects.link(o); me.materials.append(M['wall'])
    for p in me.polygons: p.use_smooth = True
    box('plinth', (0, 0, 0.1), (1.0, 1.0, 0.2), M['wall'], bevel=0.04)
    box('abacus', (0, 0, WH - 0.1), (1.0, 1.0, 0.2), M['wall'], bevel=0.04)
    frame(96, 200, (0, 0, 0), 48, 176)
    render('env/column.png'); man['props']['column'] = {'img': 'env/column.png', 'w': 96, 'h': 200, 'ax': 48, 'ay': 176}

# ---------------- Antorcha de pared ----------------
def build_torch():
    for face in ('e', 's'):   # cara del muro que mira al este (+X) o al sur (-Y)
        reset(48); lights(key=3.4, fill=0.9)
        iron = bl.metal_mat('iron', (0.12, 0.11, 0.1), rough=0.55, rust=0.5)
        wood = bl.simple_mat('wood', (0.09, 0.05, 0.025), rough=0.8, bump=0.4, noise_col=0.4)
        char = bl.simple_mat('char', (0.02, 0.015, 0.01), rough=0.9, bump=0.8, emit=(1, 0.3, 0.05), estr=0.6)
        d = WT / 2 + 0.01
        s = (1, 0) if face == 'e' else (0, -1)
        px, py = s[0] * d, s[1] * d
        z = 1.85
        box('plate', (px, py, z), (0.04, 0.16, 0.3) if face == 'e' else (0.16, 0.04, 0.3), iron, bevel=0.01)
        # brazo
        ax, ay = px + s[0] * 0.14, py + s[1] * 0.14
        box('arm', ((px + ax) / 2, (py + ay) / 2, z - 0.05), (0.28, 0.035, 0.035) if face == 'e' else (0.035, 0.28, 0.035), iron, bevel=0.008)
        prim('torus', 'ring', (ax, ay, z), (0.06, 0.06, 0.06), iron, minor=0.22)
        o = prim('cyl', 'stick', (ax, ay, z + 0.05), (0.03, 0.03, 0.42), wood, rot=(s[1] * -0.25, s[0] * 0.25, 0))
        prim('cyl', 'head', (ax + s[0] * 0.05, ay + s[1] * 0.05, z + 0.26), (0.055, 0.055, 0.12), char, rot=(s[1] * -0.25, s[0] * 0.25, 0))
        frame(64, 128, (0, 0, 0), 32, 120 - 0)
        # el ancla es el centro del muro; desplazamos para dejarlo dentro de la imagen
        Pt = (ax, ay, z + 0.35)
        frame(48, 96, Pt, 24, 30)
        render(f'env/torch_{face}.png')
        # posición en píxeles del ancla (centro del muro, suelo) respecto a la imagen
        import mathutils
        dv = mathutils.Vector((0, 0, 0)) - mathutils.Vector(Pt)
        ox = dv.dot(bl.R_AX) * bl.K; oy = -dv.dot(bl.U_AX) * bl.K
        man['props'][f'torch_{face}'] = {'img': f'env/torch_{face}.png', 'w': 48, 'h': 96, 'ax': round(24 + ox), 'ay': round(30 + oy), 'flame': [round(24 - 0), 30]}

def build_flame(n=8):
    for i in range(n):
        reset(24)
        w = bpy.context.scene.world.node_tree.nodes['Background']; w.inputs[1].default_value = 0
        fm = bl.fire_mat('fire', 5)
        rng = random.Random(i)
        for k in range(5):
            o = prim('sphere', 'f', (rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), 0.12 + k * 0.07),
                     (0.1 - k * 0.014, 0.1 - k * 0.014, 0.2 + rng.uniform(0, 0.1)), fm, seg=16, rings=10)
            dm = o.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('t', 'CLOUDS'); tx.noise_scale = 0.12
            dm.texture = tx; dm.strength = 0.05; dm.texture_coords = 'GLOBAL'
            o.location.z += math.sin(i / n * 6.28 + k) * 0.02; o.location.x += math.cos(i / n * 6.28 * 2 + k) * 0.015
        frame(40, 64, (0, 0, 0), 20, 58)
        render(f'env/flame{i}.png')
    man['props']['flame'] = {'frames': [f'env/flame{i}.png' for i in range(n)], 'w': 40, 'h': 64, 'ax': 20, 'ay': 58}

# ---------------- Escombros y huesos ----------------
def build_debris():
    for v in range(3):
        reset(40); lights(key=3.4, fill=0.9)
        M = mats(); rng = random.Random(300 + v)
        bonem = bl.simple_mat('bone', (0.52, 0.47, 0.38), rough=0.55, bump=0.3, noise_col=0.25)
        if v < 2:
            for k in range(16 if v == 0 else 9):
                r = rng.uniform(0.05, 0.2)
                box('r', (rng.gauss(0, 0.35), rng.gauss(0, 0.35), r * 0.4), (r * 2, r * 1.6, r * 1.3), M['wall'],
                    rot=(rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0, 3)), bevel=r * 0.3)
        if v >= 1:
            for k in range(7):
                ln = rng.uniform(0.2, 0.45); a = rng.uniform(0, 6)
                prim('cyl', 'b', (rng.gauss(0, 0.3), rng.gauss(0, 0.3), 0.03), (0.025, 0.025, ln), bonem, rot=(math.pi / 2, 0, a))
            o = prim('sphere', 'sk', (0.1, -0.05, 0.09), (0.1, 0.12, 0.09), bonem)
            prim('sphere', 'e1', (0.16, -0.13, 0.11), (0.025, 0.025, 0.025), M['mortar']); prim('sphere', 'e2', (0.07, -0.16, 0.11), (0.025, 0.025, 0.025), M['mortar'])
        frame(128, 80, (0, 0, 0), 64, 44)
        render(f'env/debris{v}.png'); man['props'][f'debris{v}'] = {'img': f'env/debris{v}.png', 'w': 128, 'h': 80, 'ax': 64, 'ay': 44}

def build_blood():
    man['decals'] = {}
    for v in range(3):
        reset(32); lights(key=3.0, fill=0.8)
        bm = bl.simple_mat('blood', (0.09, 0.004, 0.003), rough=0.12, coat=0.6)
        rng = random.Random(500 + v)
        for k in range(10 + v * 3):
            r = rng.uniform(0.04, 0.22) * (1.4 if k == 0 else 1)
            o = prim('sphere', 'b', (rng.gauss(0, 0.28), rng.gauss(0, 0.2), 0), (r, r * rng.uniform(0.6, 1.2), 0.008), bm, seg=16, rings=8)
            dm = o.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('t', 'CLOUDS'); tx.noise_scale = 0.1; dm.texture = tx; dm.strength = 0.06; dm.direction = 'X'
        frame(96, 56, (0, 0, 0), 48, 28)
        render(f'env/blood{v}.png'); man['decals'][f'blood{v}'] = {'img': f'env/blood{v}.png'}

mp = os.path.join(bl.OUT, 'env.json')
if os.path.exists(mp):
    old = json.load(open(mp))
    for k in ('floors',):
        man[k] = old.get(k, [])
    man['walls'] = old.get('walls', {}); man['low'] = old.get('low', {}); man['floorN'] = old.get('floorN', 0); man['props'] = old.get('props', {}); man['decals'] = old.get('decals', {})
    man['wallv'] = old.get('wallv', {}); man['walls2'] = old.get('walls2', {})
if 'walls2' in ONLY: build_walls2()
if 'wtest' in ONLY: build_walls2([10, 5, 15, 3], [0])
if 'floor4' in ONLY: build_floor_sheet4()
if want('floor'): build_floor_sheet3()
if want('floor2'): build_floor_sheet2()
if want('low'): build_low_walls()
if want('wall'): build_walls()
if want('wallv'): build_wall_variants()
if want('arch'): build_arch()
if want('column'): build_column()
if want('torch'): build_torch()
if want('flame'): build_flame()
if want('debris'): build_debris()
if want('blood'): build_blood()
json.dump(man, open(mp, 'w'), indent=1)
print('OK', len(man['floors']), len(man['walls']), list(man['props']))
