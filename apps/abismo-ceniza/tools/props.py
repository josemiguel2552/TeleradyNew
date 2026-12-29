# Objetos de ambientación pre-renderizados: portadas góticas, puerta, reja, escalera,
# sarcófago, altar, vasijas, mobiliario roto, huesos y candelabro.
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
from bl import box, prim, frame, render, reset, lights
import bpy, bmesh
from mathutils import Euler

T, WH, WT = 2.0, 3.1, 0.85
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def want(k): return not ONLY or k in ONLY
MP = os.path.join(bl.OUT, 'env.json'); man = json.load(open(MP))

bl.WEATHER = {'wall': 0.08, 'fine': 0.045}
def mats():
    return {
        'wall': bl.stone_mat('wall', base=(0.17, 0.155, 0.14), var=0.4, rough=0.85, bump=0.9, scale=5, wet=0.6, dirt=0.9, streaks=0.7),
        'fine': bl.stone_mat('fine', base=(0.2, 0.185, 0.165), var=0.25, rough=0.7, bump=0.6, scale=8, dirt=1.0),
        'mortar': bl.simple_mat('mortar', (0.025, 0.022, 0.02), rough=1, bump=0.5),
        'void': bl.simple_mat('void', (0.004, 0.003, 0.003), rough=1),
        'wood': bl.simple_mat('wood', (0.09, 0.055, 0.03), rough=0.75, bump=0.8, bscale=18, noise_col=0.5),
        'rwood': bl.simple_mat('rwood', (0.055, 0.04, 0.03), rough=0.85, bump=1.0, bscale=14, noise_col=0.6),
        'iron': bl.metal_mat('iron', (0.3, 0.28, 0.26), rough=0.45, rust=0.45),
        'clay': bl.simple_mat('clay', (0.2, 0.1, 0.055), rough=0.8, bump=0.4, bscale=30, noise_col=0.45),
        'clay2': bl.simple_mat('clay2', (0.12, 0.1, 0.075), rough=0.8, bump=0.4, bscale=30, noise_col=0.45),
        'bone': bl.simple_mat('bone', (0.42, 0.37, 0.28), rough=0.6, bump=0.4, bscale=50, noise_col=0.3),
        'cloth': bl.simple_mat('cloth', (0.16, 0.02, 0.02), rough=0.9, bump=0.5, bscale=90, noise_col=0.4),
        'wax': bl.simple_mat('wax', (0.5, 0.45, 0.33), rough=0.5),
        'blood': bl.simple_mat('blood', (0.08, 0.0, 0.0), rough=0.15),
        'gold': bl.metal_mat('gold', (0.55, 0.38, 0.12), rough=0.3),
    }

def reg(name, w, h, ax, ay, extra=None):
    d = {'img': f'env/{name}.png', 'w': w, 'h': h, 'ax': ax, 'ay': ay}
    if extra: d.update(extra)
    man['props'][name] = d

def shot(name, w=136, h=200, ax=68, ay=166, extra=None):
    frame(w, h, (0, 0, 0), ax, ay); render(f'env/{name}.png'); reg(name, w, h, ax, ay, extra)

def scene(samples=48):
    reset(samples); lights(key=3.2, fill=0.8); return mats()

def lathe(name, prof, mat, loc=(0, 0, 0), seg=28):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), steps=seg, angle=math.tau)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat); o.location = loc
    so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = 0.015
    sd = o.modifiers.new('sd', 'SUBSURF'); sd.levels = sd.render_levels = 1
    for p in me.polygons: p.use_smooth = True
    return o

_WM = {}
def blocks(M, a0, a1, z0, z1, ori, rng, depth=WT):
    """Franja de muro esculpida con el mismo mapa de mampostería que los muros (continúa su textura)."""
    import surf
    t = surf.wall_tex()
    try: ok = _WM['m'].name in bpy.data.materials
    except Exception: ok = False
    if not ok: _WM['m'] = surf.tex_mat('wstone', t, rough=0.88, bump=0.8)
    m = _WM['m']; A = 0.07; d = depth / 2
    if ori == 'x':
        box('core', ((a0 + a1) / 2, 0, (z0 + z1) / 2), (a1 - a0, depth - 2 * (A + 0.03), z1 - z0), M['mortar'], bevel=0)
        surf.face('fs', t, m, (a0, -d, z0), (1, 0, 0), (0, 0, 1), (0, -1, 0), a1 - a0, z1 - z0, (1 + a0) % t['Lm'], z0, A)
        surf.face('fn', t, m, (a1, d, z0), (-1, 0, 0), (0, 0, 1), (0, 1, 0), a1 - a0, z1 - z0, 4.0, z0, A)
    else:
        box('core', (0, -(a0 + a1) / 2, (z0 + z1) / 2), (depth - 2 * (A + 0.03), a1 - a0, z1 - z0), M['mortar'], bevel=0)
        surf.face('fe', t, m, (d, -a0, z0), (0, -1, 0), (0, 0, 1), (1, 0, 0), a1 - a0, z1 - z0, (4.1 + a0) % t['Lm'], z0, A)
        surf.face('fw', t, m, (-d, -a1, z0), (0, 1, 0), (0, 0, 1), (-1, 0, 0), a1 - a0, z1 - z0, 5.0, z0, A)

