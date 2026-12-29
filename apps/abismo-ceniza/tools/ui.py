# Interfaz pre-renderizada: panel de hierro, frascos de vida/maná, ranuras, botones, marco de ventana e iconos.
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
from bl import box, prim, reset
import bpy
from mathutils import Euler, Vector
PPM = 100.0
man = {'icons': {}}
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def want(k): return not ONLY or k in ONLY

def front(w, h, cx=0.0, cz=0.0, persp=False):
    sc = bpy.context.scene
    sc.render.resolution_x = w; sc.render.resolution_y = h
    cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = w / PPM; cam.data.sensor_fit = 'HORIZONTAL'
    cam.rotation_euler = Euler((math.radians(90), 0, 0)); cam.location = (cx, -20, cz)

def ulights(key=3.0):
    sc = bpy.context.scene
    def sun(rot, e, col):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = math.radians(10)
        o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = Euler([math.radians(a) for a in rot])
    sun((60, 0, -35), key, (1, 0.9, 0.78))      # desde arriba-izquierda, delante
    sun((100, 0, 40), 0.7, (0.6, 0.65, 0.8))
    sun((30, 0, 180), 1.2, (1, 0.8, 0.6))       # contraluz

def M():
    return {
        'iron': bl.metal_mat('iron', (0.16, 0.15, 0.14), rough=0.55, rust=0.35, scratch=1.6),
        'ironb': bl.metal_mat('ironb', (0.28, 0.27, 0.26), rough=0.4, rust=0.15, scratch=1.2),
        'bronze': bl.metal_mat('bronze', (0.55, 0.36, 0.16), rough=0.35, rust=0.2, scratch=1.2),
        'gold': bl.metal_mat('gold', (0.85, 0.62, 0.25), rough=0.25),
        'leather': bl.simple_mat('leather', (0.07, 0.045, 0.03), rough=0.7, bump=0.6, bscale=70, noise_col=0.45),
        'void': bl.simple_mat('void', (0.01, 0.009, 0.008), rough=0.9, bump=0.4),
        'glass': glass(), 'stone': bl.stone_mat('st', base=(0.13, 0.12, 0.11), var=0.3, scale=8),
    }

def glass(tint=(0.9, 0.95, 1.0)):
    m = bpy.data.materials.new('glass'); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*tint, 1); bs.inputs['Roughness'].default_value = 0.05
    bs.inputs['Alpha'].default_value = 0.16; bs.inputs['Coat Weight'].default_value = 1.0; bs.inputs['Specular IOR Level'].default_value = 1.0
    return m

def liquid(col):
    m = bpy.data.materials.new('liq'); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*col, 1); bs.inputs['Roughness'].default_value = 0.15
    bs.inputs['Emission Color'].default_value = (*col, 1); bs.inputs['Emission Strength'].default_value = 0.6
    bs.inputs['Coat Weight'].default_value = 0.8
    return m

def rivet(x, z, mat, r=0.045, y=-0.07):
    o = prim('sphere', 'riv', (x, y, z), (r, r * 0.7, r), mat, seg=12, rings=8)
    return o

def render(path, store=None):
    full = os.path.join(bl.OUT, path); bpy.context.scene.render.filepath = full; bpy.ops.render.render(write_still=True); return path

# ---------- panel inferior: tramo central repetible ----------
def blind_arch(cx, cz, w, h, mat, y=-0.06, th=0.035):
    """Arco apuntado en relieve (arquería ciega): dos jambas y dos arcos."""
    r = w * 0.8; c = -w / 2 + r; a1 = math.acos(-c / r); spring = cz - h / 2 + h * 0.5
    box('j', (cx - w / 2, y, cz - h / 2 + h * 0.25), (th, th, h * 0.5), mat, bevel=0.008)
    box('j', (cx + w / 2, y, cz - h / 2 + h * 0.25), (th, th, h * 0.5), mat, bevel=0.008)
    n = 7
    for side in (-1, 1):
        for i in range(n):
            t0 = math.pi - (math.pi - a1) * i / n; t1 = math.pi - (math.pi - a1) * (i + 1) / n
            x0, z0 = c + r * math.cos(t0), r * math.sin(t0) * (h * 0.5 / r) * 1.0
            x1, z1 = c + r * math.cos(t1), r * math.sin(t1) * (h * 0.5 / r) * 1.0
            mx, mz = (x0 + x1) / 2 * side, (z0 + z1) / 2; ln = math.hypot(x1 - x0, z1 - z0) + 0.01
            ang = math.atan2(z1 - z0, (x1 - x0) * side)
            box('ar', (cx + mx, y, spring + mz), (ln, th, th), mat, rot=(0, -ang, 0), bevel=0.008)

