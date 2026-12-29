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

def mats():
    return {
        'floor': bl.stone_mat('floor', base=(0.125, 0.115, 0.105), var=0.45, rough=0.75, bump=1.2, scale=4, wet=0.0, dirt=1.0, streaks=0.5),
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

def build_low_walls():
    global WH
    man['low'] = {}
    old = WH; WH = 0.55
    for mask in range(16):
        reset(32); lights(key=3.2, fill=0.8)
        M = mats(); wall_piece(M, mask, 0)
        frame(136, 200, (0, 0, 0), 68, 166)
        render(f'env/low{mask}.png'); man['low'][mask] = f'env/low{mask}.png'
    WH = old

def build_walls():
    for mask in range(16):
        reset(40); lights(key=3.2, fill=0.8)
        M = mats(); wall_piece(M, mask, 0)
        # suelo bajo el muro para que el pie se funda con el pavimento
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
    M = mats(); rng = random.Random(5)
    box('base', (0, 0, 0.12), (0.9, 0.9, 0.24), M['wall'], bevel=0.05)
    box('base2', (0, 0, 0.3), (0.74, 0.74, 0.14), M['wall'], bevel=0.04)
    z = 0.37
    while z < WH - 0.45:
        hh = rng.uniform(0.38, 0.5)
        o = prim('cyl', 'drum', (0, 0, z + hh / 2), (0.3, 0.3, hh - 0.025), M['wall'], rot=(0, 0, rng.uniform(0, 6)), seg=20)
        m = o.modifiers.new('bv', 'BEVEL'); m.width = 0.03; m.segments = 2
        z += hh
    box('cap1', (0, 0, WH - 0.35), (0.72, 0.72, 0.16), M['wall'], bevel=0.04)
    box('cap2', (0, 0, WH - 0.15), (0.9, 0.9, 0.24), M['wall'], bevel=0.05)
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
if want('floor'): build_floor_sheet()
if want('low'): build_low_walls()
if want('wall'): build_walls()
if want('arch'): build_arch()
if want('column'): build_column()
if want('torch'): build_torch()
if want('flame'): build_flame()
if want('debris'): build_debris()
if want('blood'): build_blood()
json.dump(man, open(mp, 'w'), indent=1)
print('OK', len(man['floors']), len(man['walls']), list(man['props']))