def arch_pts(w, spring, n=12):
    r = w * 0.8; cx = -w / 2 + r; a1 = math.acos(-cx / r)
    left = [(cx + r * math.cos(math.pi - (math.pi - a1) * i / n), spring + r * math.sin(math.pi - (math.pi - a1) * i / n)) for i in range(n + 1)]
    return left + [(-x, z) for (x, z) in reversed(left[:-1])]

def P(ori, a, d, z):
    """Coordenadas locales del muro → mundo. a: a lo largo, d: espesor (+ = cara visible)."""
    return (a, -d, z) if ori == 'x' else (d, -a, z)

def gothic_portal(M, ori, rng, w=1.3, spring=1.55, fill=True):
    hw = w / 2
    blocks(M, -T / 2, -hw - 0.2, 0, WH, ori, rng); blocks(M, hw + 0.2, T / 2, 0, WH, ori, rng)
    pts = arch_pts(w + 0.1, spring)
    top = max(z for _, z in pts)
    if fill:
        # tímpano: sillares encima del arco
        blocks(M, -hw - 0.2, hw + 0.2, top + 0.22, WH, ori, rng)
        for side in (-1, 1):
            for k in range(4):
                z0 = spring + k * 0.22
                if z0 > top: break
                a_in = max(abs(x) for x, z in pts if z >= z0 - 0.01) if False else None
                xs = [abs(x) for x, z in pts if abs(z - (z0 + 0.11)) < 0.12]
                inner = (min(xs) if xs else hw) + 0.08
                a0, a1 = sorted((side * inner, side * (hw + 0.2)))
                if a1 - a0 > 0.05:
                    c = P(ori, (a0 + a1) / 2, 0, z0 + 0.11)
                    box('sp', c, ((a1 - a0), WT - 0.02, 0.21) if ori == 'x' else (WT - 0.02, (a1 - a0), 0.21), M['wall'], bevel=0.03)
    # jambas con baquetón
    for side in (-1, 1):
        for zz in range(6):
            z0 = zz * spring / 6
            c = P(ori, side * (hw + 0.1), 0, z0 + spring / 12)
            box('jb', c, (0.28, WT + 0.1, spring / 6 - 0.02) if ori == 'x' else (WT + 0.1, 0.28, spring / 6 - 0.02), M['fine'], bevel=0.035)
        cc = P(ori, side * (hw + 0.1), 0, spring + 0.02)
        box('imp', cc, (0.36, WT + 0.16, 0.08) if ori == 'x' else (WT + 0.16, 0.36, 0.08), M['fine'], bevel=0.02)
    # dovelas
    big = arch_pts(w + 0.5, spring)
    for i in range(len(pts) - 1):
        (x0, z0), (x1, z1) = pts[i], pts[i + 1]; (X0, Z0), (X1, Z1) = big[i], big[i + 1]
        mx, mz = (x0 + x1 + X0 + X1) / 4, (z0 + z1 + Z0 + Z1) / 4
        ang = math.atan2(z1 - z0, x1 - x0); ln = math.hypot(x1 - x0, z1 - z0) + 0.03
        th = math.hypot((X0 + X1) / 2 - (x0 + x1) / 2, (Z0 + Z1) / 2 - (z0 + z1) / 2) * 0.95
        c = P(ori, mx, 0, mz)
        if ori == 'x': box('dv', c, (ln, WT + 0.1, th), M['fine'], rot=(0, -ang, 0), bevel=0.03)
        else: box('dv', c, (WT + 0.1, ln, th), M['fine'], rot=(-ang, 0, 0), bevel=0.03)
    box('thr', (0, 0, 0.025), (1.2, 1.2, 0.05), M['fine'], bevel=0.02)
    return pts