def build_panel():
    reset(64); ulights(); m = M(); rng = random.Random(3)
    W = 5.12
    m['forge'] = bl.metal_mat('forge', (0.11, 0.105, 0.1), rough=0.6, rust=0.18, scratch=2.2)
    for ox in (-W, 0, W):  # copias a los lados para que el borde coincida al repetir
        box('plate', (ox, 0, 0), (W, 0.1, 1.3), m['forge'], bevel=0.0)
        o = prim('cyl', 'rail', (ox, -0.08, 0.6), (0.075, 0.075, W), m['ironb'], rot=(0, math.pi / 2, 0), seg=16)
        o = prim('cyl', 'rail2', (ox, -0.08, -0.6), (0.06, 0.06, W), m['ironb'], rot=(0, math.pi / 2, 0), seg=16)
        box('lip', (ox, -0.1, 0.68), (W, 0.06, 0.05), m['iron'], bevel=0.01)
        box('recess', (ox, -0.045, -0.02), (W, 0.02, 0.92), m['void'], bevel=0.0)
        for k in range(8):   # arquería ciega en relieve, un arco cada 64 px
            x = ox - W / 2 + (k + 0.5) * W / 8
            blind_arch(x, -0.02, 0.46, 0.8, m['iron'])
            box('col', (x - W / 16, -0.07, -0.02), (0.07, 0.05, 0.9), m['ironb'], bevel=0.012)
            rivet(x - W / 16, 0.5, m['ironb'], r=0.04); rivet(x - W / 16, -0.5, m['ironb'], r=0.04)
            prim('sphere', 'boss', (x, -0.07, 0.25), (0.035, 0.03, 0.035), m['bronze'])
    front(512, 140, 0, 0); render('ui/panel_mid.png')
    man['panel_mid'] = 'ui/panel_mid.png'

def build_panel_center():
    """Placa central: marco de bronce con tracería para el cinturón y el medallón."""
    reset(64); ulights(); m = M()
    m['forge'] = bl.metal_mat('forge', (0.11, 0.105, 0.1), rough=0.6, rust=0.18, scratch=2.2)
    W, Hh = 5.0, 1.36
    box('back', (0, 0.02, 0), (W, 0.08, Hh), m['forge'], bevel=0.02)
    box('fr_t', (0, -0.06, Hh / 2 - 0.06), (W, 0.1, 0.1), m['bronze'], bevel=0.025)
    box('fr_b', (0, -0.06, -Hh / 2 + 0.06), (W, 0.1, 0.1), m['bronze'], bevel=0.025)
    for sx in (-1, 1):
        box('fr_s', (sx * (W / 2 - 0.06), -0.06, 0), (0.1, 0.1, Hh), m['bronze'], bevel=0.025)
        # volutas en las esquinas
        for sz in (-1, 1):
            o = prim('torus', 'vol', (sx * (W / 2 - 0.3), -0.08, sz * (Hh / 2 - 0.26)), (0.14, 0.14, 0.14), m['bronze'], minor=0.22, rot=(math.pi / 2, 0, 0), seg=24)
            prim('sphere', 'g', (sx * (W / 2 - 0.3), -0.1, sz * (Hh / 2 - 0.26)), (0.06, 0.05, 0.06), m['gold'])
        prim('cone', 'fin', (sx * (W / 2 + 0.05), -0.04, 0), (0.12, 0.05, 0.4), m['ironb'], rot=(0, sx * math.pi / 2, 0), seg=4)
    box('tray', (0, -0.03, 0.06), (W - 0.9, 0.04, 0.84), m['void'], bevel=0.02)
    box('tray_l', (0, -0.08, 0.06 + 0.44), (W - 0.86, 0.05, 0.04), m['iron'], bevel=0.01)
    box('tray_l2', (0, -0.08, 0.06 - 0.44), (W - 0.86, 0.05, 0.04), m['iron'], bevel=0.01)
    for k in range(9):
        x = -W / 2 + 0.7 + k * (W - 1.4) / 8
        rivet(x, Hh / 2 - 0.06, m['gold'], r=0.03, y=-0.12); rivet(x, -Hh / 2 + 0.06, m['gold'], r=0.03, y=-0.12)
    front(520, 144, 0, 0); render('ui/panel_center.png')
    man['panel_center'] = 'ui/panel_center.png'

