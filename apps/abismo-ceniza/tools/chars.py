# Personajes articulados 3D -> hojas de sprites (8 direcciones x animaciones).
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
from bl import prim, box, frame, reset
import bpy
from mathutils import Euler

FW, FH, AX, AY = 112, 128, 56, 104
ANIMS = [('idle', 4), ('walk', 8), ('attack', 8), ('hit', 3), ('death', 8)]
TMP = '/tmp/abismo_frames'

def empty(name, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    o.location = loc; o.rotation_mode = 'XYZ'; return o

def attach(o, parent, loc=(0, 0, 0), rot=(0, 0, 0)):
    o.parent = parent; o.location = loc; o.rotation_euler = Euler(rot); return o

def limb(name, parent, length, r1, r2, mat, sub=1):
    o = prim('cone', name, (0, 0, 0), (1, 1, length), mat, r1=r2, r2=r1, seg=14)
    if sub:
        m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1
    return attach(o, parent, (0, 0, -length / 2))

def ball(name, parent, loc, s, mat, rot=(0, 0, 0)):
    return attach(prim('sphere', name, (0, 0, 0), s, mat, seg=18, rings=12), parent, loc, rot)

def rig():
    P = {}
    P['root'] = empty('root')
    P['pelvis'] = empty('pelvis', P['root'], (0, 0, 0.95))
    P['chest'] = empty('chest', P['pelvis'], (0, 0, 0.12))
    P['neck'] = empty('neck', P['chest'], (0, 0, 0.47))
    P['head'] = empty('head', P['neck'], (0, 0, 0.08))
    for s, sx in (('L', -1), ('R', 1)):
        P['sh' + s] = empty('sh' + s, P['chest'], (sx * 0.21, 0, 0.38))
        P['el' + s] = empty('el' + s, P['sh' + s], (0, 0, -0.29))
        P['wr' + s] = empty('wr' + s, P['el' + s], (0, 0, -0.26))
        P['hip' + s] = empty('hip' + s, P['pelvis'], (sx * 0.1, 0, -0.06))
        P['kn' + s] = empty('kn' + s, P['hip' + s], (0, 0, -0.44))
        P['an' + s] = empty('an' + s, P['kn' + s], (0, 0, -0.43))
    return P

# ---------------- Armas ----------------
def sword(parent, M, length=0.85, rust=False):
    s = empty('sword', parent, (0, 0, -0.04)); s.rotation_euler = Euler((-1.57, 0, 0))
    blade = M['rust'] if rust else M['steel']
    box('grip', (0, 0, 0), (0.035, 0.035, 0.17), M['leather'], bevel=0.01).parent = s
    box('guard', (0, 0, 0.1), (0.22, 0.045, 0.035), M['dark'], bevel=0.01).parent = s
    b = box('blade', (0, 0, 0.12 + length / 2), (0.06, 0.012, length), blade, bevel=0.005); b.parent = s
    tip = prim('cone', 'tip', (0, 0, 0), (0.03, 0.006, 0.1), blade, seg=4, r1=1, r2=0); attach(tip, s, (0, 0, 0.12 + length + 0.05), (0, 0, 0.785))
    ball('pom', s, (0, 0, -0.1), (0.03, 0.03, 0.03), M['dark'])
    return s

def axe(parent, M):
    s = empty('axe', parent, (0, 0, -0.04)); s.rotation_euler = Euler((-1.57, 0, 0))
    h = prim('cyl', 'haft', (0, 0, 0), (0.022, 0.022, 0.8), M['wood'], seg=10); attach(h, s, (0, 0, 0.25))
    v = [(0, 0, 0), (0.24, 0, 0.1), (0.28, 0, -0.02), (0.26, 0, -0.16), (0.02, 0, -0.08)]
    me = bpy.data.meshes.new('axeh'); me.from_pydata(v, [], [(0, 1, 2, 3, 4)]); me.update()
    o = bpy.data.objects.new('axeh', me); bpy.context.scene.collection.objects.link(o); me.materials.append(M['rust'])
    so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = 0.03; so.offset = 0
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = 0.006
    attach(o, s, (0.0, 0, 0.62), (0, 0, 0))
    return s

def heater(parent, M, loc, rot, size=1.0, paint=None):
    pts = [(-0.24, 0.3), (0.24, 0.3), (0.24, 0.05), (0.17, -0.18), (0, -0.33), (-0.17, -0.18), (-0.24, 0.05)]
    def slab(name, sc, th, mat, dz):
        v = [(x * sc * size, dz, y * sc * size) for x, y in pts]
        me = bpy.data.meshes.new(name); me.from_pydata(v, [], [tuple(range(len(v)))]); me.update()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
        so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = th; so.offset = 0
        bv = o.modifiers.new('bv', 'BEVEL'); bv.width = 0.012; bv.segments = 2
        return o
    g = empty('shield', parent, loc); g.rotation_euler = Euler(rot)
    slab('rim', 1.0, 0.03, M['dark'], 0).parent = g
    slab('face', 0.9, 0.035, paint or M['paint'], -0.008).parent = g
    ball('boss', g, (0, -0.03, 0.05 * size), (0.05, 0.03, 0.05), M['steel'])
    return g

def round_shield(parent, M, loc, rot):
    g = empty('shield', parent, loc); g.rotation_euler = Euler(rot)
    d = prim('cyl', 'disk', (0, 0, 0), (0.24, 0.24, 0.035), M['wood'], seg=24); attach(d, g, (0, 0, 0), (1.57, 0, 0))
    r = prim('torus', 'rim', (0, 0, 0), (0.24, 0.24, 0.24), M['rust'], minor=0.06); attach(r, g, (0, 0, 0), (1.57, 0, 0))
    ball('boss', g, (0, -0.03, 0), (0.06, 0.04, 0.06), M['rust'])
    for k in range(3): box('plank', (0, -0.02, -0.1 + k * 0.1), (0.42, 0.005, 0.01), M['dark'], bevel=0).parent = g
    return g

# ---------------- Guerrera ----------------
def build_warrior(P):
    M = {
        'mail': bl.metal_mat('mail', (0.2, 0.2, 0.21), rough=0.62, scratch=2.0),
        'plate': bl.metal_mat('plate', (0.3, 0.3, 0.31), rough=0.48, scratch=1.0, rust=0.15),
        'steel': bl.metal_mat('steel', (0.55, 0.55, 0.57), rough=0.3),
        'rust': bl.metal_mat('rust', (0.4, 0.38, 0.36), rough=0.5, rust=0.6),
        'dark': bl.metal_mat('dark', (0.12, 0.1, 0.09), rough=0.45),
        'leather': bl.simple_mat('leather', (0.085, 0.05, 0.03), rough=0.65, bump=0.4, bscale=60, noise_col=0.35),
        'cloth': bl.simple_mat('cloth', (0.2, 0.025, 0.02), rough=0.85, bump=0.3, bscale=30, noise_col=0.3, sheen=0.6),
        'trou': bl.simple_mat('trou', (0.05, 0.045, 0.04), rough=0.9, bump=0.3, noise_col=0.3),
        'skin': bl.simple_mat('skin', (0.45, 0.28, 0.2), rough=0.55),
        'wood': bl.simple_mat('wood', (0.12, 0.07, 0.035), rough=0.7, bump=0.4, noise_col=0.4),
        'paint': bl.simple_mat('paint', (0.16, 0.025, 0.02), rough=0.6, bump=0.5, bscale=20, noise_col=0.45),
        'hair': bl.simple_mat('hair', (0.05, 0.03, 0.018), rough=0.6),
    }
    # pelvis y faldón de malla
    ball('hips', P['pelvis'], (0, 0, 0), (0.17, 0.11, 0.12), M['mail'])
    sk = prim('cone', 'skirt', (0, 0, 0), (1, 1, 0.34), M['mail'], r1=0.23, r2=0.17, seg=18); attach(sk, P['pelvis'], (0, 0, -0.15))
    # torso
    ball('abd', P['chest'], (0, 0, 0.08), (0.16, 0.11, 0.15), M['mail'])
    ball('chest', P['chest'], (0, 0.0, 0.27), (0.2, 0.13, 0.2), M['mail'])
    bp = ball('plate', P['chest'], (0, 0.035, 0.25), (0.19, 0.11, 0.19), M['plate'])
    # sobreveste
    tb = box('tabF', (0, 0.12, 0.0), (0.27, 0.02, 0.72), M['cloth'], bevel=0.01); attach(tb, P['chest'], (0, 0.13, -0.05), (0.06, 0, 0))
    tb2 = box('tabB', (0, 0, 0), (0.29, 0.02, 0.75), M['cloth'], bevel=0.01); attach(tb2, P['chest'], (0, -0.13, -0.05), (-0.05, 0, 0))
    for t in (tb, tb2):
        sd = t.modifiers.new('sub', 'SUBSURF'); sd.levels = sd.render_levels = 2; sd.subdivision_type = 'SIMPLE'
        tx = bpy.data.textures.new('fold', 'STUCCI'); tx.noise_scale = 0.12
        dm = t.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = 0.03
    belt = prim('torus', 'belt', (0, 0, 0), (0.185, 0.13, 0.4), M['leather'], minor=0.12); attach(belt, P['pelvis'], (0, 0, 0.1))
    box('buckle', (0, 0, 0), (0.06, 0.02, 0.05), M['steel'], bevel=0.005).parent = P['pelvis']; P['pelvis'].children[-1].location = (0, 0.135, 0.1)
    # hombreras
    for s, sx in (('L', -1), ('R', 1)):
        pa = prim('sphere', 'paul' + s, (0, 0, 0), (0.115, 0.1, 0.075), M['plate'], seg=18, rings=12); attach(pa, P['sh' + s], (sx * 0.035, 0, 0.0), (0, sx * 0.35, 0))
        sd = pa.modifiers.new('cut', 'SOLIDIFY'); sd.thickness = 0.01
        limb('ua' + s, P['sh' + s], 0.29, 0.058, 0.05, M['mail'])
        ball('elb' + s, P['el' + s], (0, 0, 0), (0.05, 0.05, 0.05), M['plate'])
        limb('fa' + s, P['el' + s], 0.26, 0.05, 0.042, M['leather'])
        limb('brac' + s, P['el' + s], 0.17, 0.058, 0.052, M['plate'], sub=0).location = (0, 0, -0.16)
        ball('hand' + s, P['wr' + s], (0, 0.01, -0.03), (0.042, 0.035, 0.055), M['leather'])
        limb('th' + s, P['hip' + s], 0.44, 0.085, 0.063, M['trou'])
        ball('knee' + s, P['kn' + s], (0, 0.02, 0), (0.06, 0.06, 0.06), M['plate'])
        limb('sh' + s + 'n', P['kn' + s], 0.43, 0.058, 0.046, M['trou'])
        limb('boot' + s, P['kn' + s], 0.28, 0.064, 0.058, M['leather']).location = (0, 0, -0.3)
        box('foot' + s, (0, 0, 0), (0.1, 0.22, 0.07), M['leather'], bevel=0.03).parent = P['an' + s]; P['an' + s].children[-1].location = (0, 0.05, -0.02)
    # cuello y cabeza con yelmo
    limb('neckm', P['neck'], 0.1, 0.055, 0.05, M['mail']).location = (0, 0, 0.02)
    ball('face', P['head'], (0, 0.02, 0.1), (0.085, 0.095, 0.11), M['skin'])
    ball('helm', P['head'], (0, -0.005, 0.15), (0.115, 0.125, 0.11), M['plate'])
    br = prim('cyl', 'brim', (0, 0, 0), (0.12, 0.13, 0.03), M['plate'], seg=20); attach(br, P['head'], (0, 0, 0.1))
    box('nasal', (0, 0, 0), (0.025, 0.02, 0.12), M['plate'], bevel=0.005).parent = P['head']; P['head'].children[-1].location = (0, 0.125, 0.07)
    for sx in (-1, 1):
        box('cheek', (0, 0, 0), (0.02, 0.09, 0.11), M['plate'], bevel=0.008).parent = P['head']; P['head'].children[-1].location = (sx * 0.1, 0.03, 0.04)
    braid = limb('braid', P['head'], 0.3, 0.03, 0.02, M['hair']); braid.location = (0, -0.11, 0.0); braid.rotation_euler = Euler((-0.2, 0, 0))
    # armas
    sword(P['wrR'], M, 0.82)
    heater(P['elL'], M, (-0.09, 0.0, -0.17), (1.35, 0, 1.57), size=1.05)
    return 'warrior'

# ---------------- Esqueletos ----------------
def build_skeleton(P, variant):
    M = {
        'bone': bl.simple_mat('bone', (0.5, 0.44, 0.33), rough=0.55, bump=0.6, bscale=30, noise_col=0.35),
        'void': bl.simple_mat('void', (0.005, 0.004, 0.003), rough=1),
        'steel': bl.metal_mat('steel', (0.5, 0.5, 0.52), rough=0.35, rust=0.3),
        'rust': bl.metal_mat('rust', (0.35, 0.3, 0.27), rough=0.55, rust=0.8),
        'dark': bl.metal_mat('dark', (0.1, 0.08, 0.07), rough=0.6, rust=0.5),
        'leather': bl.simple_mat('leather', (0.06, 0.04, 0.025), rough=0.8, bump=0.4),
        'wood': bl.simple_mat('wood', (0.1, 0.065, 0.035), rough=0.8, bump=0.6, bscale=20, noise_col=0.5),
        'rag': bl.simple_mat('rag', (0.07, 0.06, 0.045), rough=0.95, bump=0.5, noise_col=0.5),
        'paint': bl.simple_mat('paint', (0.08, 0.07, 0.05), rough=0.8),
    }
    B = M['bone']
    # columna
    for k in range(7):
        ball('vert', P['chest'], (0, -0.06, -0.08 + k * 0.075), (0.028, 0.028, 0.022), B)
    for k in range(3): ball('lumb', P['pelvis'], (0, -0.05, 0.02 + k * 0.04), (0.03, 0.03, 0.02), B)
    # costillas
    for k in range(5):
        r = prim('torus', 'rib', (0, 0, 0), (0.15 - abs(k - 1.5) * 0.014, 0.1 - abs(k - 1.5) * 0.008, 0.35), B, minor=0.09, seg=24)
        attach(r, P['chest'], (0, 0, 0.37 - k * 0.075), (0.3, 0, 0))
    box('stern', (0, 0, 0), (0.035, 0.02, 0.2), B, bevel=0.008).parent = P['chest']; P['chest'].children[-1].location = (0, 0.1, 0.28)
    for sx in (-1, 1):
        c = prim('cyl', 'clav', (0, 0, 0), (0.014, 0.014, 0.2), B, seg=8); attach(c, P['chest'], (sx * 0.1, 0.03, 0.4), (0, 1.57, 0.2 * sx))
    # pelvis
    pv = prim('torus', 'pelv', (0, 0, 0), (0.13, 0.09, 0.9), B, minor=0.2, seg=16); attach(pv, P['pelvis'], (0, 0, 0), (0.3, 0, 0))
    # miembros
    for s, sx in (('L', -1), ('R', 1)):
        ball('shj' + s, P['sh' + s], (0, 0, 0), (0.04, 0.04, 0.04), B)
        limb('hum' + s, P['sh' + s], 0.29, 0.02, 0.017, B, sub=0)
        ball('elj' + s, P['el' + s], (0, 0, 0), (0.032, 0.032, 0.032), B)
        for dx in (-0.012, 0.012): limb('ulna' + s, P['el' + s], 0.25, 0.013, 0.011, B, sub=0).location = (dx, 0, -0.125)
        ball('hnd' + s, P['wr' + s], (0, 0.01, -0.03), (0.03, 0.018, 0.04), B)
        for f in range(3): limb('fing', P['wr' + s], 0.07, 0.007, 0.005, B, sub=0).location = (-0.015 + f * 0.015, 0.015, -0.08)
        ball('hpj' + s, P['hip' + s], (0, 0, 0), (0.042, 0.042, 0.042), B)
        limb('fem' + s, P['hip' + s], 0.44, 0.024, 0.02, B, sub=0)
        ball('knj' + s, P['kn' + s], (0, 0.01, 0), (0.038, 0.038, 0.038), B)
        for dx in (-0.012, 0.014): limb('tib' + s, P['kn' + s], 0.43, 0.016, 0.012, B, sub=0).location = (dx, 0, -0.215)
        box('ft' + s, (0, 0, 0), (0.07, 0.19, 0.035), B, bevel=0.012).parent = P['an' + s]; P['an' + s].children[-1].location = (0, 0.05, -0.01)
    # cráneo
    limb('nck', P['neck'], 0.1, 0.02, 0.02, B, sub=0).location = (0, -0.02, 0.03)
    ball('skull', P['head'], (0, -0.01, 0.13), (0.095, 0.11, 0.1), B)
    ball('face', P['head'], (0, 0.05, 0.09), (0.075, 0.07, 0.075), B)
    for sx in (-1, 1): ball('eye', P['head'], (sx * 0.035, 0.105, 0.11), (0.027, 0.02, 0.025), M['void'])
    ball('nose', P['head'], (0, 0.115, 0.075), (0.012, 0.01, 0.016), M['void'])
    box('jaw', (0, 0, 0), (0.1, 0.08, 0.035), B, bevel=0.012).parent = P['head']; P['head'].children[-1].location = (0, 0.06, 0.02)
    box('teeth', (0, 0, 0), (0.07, 0.01, 0.02), bl.simple_mat('t', (0.6, 0.55, 0.42), rough=0.4), bevel=0.003).parent = P['head']; P['head'].children[-1].location = (0, 0.1, 0.045)
    # harapos
    rg = box('rag', (0, 0, 0), (0.28, 0.02, 0.3), M['rag'], bevel=0.005); attach(rg, P['pelvis'], (0, 0.1, -0.12), (0.1, 0, 0))
    rg2 = box('rag2', (0, 0, 0), (0.26, 0.02, 0.26), M['rag'], bevel=0.005); attach(rg2, P['pelvis'], (0, -0.09, -0.1), (-0.1, 0, 0))
    for t in (rg, rg2):
        sd = t.modifiers.new('sub', 'SUBSURF'); sd.levels = sd.render_levels = 2; sd.subdivision_type = 'SIMPLE'
        tx = bpy.data.textures.new('fold', 'STUCCI'); tx.noise_scale = 0.08
        dm = t.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = 0.04
    if variant == 'a':
        sword(P['wrR'], M, 0.72, rust=True)
        round_shield(P['elL'], M, (-0.08, 0.0, -0.15), (1.35, 0, 1.57))
    else:
        axe(P['wrR'], M)
        ball('helm', P['head'], (0, -0.01, 0.16), (0.11, 0.12, 0.095), M['dark'])
        hb = prim('cyl', 'hbrim', (0, 0, 0), (0.125, 0.135, 0.015), M['dark'], seg=20); attach(hb, P['head'], (0, 0, 0.13))
        ball('paul', P['shL'], (-0.03, 0, 0.03), (0.11, 0.11, 0.07), M['rust'])
        bl_ = box('beltb', (0, 0, 0), (0.3, 0.22, 0.05), M['leather'], bevel=0.02); attach(bl_, P['pelvis'], (0, 0, 0.06))
    return 'skeleton_' + variant

# ---------------- Animación ----------------
def setpose(P, anim, t, kind):
    R = lambda n, x=0, y=0, z=0: setattr(P[n], 'rotation_euler', Euler((x, y, z)))
    for n in P:
        if n != 'root': P[n].rotation_euler = Euler((0, 0, 0))
    P['pelvis'].location = (0, 0, 0.95); P['root'].location = (0, 0, 0)
    rz = P['root'].rotation_euler.z; P['root'].rotation_euler = Euler((0, 0, rz))
    shield = kind != 'skeleton_b'
    base = dict(shL=(0.35, 0.25, 0), elL=(1.25, 0, 0), shR=(0.15, 0, 0), elR=(0.55, 0, 0)) if shield else dict(shL=(0.1, 0.12, 0), elL=(0.4, 0, 0), shR=(0.15, 0, 0), elR=(0.6, 0, 0))
    for k, v in base.items(): R(k, *v)
    R('shR', 0.15, -0.12, 0)
    sk = kind.startswith('skeleton')
    if sk: R('head', 0.12, 0, 0.1); R('chest', 0.08, 0, 0)
    ph = t * 2 * math.pi
    if anim == 'idle':
        b = math.sin(ph) * 0.02
        P['pelvis'].location = (0, 0, 0.95 - abs(b)); R('chest', 0.04 + b, 0, 0)
        R('hipL', 0.05, -0.04, 0); R('hipR', -0.05, 0.04, 0); R('knL', -0.08); R('knR', -0.08)
    elif anim == 'walk':
        s = math.sin(ph); c = math.cos(ph)
        R('hipL', 0.5 * s); R('hipR', -0.5 * s)
        R('knL', -(0.08 + 0.85 * max(0, c))); R('knR', -(0.08 + 0.85 * max(0, -c)))
        R('anL', 0.25 * max(0, -s)); R('anR', 0.25 * max(0, s))
        P['pelvis'].location = (0, 0, 0.95 - 0.035 * abs(math.cos(ph)) + 0.01)
        R('chest', 0.08, 0, -0.08 * s)
        R('shR', 0.15 - 0.4 * s, -0.12, 0)
        if not shield: R('shL', 0.1 + 0.4 * s, 0.12, 0)
    elif anim == 'attack':
        if t < 0.38: k = t / 0.38; e = math.sin(k * math.pi / 2)
        else: k = 0
        if t < 0.38:
            sr, er, wr, tw = 0.15 + (-2.6 - 0.15) * e, 0.55 + 0.7 * e, 0.0, 0.45 * e
            lean = -0.05 * e
        elif t < 0.62:
            k = (t - 0.38) / 0.24; e = 1 - (1 - k) ** 3
            sr, er, wr, tw = -2.6 + 3.6 * e, 1.25 - 1.15 * e, -1.0 * e, 0.45 - 0.95 * e
            lean = 0.25 * e
        else:
            k = (t - 0.62) / 0.38; e = k * k * (3 - 2 * k)
            sr, er, wr, tw = 1.0 - 0.85 * e, 0.1 + 0.45 * e, -1.0 * (1 - e), -0.5 * (1 - e)
            lean = 0.25 * (1 - e)
        R('shR', sr, -0.15, 0); R('elR', er); R('wrR', wr)
        R('chest', lean + 0.05, 0, tw); R('pelvis', 0, 0, tw * 0.4)
        st = min(1, t / 0.5)
        R('hipL', 0.35 * st); R('knL', -0.3 * st); R('hipR', -0.3 * st); R('knR', -0.2 * st)
        if not shield: R('shL', 0.3 - tw * 0.5, 0.2, 0)
    elif anim == 'hit':
        h = math.sin(min(1, t) * math.pi) if t < 1 else 0.3
        h = [0.7, 1.0, 0.45][min(2, int(t * 3))]
        R('chest', -0.35 * h, 0, 0.15 * h); R('head', -0.3 * h + (0.12 if sk else 0), 0, 0.2 * h)
        R('shR', 0.15 - 0.5 * h, -0.4 * h, 0); R('elR', 0.55 + 0.4 * h)
        R('hipL', -0.15 * h); R('hipR', 0.2 * h); R('knL', -0.2 * h); R('knR', -0.25 * h)
        P['pelvis'].location = (0, -0.06 * h, 0.95 - 0.04 * h)
    elif anim == 'death':
        k = t
        if sk:
            # se desmorona: cae de rodillas y luego hacia atrás, miembros sueltos
            a = min(1, k / 0.45); b = max(0, (k - 0.35) / 0.65); b = b * b * (3 - 2 * b)
            R('knL', -1.6 * a); R('knR', -1.5 * a); R('hipL', 1.4 * a - 1.2 * b); R('hipR', 1.2 * a - 1.0 * b)
            P['pelvis'].location = (0, -0.25 * a - 0.2 * b, 0.95 - 0.55 * a - 0.28 * b)
            R('chest', 0.5 * a - 1.9 * b, 0.3 * b, 0.4 * b); R('head', 0.6 * a - 0.2 * b, 0.6 * b, 0.9 * b)
            R('shR', 0.15 + 1.2 * b, -0.9 * b, 0); R('shL', 0.35 - 0.8 * b, 0.9 * b, 0); R('elL', 1.25 - 1.0 * b); R('elR', 0.55 - 0.4 * b)
        else:
            a = min(1, k / 0.35); b = max(0, (k - 0.25) / 0.75); b = b * b * (3 - 2 * b)
            R('knL', -1.2 * a + 0.9 * b); R('knR', -0.8 * a + 0.6 * b); R('hipL', 0.6 * a - 0.5 * b); R('hipR', 0.3 * a - 0.2 * b)
            R('chest', 0.3 * a - 0.35 * b, 0, 0.2 * b); R('head', 0.2 * a - 0.5 * b, 0, 0.3 * b)
            P['pelvis'].location = (0, 0, 0.95 - 0.35 * a + 0.35 * b * 0.0)
            P['root'].rotation_euler = Euler((1.52 * b, 0, rz))
            P['root'].location = (0, 0, 0.12 * b)
            R('shR', 0.15 - 1.6 * b, -0.8 * b, 0); R('shL', 0.35 - 1.4 * b, 0.7 * b, 0); R('elL', 1.25 - 1.0 * b)

def build(kind):
    reset(24)
    bl.lights(key=3.4, fill=0.9, rim=2.2)
    P = rig()
    if kind == 'warrior': build_warrior(P)
    else: build_skeleton(P, kind[-1])
    frame(FW, FH, (0, 0, 0), AX, AY)
    sc = bpy.context.scene
    os.makedirs(TMP, exist_ok=True)
    total = sum(n for _, n in ANIMS)
    from PIL import Image
    sheet = Image.new('RGBA', (FW * total, FH * 8), (0, 0, 0, 0))
    for d in range(8):
        P['root'].rotation_euler = Euler((0, 0, d * math.pi / 4))
        col = 0
        for anim, n in ANIMS:
            for f in range(n):
                t = f / n if anim in ('walk', 'idle') else (f / (n - 1) if n > 1 else 0)
                setpose(P, anim, t, kind)
                bpy.context.view_layer.update()
                path = f'{TMP}/{kind}_{d}_{col}.png'
                sc.render.filepath = path; bpy.ops.render.render(write_still=True)
                sheet.alpha_composite(Image.open(path), (col * FW, d * FH))
                col += 1
    os.makedirs(os.path.join(bl.OUT, 'chars'), exist_ok=True)
    sheet.save(os.path.join(bl.OUT, 'chars', kind + '.png'), optimize=True)
    return {'img': f'chars/{kind}.png', 'fw': FW, 'fh': FH, 'ax': AX, 'ay': AY, 'anims': {a: n for a, n in ANIMS},
            'order': [a for a, _ in ANIMS]}

if __name__ == '__main__':
    kinds = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['warrior', 'skeleton_a', 'skeleton_b']
    mp = os.path.join(bl.OUT, 'chars.json')
    man = json.load(open(mp)) if os.path.exists(mp) else {}
    for k in kinds:
        man[k] = build(k); json.dump(man, open(mp, 'w'), indent=1); print('done', k)