def build_portals():
    for ori in ('x', 'y'):
        M = scene(); rng = random.Random(31 if ori == 'x' else 32)
        gothic_portal(M, ori, rng); shot(f'garch_{ori}')
        # puerta de madera abierta hacia dentro, con herrajes
        M = scene(); rng = random.Random(41 if ori == 'x' else 42)
        gothic_portal(M, ori, rng)
        g = []
        for k in range(5):
            g.append(box('pl', (0.1 + k * 0.24 - 0.48, 0, 0.82), (0.23, 0.07, 1.6), M['wood'], bevel=0.015))
        for z in (0.3, 1.3): g.append(box('band', (0, 0.045, z), (1.22, 0.02, 0.07), M['iron'], bevel=0.008))
        for z in (0.3, 1.3):
            for k in range(5): g.append(prim('sphere', 'nail', (-0.48 + k * 0.24, 0.06, z), (0.018, 0.018, 0.018), M['iron']))
        g.append(prim('torus', 'ring', (0.3, 0.07, 0.85), (0.06, 0.06, 0.06), M['iron'], minor=0.2, rot=(math.pi / 2, 0, 0)))
        piv = bpy.data.objects.new('piv', None); bpy.context.scene.collection.objects.link(piv)
        for o in g: o.parent = piv
        # bisagra en el lado izquierdo del vano, abierta 100°
        hx = -0.62
        for o in g: o.location.x -= hx
        if ori == 'x': piv.location = (hx, -0.25, 0); piv.rotation_euler = (0, 0, math.radians(-100))
        else: piv.location = (-0.25, -hx, 0); piv.rotation_euler = (0, 0, math.radians(-90 + 100))
        shot(f'door_{ori}')
        # reja de hierro (bloquea el paso)
        M = scene(); rng = random.Random(51 if ori == 'x' else 52)
        pts = gothic_portal(M, ori, rng)
        for k in range(7):
            a = -0.54 + k * 0.18
            ztop = max([z for x, z in pts if abs(x - a) < 0.12] or [1.6]) - 0.04
            o = prim('cyl', 'bar', P(ori, a, 0, ztop / 2), (0.022, 0.022, ztop), M['iron'], seg=8)
        for z in (0.45, 1.2):
            box('h', P(ori, 0, 0, z), (1.2, 0.05, 0.05) if ori == 'x' else (0.05, 1.2, 0.05), M['iron'], bevel=0.01)
        box('dk', P(ori, 0, -0.3, 0.9), (1.25, 0.05, 1.8) if ori == 'x' else (0.05, 1.25, 1.8), M['void'], bevel=0)
        shot(f'grate_{ori}')

def build_stairs():
    """Escalera que baja hacia la oscuridad, encajada en una baldosa (bajada hacia +X/-Y)."""
    M = scene()
    box('rimN', (0, 0.9, 0.06), (2.0, 0.2, 0.12), M['fine'], bevel=0.03)
    box('rimS', (0, -0.9, 0.06), (2.0, 0.2, 0.12), M['fine'], bevel=0.03)
    box('rimW', (-0.9, 0, 0.06), (0.2, 1.6, 0.12), M['fine'], bevel=0.03)
    dark = bl.simple_mat('dk', (0.01, 0.008, 0.007), rough=1)
    for k in range(7):
        z = -0.2 * (k + 1); x = -0.75 + k * 0.26
        box('st', (x + 0.13, 0, z), (0.28, 1.6, 0.2), M['fine'] if k < 4 else dark, bevel=0.025)
    for side in (-1, 1): box('sw', (0.1, side * 0.83, -0.75), (2.0, 0.06, 1.6), M['wall'], bevel=0.02)
    box('back', (1.05, 0, -0.75), (0.1, 1.8, 1.6), dark, bevel=0)
    # el suelo alrededor oculta (sin pintar) todo lo que queda bajo tierra fuera del hueco
    ho = bpy.data.materials.new('hold'); ho.use_nodes = True; nt = ho.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); hn = nt.nodes.new('ShaderNodeHoldout'); nt.links.new(hn.outputs[0], out.inputs['Surface'])
    for (x, y, w, d) in ((0, 3.0, 8, 4.0), (0, -3.0, 8, 4.0), (-3.0, 0, 4.0, 2.0), (3.0, 0, 4.0, 2.0)):
        box('hold', (x, y, 0.0), (w, d, 0.004), ho, bevel=0)
    shot('stairs', 136, 120, 68, 60)