# ---------- jaulas y frascos ----------
def vial_geo(m, liqmat=None, cage=True, glassv=True):
    if glassv:
        g = prim('cyl', 'tube', (0, 0, 0), (0.33, 0.33, 1.15), m['glass'], seg=32)
        prim('sphere', 'bot', (0, 0, -0.575), (0.33, 0.33, 0.2), m['glass'], seg=32)
        prim('cyl', 'neck', (0, 0, 0.66), (0.17, 0.17, 0.2), m['glass'], seg=24)
    if liqmat:
        prim('cyl', 'liq', (0, 0, -0.04), (0.3, 0.3, 1.07), liqmat, seg=32)
        prim('sphere', 'liqb', (0, 0, -0.575), (0.3, 0.3, 0.18), liqmat, seg=32)
    if cage:
        for k in range(8):
            a = k / 8 * math.tau
            if math.sin(a) > 0.2: continue   # sólo los barrotes delanteros y laterales
            prim('cyl', 'bar', (math.cos(a) * 0.37, math.sin(a) * 0.37, 0.05), (0.025, 0.025, 1.45), m['iron'], seg=8)
        for z in (-0.6, 0.0, 0.62):
            t = prim('torus', 'hoop', (0, 0, z), (0.38, 0.38, 0.38), m['ironb'], minor=0.08, seg=32)
        prim('cyl', 'capt', (0, 0, 0.82), (0.26, 0.26, 0.12), m['ironb'], seg=24)
        prim('cone', 'spike', (0, 0, 0.98), (0.12, 0.12, 0.25), m['ironb'], seg=12, r1=1, r2=0)
        prim('cyl', 'capb', (0, 0, -0.84), (0.3, 0.3, 0.12), m['ironb'], seg=24)
        prim('cone', 'foot', (0, 0, -0.98), (0.2, 0.2, 0.2), m['ironb'], seg=12, r1=0, r2=1)

def build_vials():
    for name, lm, gl, cg in (('vial_glass', None, True, False), ('vial_cage', None, False, True), ('vial_red', (0.55, 0.02, 0.02), False, False), ('vial_blue', (0.03, 0.08, 0.6), False, False), ('vial_green', (0.15, 0.45, 0.05), False, False)):
        reset(64); ulights(); m = M()
        vial_geo(m, liquid(lm) if lm else None, cage=cg, glassv=gl)
        front(100, 230, 0, 0); render(f'ui/{name}.png'); man[name] = f'ui/{name}.png'
    # alojamiento de hierro tras el frasco
    reset(48); ulights(); m = M()
    o = prim('cyl', 'housing', (0, 0.25, 0), (0.85, 0.85, 0.1), m['iron'], rot=(math.pi / 2, 0, 0), seg=48)
    for k in range(12):
        a = k / 12 * math.tau; rivet(math.cos(a) * 0.74, math.sin(a) * 0.74 * 1.0, m['ironb'], y=0.17)
    t = prim('torus', 'ring', (0, 0.16, 0), (0.85, 0.85, 0.85), m['ironb'], rot=(math.pi / 2, 0, 0), minor=0.07, seg=48)
    box('back', (0, 0.22, 0), (0.62, 0.05, 1.5), m['void'], bevel=0.05)
    for sx in (-1, 1):
        box('wing', (sx * 1.0, 0.25, -0.3), (0.5, 0.08, 0.5), m['iron'], rot=(0, sx * 0.4, 0), bevel=0.04)
    front(220, 220, 0, 0); render('ui/vial_house.png'); man['vial_house'] = 'ui/vial_house.png'