def build_sarcophagus():
    M = scene(); rng = random.Random(3)
    box('base', (0, 0, 0.1), (0.95, 1.95, 0.2), M['fine'], bevel=0.03)
    box('body', (0, 0, 0.45), (0.82, 1.8, 0.6), M['fine'], bevel=0.04)
    for k in range(4):   # arquerías talladas
        y = -0.66 + k * 0.44
        box('pan', (0.415, y, 0.45), (0.02, 0.34, 0.4), M['mortar'], bevel=0.005)
        box('pan', (-0.415, y, 0.45), (0.02, 0.34, 0.4), M['mortar'], bevel=0.005)
    lid = box('lid', (0.08, -0.12, 0.83), (0.92, 1.95, 0.16), M['fine'], rot=(0, 0.04, 0.12), bevel=0.04)
    box('lid2', (0.08, -0.12, 0.94), (0.6, 1.6, 0.08), M['fine'], rot=(0, 0.04, 0.12), bevel=0.04)
    box('gap', (-0.2, 0.75, 0.76), (0.4, 0.25, 0.02), M['void'], bevel=0)
    prim('sphere', 'skull', (0.25, 0.95, 0.06), (0.09, 0.1, 0.08), M['bone'])
    shot('sarcophagus', 160, 150, 80, 100)

def build_altar():
    M = scene()
    box('step', (0, 0, 0.08), (1.6, 1.3, 0.16), M['fine'], bevel=0.03)
    box('block', (0, 0, 0.55), (1.2, 0.8, 0.8), M['fine'], bevel=0.04)
    box('top', (0, 0, 0.98), (1.35, 0.95, 0.1), M['fine'], bevel=0.03)
    box('cl', (0, 0, 1.035), (0.5, 0.97, 0.01), M['cloth'], bevel=0)
    box('cl2', (0, -0.485, 0.8), (0.5, 0.01, 0.42), M['cloth'], bevel=0)
    box('cl3', (0, 0.485, 0.8), (0.5, 0.01, 0.42), M['cloth'], bevel=0)
    bowl = lathe('bowl', [(0.0, 1.04), (0.12, 1.05), (0.16, 1.13), (0.17, 1.16)], M['gold'])
    prim('cyl', 'bl', (0, 0, 1.12), (0.13, 0.13, 0.02), M['blood'])
    fl = bl.simple_mat('fl', (1, 0.6, 0.2), emit=(1, 0.55, 0.15), estr=40)
    for (x, y, h) in ((-0.5, 0.3, 0.22), (-0.42, -0.28, 0.15), (0.5, 0.25, 0.28), (0.55, -0.3, 0.12), (0.4, 0.05, 0.18)):
        prim('cyl', 'cnd', (x, y, 1.03 + h / 2), (0.035, 0.035, h), M['wax'], seg=12)
        prim('sphere', 'f', (x, y, 1.05 + h + 0.02), (0.014, 0.014, 0.035), fl)
    shot('altar', 160, 160, 80, 110, {'flame': True})

def build_urns():
    M = scene()
    lathe('u', [(0.0, 0.0), (0.12, 0.0), (0.2, 0.12), (0.24, 0.3), (0.2, 0.46), (0.1, 0.56), (0.09, 0.62), (0.12, 0.66)], M['clay'], loc=(-0.25, 0.2, 0))
    lathe('u2', [(0.0, 0.0), (0.1, 0.0), (0.16, 0.1), (0.17, 0.24), (0.1, 0.36), (0.08, 0.4), (0.1, 0.43)], M['clay2'], loc=(0.25, -0.05, 0))
    # vasija rota
    o = lathe('u3', [(0.0, 0.0), (0.1, 0.0), (0.18, 0.1), (0.2, 0.22), (0.17, 0.3)], M['clay'], loc=(0.05, 0.45, 0.0))
    o.rotation_euler = (1.35, 0, 0.6); o.location.z = 0.17
    for k in range(5):
        box('sh', (0.2 + k * 0.07, 0.55 - k * 0.05, 0.01), (0.07, 0.05, 0.012), M['clay'], rot=(0, 0, k), bevel=0.004)
    shot('urns', 128, 120, 64, 84)