# ---------- medallón de hechizo, ranura, botón, marco ----------
def build_bits():
    reset(48); ulights(); m = M()
    prim('torus', 'r', (0, 0, 0), (0.42, 0.42, 0.42), m['bronze'], rot=(math.pi / 2, 0, 0), minor=0.17, seg=48)
    for k in range(8):
        a = k / 8 * math.tau; rivet(math.cos(a) * 0.42, math.sin(a) * 0.42, m['gold'], r=0.03, y=-0.07)
    front(100, 100); render('ui/medal.png'); man['medal'] = 'ui/medal.png'
    reset(48); ulights(); m = M()
    box('outer', (0, 0, 0), (0.6, 0.1, 0.6), m['iron'], bevel=0.04)
    box('inner', (0, -0.03, 0), (0.48, 0.1, 0.48), m['void'], bevel=0.02)
    for x, z in ((-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25)): rivet(x, z, m['ironb'], r=0.025)
    front(60, 60); render('ui/slot.png'); man['slot'] = 'ui/slot.png'
    reset(48); ulights(); m = M()
    box('btn', (0, 0, 0), (1.6, 0.12, 0.44), m['bronze'], bevel=0.05)
    box('face', (0, -0.04, 0), (1.42, 0.08, 0.3), m['leather'], bevel=0.03)
    for x, z in ((-0.72, 0), (0.72, 0)): rivet(x, z, m['gold'], r=0.035)
    front(160, 46); render('ui/button.png'); man['button'] = 'ui/button.png'
    # marco de ventana (9 piezas): hierro ornamentado con cuero dentro
    reset(48); ulights(); m = M()
    S = 2.4
    box('leather', (0, 0.05, 0), (S - 0.2, 0.04, S - 0.2), m['leather'], bevel=0)
    for side in range(4):
        rot = (0, side * math.pi / 2, 0)
        o = box('bar', (0, 0, S / 2 - 0.12), (S - 0.1, 0.12, 0.18), m['iron'], bevel=0.04); o.rotation_euler = Euler(rot)
        o.location = Vector((0, 0, S / 2 - 0.12)); o.location.rotate(Euler(rot))
        o2 = prim('cyl', 'bead', (0, 0, 0), (0.04, 0.04, S - 0.5), m['ironb'], rot=(0, math.pi / 2, 0), seg=10)
        o2.location = Vector((0, -0.07, S / 2 - 0.12)); o2.location.rotate(Euler(rot)); o2.rotation_euler = Euler((0, math.pi / 2 + side * math.pi / 2, 0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            c = prim('sphere', 'boss', (sx * (S / 2 - 0.16), -0.05, sz * (S / 2 - 0.16)), (0.17, 0.1, 0.17), m['bronze'], seg=20)
            for k in range(4):
                a = k * math.pi / 2 + math.pi / 4
                prim('cone', 'sp', (sx * (S / 2 - 0.16) + math.cos(a) * 0.2, -0.04, sz * (S / 2 - 0.16) + math.sin(a) * 0.2), (0.05, 0.05, 0.12), m['ironb'], rot=(0, -a + math.pi / 2, 0), r1=1, r2=0, seg=8)
    front(240, 240); render('ui/frame.png'); man['frame'] = 'ui/frame.png'

# ---------- iconos de objetos ----------
def icon_cam(w=64):
    sc = bpy.context.scene; sc.render.resolution_x = sc.render.resolution_y = w
    cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.15
    cam.rotation_euler = Euler((math.radians(70), 0, math.radians(25))); d = Vector((0, 0, -1)); d.rotate(cam.rotation_euler)
    cam.location = -d * 10

def build_icons():
    def one(key, fn):
        reset(48); ulights(3.4); m = M(); fn(m); icon_cam(64)
        man['icons'][key] = render(f'ui/icon_{key}.png')
    st = lambda m: bl.metal_mat('steel', (0.6, 0.6, 0.62), rough=0.28)
    def sword(m, long=False):
        s = st(m); L = 0.9 if long else 0.7
        g = bpy.data.objects.new('g', None); bpy.context.scene.collection.objects.link(g)
        b = box('blade', (0, 0, 0.1), (0.07, 0.015, L), s, bevel=0.005); b.parent = g
        box('guard', (0, 0, -L / 2 + 0.08), (0.26, 0.04, 0.04), m['bronze'], bevel=0.01).parent = g
        box('grip', (0, 0, -L / 2 - 0.02), (0.04, 0.04, 0.16), m['leather'], bevel=0.01).parent = g
        o = prim('sphere', 'pom', (0, 0, -L / 2 - 0.12), (0.035, 0.035, 0.035), m['bronze']); o.parent = g
        g.rotation_euler = Euler((0, math.radians(-40), 0))
    def axe(m):
        g = bpy.data.objects.new('g', None); bpy.context.scene.collection.objects.link(g)
        prim('cyl', 'h', (0, 0, 0), (0.04, 0.04, 0.95), bl.simple_mat('w', (0.12, 0.07, 0.035), rough=0.7, noise_col=0.4), seg=10).parent = g
        prim('cyl', 'wr', (0, 0, -0.25), (0.048, 0.048, 0.2), m['leather'], seg=10).parent = g
        v = [(-0.06, 0, 0.12), (0.12, 0, 0.13), (0.42, 0, 0.3), (0.48, 0, 0.05), (0.44, 0, -0.25), (0.14, 0, -0.08), (-0.06, 0, -0.08)]
        me = bpy.data.meshes.new('a'); me.from_pydata(v, [], [(0, 1, 2, 3, 4)]); me.update()
        o = bpy.data.objects.new('a', me); bpy.context.scene.collection.objects.link(o); me.materials.append(st(m))
        o.modifiers.new('so', 'SOLIDIFY').thickness = 0.05; o.modifiers.new('bv', 'BEVEL').width = 0.012
        o.parent = g; o.location = (0.0, 0.03, 0.3); g.rotation_euler = Euler((0, math.radians(-35), 0))
    def mace(m):
        g = bpy.data.objects.new('g', None); bpy.context.scene.collection.objects.link(g)
        prim('cyl', 'h', (0, 0, -0.1), (0.03, 0.03, 0.7), m['leather'], seg=10).parent = g
        prim('sphere', 'hd', (0, 0, 0.3), (0.13, 0.13, 0.15), st(m)).parent = g
        for k in range(6):
            a = k / 6 * math.tau; prim('cone', 'f', (math.cos(a) * 0.13, math.sin(a) * 0.13, 0.3), (0.05, 0.05, 0.08), st(m), rot=(0, math.pi / 2, a), r1=1, r2=0, seg=4).parent = g
        g.rotation_euler = Euler((0, math.radians(-40), 0))
    def bow(m):
        w = bl.simple_mat('w', (0.2, 0.11, 0.05), rough=0.5, noise_col=0.4)
        t = prim('torus', 'b', (0, 0, 0), (0.45, 0.45, 0.45), w, minor=0.05, seg=40, rot=(math.pi / 2, 0, 0))
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
        for v in t.data.vertices: v.select = v.co.x < -0.2
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='VERT'); bpy.ops.object.mode_set(mode='OBJECT')
        prim('cyl', 's', (-0.2, 0, 0), (0.006, 0.006, 0.82), bl.simple_mat('s', (0.7, 0.65, 0.55)), seg=6)
    def staff(m):
        prim('cyl', 'h', (0, 0, -0.05), (0.03, 0.03, 0.95), bl.simple_mat('w', (0.14, 0.08, 0.04), rough=0.7, noise_col=0.4), seg=10, rot=(0, math.radians(-30), 0))
        o = prim('sphere', 'gem', (0.24, 0, 0.38), (0.09, 0.09, 0.09), bl.simple_mat('g', (0.2, 0.4, 1), rough=0.1, emit=(0.3, 0.5, 1), estr=4))
    def armor(m):
        prim('sphere', 'c', (0, 0, 0.05), (0.32, 0.18, 0.38), m['ironb'])
        for sx in (-1, 1): prim('sphere', 'p', (sx * 0.3, 0, 0.3), (0.14, 0.14, 0.1), m['ironb'])
        box('belt', (0, -0.16, -0.25), (0.5, 0.05, 0.08), m['leather'], bevel=0.02)
    def helm(m):
        prim('sphere', 'h', (0, 0, 0.05), (0.3, 0.3, 0.3), m['ironb'])
        prim('cyl', 'brim', (0, 0, -0.08), (0.32, 0.32, 0.05), m['ironb'], seg=24)
        box('nas', (0, -0.3, -0.12), (0.05, 0.04, 0.22), m['ironb'], bevel=0.01)
    def shield(m):
        prim('cyl', 'd', (0, 0, 0), (0.42, 0.42, 0.06), bl.simple_mat('p', (0.18, 0.03, 0.02), rough=0.6, noise_col=0.4), rot=(math.pi / 2.4, 0, 0), seg=32)
        prim('torus', 'r', (0, 0, 0), (0.42, 0.42, 0.42), m['ironb'], minor=0.08, rot=(math.pi / 2.4, 0, 0), seg=32)
        prim('sphere', 'b', (0, -0.04, 0), (0.1, 0.06, 0.1), m['bronze'], rot=(math.pi / 2.4 - math.pi / 2, 0, 0))
    def ring(m):
        prim('torus', 'r', (0, 0, 0), (0.25, 0.25, 0.25), m['gold'], minor=0.22, rot=(math.pi / 3, 0, 0), seg=32)
        prim('sphere', 'g', (0, -0.06, 0.25), (0.09, 0.09, 0.09), bl.simple_mat('g', (0.6, 0.02, 0.05), rough=0.05, emit=(0.6, 0, 0), estr=1))
    def amulet(m):
        prim('torus', 'ch', (0, 0, 0.2), (0.3, 0.3, 0.3), m['gold'], minor=0.04, rot=(math.pi / 2.5, 0, 0), seg=40)
        prim('sphere', 'p', (0, -0.05, -0.15), (0.14, 0.06, 0.16), m['gold'])
        prim('sphere', 'g', (0, -0.1, -0.15), (0.08, 0.04, 0.09), bl.simple_mat('g', (0.1, 0.5, 0.3), rough=0.05, emit=(0.1, 0.5, 0.3), estr=1.5))
    def potion(col):
        def f(m):
            prim('sphere', 'b', (0, 0, -0.1), (0.28, 0.28, 0.28), glass())
            prim('sphere', 'l', (0, 0, -0.13), (0.25, 0.25, 0.22), liquid(col))
            prim('cyl', 'n', (0, 0, 0.25), (0.08, 0.08, 0.22), glass(), seg=16)
            prim('cyl', 'c', (0, 0, 0.4), (0.09, 0.09, 0.08), bl.simple_mat('cork', (0.25, 0.15, 0.08), rough=0.9, bump=0.5), seg=16)
        return f
    def scroll(m):
        p = bl.simple_mat('par', (0.55, 0.45, 0.3), rough=0.85, bump=0.3, noise_col=0.3)
        prim('cyl', 's', (0, 0, 0), (0.15, 0.15, 0.75), p, rot=(0, math.pi / 2, 0.4), seg=24)
        prim('torus', 't', (0, 0, 0), (0.16, 0.16, 0.16), bl.simple_mat('rib', (0.4, 0.03, 0.02), rough=0.6), minor=0.2, rot=(0, math.pi / 2, 0.4))
    def tome(m):
        box('cov', (0, 0, 0), (0.55, 0.14, 0.7), bl.simple_mat('cov', (0.2, 0.05, 0.03), rough=0.6, bump=0.5, noise_col=0.4), bevel=0.03, rot=(0.2, 0, 0.3))
        box('pg', (0.02, 0, 0), (0.5, 0.11, 0.66), bl.simple_mat('pg', (0.6, 0.52, 0.38), rough=0.9), bevel=0.01, rot=(0.2, 0, 0.3))
        prim('sphere', 'gem', (0, -0.08, 0.02), (0.07, 0.03, 0.07), m['gold'], rot=(0.2, 0, 0.3))
    def gold(m):
        rng = random.Random(4)
        for k in range(14):
            prim('cyl', 'c', (rng.gauss(0, 0.18), rng.gauss(0, 0.18), rng.uniform(-0.1, 0.1)), (0.09, 0.09, 0.025), m['gold'], rot=(rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), 0), seg=20)
    for k, f in (('blade', lambda m: sword(m)), ('blade2', lambda m: sword(m, True)), ('axe', axe), ('mace', mace), ('bow', bow), ('staff', staff),
                 ('armor', armor), ('helm', helm), ('shield', shield), ('ring', ring), ('amulet', amulet),
                 ('potion_life', potion((0.6, 0.02, 0.02))), ('potion_mana', potion((0.03, 0.1, 0.7))), ('potion_full', potion((0.6, 0.45, 0.05))),
                 ('scroll', scroll), ('tome', tome), ('gold', gold)):
        one(k, f)

mp = os.path.join(bl.OUT, 'ui.json')
if os.path.exists(mp):
    old = json.load(open(mp)); old.update({k: v for k, v in man.items() if k != 'icons'}); man = {**old, 'icons': old.get('icons', {})}
def build_plaque():
    """Cartela de bronce para los títulos de las ventanas y filete ornamental."""
    reset(64); ulights(); m = M()
    pts = [(-1.7, 0.2), (-1.55, 0.3), (1.55, 0.3), (1.7, 0.2), (1.82, 0), (1.7, -0.2), (1.55, -0.3), (-1.55, -0.3), (-1.7, -0.2), (-1.82, 0)]
    import bmesh
    def plate(name, pts, th, y, mat, bev):
        me = bpy.data.meshes.new(name); me.from_pydata([(x, 0, z) for x, z in pts], [], [tuple(range(len(pts)))]); me.update()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat); o.location.y = y
        so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = th; bv = o.modifiers.new('b', 'BEVEL'); bv.width = bev; bv.segments = 3
        return o
    plate('pl', pts, 0.08, 0, m['bronze'], 0.025)
    plate('in', [(x * 0.94, z * 0.78) for x, z in pts], 0.04, -0.05, m['iron'], 0.012)
    for sx in (-1, 1):
        prim('sphere', 'g', (sx * 1.66, -0.1, 0), (0.06, 0.05, 0.06), m['gold'])
        o = prim('torus', 'v', (sx * 1.66, -0.08, 0), (0.1, 0.1, 0.1), m['bronze'], minor=0.25, rot=(math.pi / 2, 0, 0), seg=20)
    front(380, 70, 0, 0); render('ui/plaque.png'); man['plaque'] = 'ui/plaque.png'
    # filete: varilla de hierro con rombo central y remates
    reset(48); ulights(); m = M()
    prim('cyl', 'rod', (0, 0, 0), (0.025, 0.025, 3.6), m['ironb'], rot=(0, math.pi / 2, 0), seg=12)
    box('dia', (0, -0.02, 0), (0.12, 0.05, 0.12), m['bronze'], rot=(0, math.pi / 4, 0), bevel=0.015)
    for sx in (-1, 1):
        box('d2', (sx * 0.3, -0.02, 0), (0.06, 0.04, 0.06), m['bronze'], rot=(0, math.pi / 4, 0), bevel=0.01)
        prim('sphere', 'e', (sx * 1.82, -0.02, 0), (0.05, 0.04, 0.05), m['bronze'])
    front(400, 22, 0, 0); render('ui/divider.png'); man['divider'] = 'ui/divider.png'