def build_furniture():
    M = scene(); rng = random.Random(9)
    # mesa volcada con una pata rota
    box('top', (0.0, 0.0, 0.42), (1.3, 0.75, 0.06), M['rwood'], rot=(0.35, 0.08, 0.3), bevel=0.01)
    for (x, y, h, r) in ((-0.55, -0.25, 0.7, 0.1), (0.55, -0.3, 0.6, 0.2), (-0.5, 0.3, 0.35, 0.3)):
        box('leg', (x, y, h / 2 - 0.02), (0.07, 0.07, h), M['rwood'], rot=(r, 0.1, 0), bevel=0.01)
    box('legf', (0.6, 0.55, 0.035), (0.07, 0.5, 0.07), M['rwood'], rot=(0, 0, 0.6), bevel=0.01)
    # silla caída
    box('seat', (0.75, -0.65, 0.2), (0.42, 0.42, 0.05), M['wood'], rot=(1.2, 0, 0.5), bevel=0.01)
    box('back', (0.6, -0.4, 0.25), (0.42, 0.05, 0.5), M['wood'], rot=(1.2, 0, 0.5), bevel=0.01)
    for k in range(6): box('spl', (rng.uniform(-0.6, 0.8), rng.uniform(-0.8, 0.6), 0.01), (rng.uniform(0.1, 0.3), 0.03, 0.02), M['rwood'], rot=(0, 0, rng.uniform(0, 3)), bevel=0.005)
    shot('furniture', 160, 120, 80, 72)

def build_bones():
    M = scene(); rng = random.Random(4)
    for k in range(14):
        ln = rng.uniform(0.18, 0.42); x, y = rng.uniform(-0.45, 0.45), rng.uniform(-0.45, 0.45)
        o = prim('cyl', 'b', (x, y, 0.03 + k * 0.004), (0.022, 0.022, ln), M['bone'], rot=(math.pi / 2, 0, rng.uniform(0, 3.14)), seg=8)
        rz = o.rotation_euler.z
        for e in (-1, 1):
            prim('sphere', 'e', (x + math.sin(rz) * e * ln / 2 * -1, y + math.cos(rz) * e * ln / 2, 0.03 + k * 0.004), (0.035, 0.035, 0.03), M['bone'])
    for (x, y, r) in ((0.1, 0.05, 0.4), (-0.25, 0.25, 1.2), (0.3, -0.25, 2.5)):
        prim('sphere', 'sk', (x, y, 0.09), (0.095, 0.11, 0.09), M['bone'], rot=(0.2, 0, r))
        for s in (-1, 1): prim('sphere', 'ey', (x + math.cos(r + math.pi / 2) * 0.09 + math.cos(r) * s * 0.035, y + math.sin(r + math.pi / 2) * 0.09 + math.sin(r) * s * 0.035, 0.1), (0.025, 0.025, 0.022), M['void'])
    shot('bones', 128, 96, 64, 60)

def build_candelabrum():
    M = scene()
    lathe('base', [(0.0, 0.0), (0.2, 0.0), (0.18, 0.05), (0.06, 0.12), (0.03, 0.2)], M['iron'])
    prim('cyl', 'stem', (0, 0, 0.8), (0.022, 0.022, 1.25), M['iron'], seg=10)
    fl = bl.simple_mat('fl', (1, 0.6, 0.2), emit=(1, 0.55, 0.15), estr=40)
    for k, a in enumerate((0, 2.1, 4.2)):
        x, y = math.cos(a) * 0.2, math.sin(a) * 0.2
        prim('cyl', 'arm', (x / 2, y / 2, 1.35), (0.012, 0.012, 0.22), M['iron'], rot=(0, math.pi / 2, a), seg=8)
        prim('cyl', 'cup', (x, y, 1.38), (0.05, 0.05, 0.03), M['iron'], seg=12)
        prim('cyl', 'cnd', (x, y, 1.47), (0.03, 0.03, 0.16), M['wax'], seg=12)
        prim('sphere', 'f', (x, y, 1.58), (0.016, 0.016, 0.04), fl)
    shot('candelabrum', 64, 140, 32, 120, {'flame': [32, 120 - 64]})

if want('portal'): build_portals()
if want('stairs'): build_stairs()
if want('sarc'): build_sarcophagus()
if want('altar'): build_altar()
if want('urns'): build_urns()
if want('furn'): build_furniture()
if want('bones'): build_bones()
if want('cand'): build_candelabrum()
json.dump(man, open(MP, 'w'), indent=1)
print('OK', sorted(man['props']))