def build_spells():
    """Iconos de hechizo: pequeños objetos 3D iluminados sobre fondo oscuro, para el medallón."""
    man.setdefault('spells', {})
    def em(col, k=6): return bl.simple_mat('e', tuple(c * 0.5 for c in col), emit=col, estr=k * 0.2)
    def one(key, fn):
        reset(48); ulights(2.4); m = M()
        bpy.context.scene.view_settings.view_transform = 'Standard'
        fn(m)
        front(96, 96, 0, 0); render(f'ui/spell_{key}.png'); man['spells'][key] = f'ui/spell_{key}.png'
    def brasa(m):
        o = prim('sphere', 'f', (0, 0, 0), (0.28, 0.28, 0.28), em((1, 0.45, 0.08), 4), seg=24, rings=16)
        tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = 0.12; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = 0.12
        sub = o.modifiers.new('s', 'SUBSURF'); sub.levels = sub.render_levels = 2; o.modifiers.move(1, 0)
        prim('sphere', 'c', (0, -0.05, 0), (0.17, 0.17, 0.17), em((1, 0.85, 0.4), 10))
        for k in range(5):
            a = k * 1.3; prim('sphere', 's', (math.cos(a) * 0.36, -0.05, math.sin(a) * 0.36), (0.03, 0.03, 0.03), em((1, 0.5, 0.1), 6))
    def cadena(m):
        pts = [(-0.3, 0.38), (0.05, 0.1), (-0.08, 0.05), (0.22, -0.2), (0.08, -0.22), (0.3, -0.42)]
        for i in range(len(pts) - 1):
            (x0, z0), (x1, z1) = pts[i], pts[i + 1]
            box('b', ((x0 + x1) / 2, 0, (z0 + z1) / 2), (math.hypot(x1 - x0, z1 - z0) + 0.04, 0.05, 0.07), em((0.6, 0.85, 1), 8), rot=(0, -math.atan2(z1 - z0, x1 - x0), 0), bevel=0.02)
    def escarcha(m):
        ice = bl.simple_mat('ice', (0.6, 0.85, 1.0), rough=0.1, emit=(0.4, 0.7, 1), estr=1.5, coat=1)
        for k in range(6):
            a = k * math.pi / 3
            o = prim('cone', 'sp', (math.cos(a) * 0.2, 0, math.sin(a) * 0.2), (0.07, 0.07, 0.4), ice, rot=(0, math.pi / 2 - a, 0), r1=1, r2=0, seg=6)
        prim('sphere', 'c', (0, 0, 0), (0.1, 0.1, 0.1), ice, seg=8, rings=6)
    def sanar(m):
        g = em((1, 0.82, 0.35), 3)
        box('v', (0, 0, -0.04), (0.11, 0.08, 0.62), g, bevel=0.03); box('h', (0, 0, 0.12), (0.46, 0.08, 0.11), g, bevel=0.03)
        prim('torus', 't', (0, 0, 0.32), (0.13, 0.13, 0.16), g, minor=0.3, rot=(math.pi / 2, 0, 0))
    def paso(m):
        v = em((0.65, 0.4, 1), 5)
        for k in range(26):
            t = k / 25; a = t * 4 * math.pi; r = 0.05 + 0.33 * t
            prim('sphere', 's', (math.cos(a) * r, 0, math.sin(a) * r), (0.035 + 0.03 * t, 0.035, 0.035 + 0.03 * t), v, seg=10, rings=6)
    def sismico(m):
        prim('cyl', 'disk', (0, 0.05, 0), (0.42, 0.42, 0.06), m['stone'], rot=(math.pi / 2, 0, 0), seg=32)
        lava = em((1, 0.4, 0.05), 8)
        rng = random.Random(2)
        for k in range(7):
            a = k / 7 * math.tau + rng.uniform(-.2, .2); x, z = 0, 0
            for j in range(3):
                l = 0.13; a2 = a + rng.uniform(-.4, .4); nx, nz = x + math.cos(a2) * l, z + math.sin(a2) * l
                box('cr', ((x + nx) / 2, 0.0, (z + nz) / 2), (l + 0.02, 0.02, 0.025), lava, rot=(0, -a2, 0), bevel=0)
                x, z = nx, nz
        prim('sphere', 'c', (0, 0, 0), (0.07, 0.03, 0.07), em((1, 0.7, 0.3), 10))
    def lluvia(m):
        wood = bl.simple_mat('w', (0.2, 0.12, 0.06), rough=0.6); st = bl.metal_mat('s', (0.6, 0.6, 0.62), rough=0.3)
        for a in (-0.5, 0, 0.5):
            g = bpy.data.objects.new('g', None); bpy.context.scene.collection.objects.link(g)
            prim('cyl', 'sh', (0, 0, 0), (0.016, 0.016, 0.7), wood, seg=8).parent = g
            prim('cone', 'hd', (0, 0, 0.39), (0.045, 0.015, 0.1), st, seg=4).parent = g
            for k in (-1, 1): box('fl', (k * 0.03, 0, -0.3), (0.05, 0.005, 0.12), bl.simple_mat('f', (0.6, 0.55, 0.45)), bevel=0).parent = g
            g.rotation_euler = (0, a, 0); g.location = (math.sin(a) * 0.05, 0, 0)
    def veneno(m):
        bone = bl.simple_mat('b', (0.55, 0.62, 0.4), rough=0.5, emit=(0.3, 0.7, 0.1), estr=0.6)
        prim('sphere', 'sk', (0, 0, 0.05), (0.24, 0.2, 0.24), bone)
        box('jaw', (0, 0, -0.17), (0.2, 0.15, 0.1), bone, bevel=0.03)
        for x in (-0.09, 0.09): prim('sphere', 'e', (x, -0.17, 0.04), (0.06, 0.04, 0.06), em((0.5, 1, 0.2), 8))
        for k in range(6):
            a = k * 1.05; prim('sphere', 'c', (math.cos(a) * 0.36, 0.1, math.sin(a) * 0.3), (0.09, 0.05, 0.09), em((0.3, 0.7, 0.1), 2))
    for k, f in (('brasa', brasa), ('cadena', cadena), ('escarcha', escarcha), ('sanar', sanar), ('paso', paso), ('sismico', sismico), ('lluvia', lluvia), ('veneno', veneno)):
        one(k, f)

if want('spells'): build_spells()
if want('plaque'): build_plaque()
if want('panel'): build_panel()
if want('center'): build_panel_center()
if want('vials'): build_vials()
if want('bits'): build_bits()
if want('icons'): build_icons()
json.dump(man, open(mp, 'w'), indent=1); print('UI OK', list(man), len(man['icons']))
