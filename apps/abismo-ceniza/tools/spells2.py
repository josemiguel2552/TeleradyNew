# Iconos de hechizo ilustrados: pequeñas escenas prerenderizadas (magia sobre piedra oscura), no símbolos.
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
_argv = sys.argv; sys.argv = [sys.argv[0], '--', '__none__']
import fx                     # solo para reutilizar vol_mat
sys.argv = _argv
import bl, surf
from bl import box, prim
import bpy
from mathutils import Euler, Vector
from PIL import Image, ImageFilter, ImageDraw, ImageChops

ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
S = 160

def scene(key_e=0.6):
    bl.reset(64); sc = bpy.context.scene
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    sc.cycles.volume_step_rate = 1.5; sc.cycles.volume_max_steps = 256
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.004, 0.0035, 0.003, 1)
    sc.render.resolution_x = sc.render.resolution_y = S
    cam = sc.camera; cam.data.type = 'PERSP'; cam.data.lens = 50
    cam.location = (0, -2.05, 1.05); cam.rotation_euler = Euler((math.radians(74), 0, 0)); cam.data.lens = 42
    # suelo de losas con el mismo mapa del juego
    t = surf.flagstones('floor', Sm=16.0, seed=31) if not os.path.exists(os.path.join(surf.TEXDIR, 'floor_c.png')) else None
    m = bpy.data.materials.new('fl'); m.use_nodes = True; N = m.node_tree.nodes; bs = N['Principled BSDF']
    ic = N.new('ShaderNodeTexImage'); ic.image = bpy.data.images.load(os.path.join(surf.TEXDIR, 'floor_c.png'))
    ih = N.new('ShaderNodeTexImage'); ih.image = bpy.data.images.load(os.path.join(surf.TEXDIR, 'floor_h.png')); ih.image.colorspace_settings.name = 'Non-Color'
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.25, 0.25, 1); tc = N.new('ShaderNodeTexCoord')
    L = m.node_tree.links; L.new(tc.outputs['UV'], mp.inputs[0]); L.new(mp.outputs[0], ic.inputs[0]); L.new(mp.outputs[0], ih.inputs[0])
    L.new(ic.outputs['Color'], bs.inputs['Base Color'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = 0.04; L.new(ih.outputs['Color'], bp.inputs['Height']); L.new(bp.outputs['Normal'], bs.inputs['Normal'])
    bs.inputs['Roughness'].default_value = 0.8
    bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0.6, 0)); pl = bpy.context.object; pl.data.materials.append(m)
    l = bpy.data.lights.new('amb', 'SUN'); l.energy = key_e; l.color = (0.55, 0.6, 0.8)
    o = bpy.data.objects.new('amb', l); sc.collection.objects.link(o); o.rotation_euler = Euler((math.radians(50), 0, math.radians(30)))

def plight(loc, col, e, r=0.1):
    l = bpy.data.lights.new('p', 'POINT'); l.energy = e; l.color = col; l.shadow_soft_size = r
    o = bpy.data.objects.new('p', l); bpy.context.scene.collection.objects.link(o); o.location = loc; return o

def emat(col, k):
    return bl.simple_mat('e', tuple(c * 0.3 for c in col), emit=col, estr=k)

def finish(key):
    p = os.path.join(bl.OUT, 'ui', f'spell_{key}.png')
    bpy.context.scene.render.filepath = p; bpy.ops.render.render(write_still=True)
    im = Image.open(p).convert('RGB').resize((96, 96), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.0, 60, 2))
    # viñeta para que se funda con el engaste del medallón
    vg = Image.new('L', (96, 96), 0); ImageDraw.Draw(vg).ellipse((4, 4, 92, 92), fill=255); vg = vg.filter(ImageFilter.GaussianBlur(9))
    im = ImageChops.multiply(im, Image.merge('RGB', (vg, vg, vg)))
    im.save(p)

def brasa():
    scene(0.25)
    core = fx.vol_mat('core', (1.0, 0.55, 0.15), 14, 40, scale=4, phase=1.3)
    tail = fx.vol_mat('tail', (1.0, 0.25, 0.04), 8, 22, scale=3, phase=6)
    fx.sphere('c', (0, 0, 0.6), 0.36, core); fx.sphere('t', (0.3, 0.2, 0.68), 0.5, tail, (1.4, 0.8, 0.7))
    plight((0, 0, 0.75), (1, 0.45, 0.12), 260)
    for i in range(10):
        r = random.Random(i); prim('sphere', 's', (r.uniform(-0.7, 0.7), r.uniform(-0.3, 0.5), r.uniform(0.2, 1.3)), (0.018,) * 3, emat((1, 0.5, 0.1), 30))
    finish('brasa')

def cadena():
    scene(0.2)
    m = emat((0.55, 0.8, 1.0), 45); r = random.Random(3)
    def bolt(p, d, n, w):
        pts = [p]
        for i in range(n):
            p = p + d * 0.18 + Vector((r.uniform(-0.1, 0.1), r.uniform(-0.05, 0.05), r.uniform(-0.06, 0.06))); pts.append(p)
        cu = bpy.data.curves.new('bolt', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = w; cu.bevel_resolution = 2
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for q, P in zip(sp.points, pts): q.co = (P.x, P.y, P.z, 1)
        o = bpy.data.objects.new('bolt', cu); bpy.context.scene.collection.objects.link(o); cu.materials.append(m)
        return pts
    main = bolt(Vector((-0.35, 0.3, 1.35)), Vector((0.3, -0.1, -1)).normalized(), 8, 0.02)
    for k in (3, 5, 7): bolt(main[k], Vector((r.uniform(-1, 1), 0, -0.6)).normalized(), 4, 0.008)
    glow = fx.vol_mat('g', (0.4, 0.65, 1.0), 2.5, 3, scale=2, phase=2)
    fx.sphere('g', (-0.05, 0.1, 0.75), 0.9, glow, (0.7, 0.6, 1.1))
    plight((0, 0, 0.3), (0.5, 0.75, 1), 120)
    finish('cadena')

def escarcha():
    scene(0.25)
    ice = bl.simple_mat('ice', (0.5, 0.75, 0.95), rough=0.08, emit=(0.25, 0.55, 1), estr=0.8, coat=1)
    ice.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value = 0.6
    r = random.Random(5)
    for k in range(14):
        a = r.uniform(0, math.tau); el = r.uniform(0.3, 1.2); L = r.uniform(0.35, 0.8)
        d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el) * 0.6, math.sin(el)))
        o = prim('cone', 'sp', (d * L * 0.5) + Vector((0, 0.1, 0.05)), (0.06, 0.06, L / 2), ice, r1=1, r2=0, seg=6)
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    mist = fx.vol_mat('m', (0.5, 0.75, 1.0), 0.8, 2.5, scale=3, phase=1, smoke=(0.6, 0.7, 0.8))
    fx.sphere('m', (0, 0.1, 0.2), 1.0, mist, (1.2, 1.0, 0.35))
    plight((0, -0.2, 0.6), (0.6, 0.8, 1), 90)
    finish('escarcha')

def sanar():
    scene(0.25)
    gold = bl.metal_mat('gold', (0.75, 0.55, 0.2), rough=0.25)
    import bmesh
    prof = [(0, 0), (0.22, 0), (0.22, 0.04), (0.06, 0.1), (0.04, 0.35), (0.09, 0.42), (0.2, 0.55), (0.24, 0.75), (0.22, 0.78), (0.0, 0.62)]
    me = bpy.data.meshes.new('ch'); bm = bmesh.new(); vs = [bm.verts.new((x, 0, z)) for x, z in prof]
    for i in range(len(vs) - 1): bm.edges.new((vs[i], vs[i + 1]))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=32)
    bmesh.ops.scale(bm, vec=(1.15, 1.15, 1.0), verts=bm.verts); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('ch', me); bpy.context.scene.collection.objects.link(o); me.materials.append(gold)
    for p in me.polygons: p.use_smooth = True
    beam = fx.vol_mat('b', (1.0, 0.82, 0.4), 3.5, 5, scale=2.5, phase=3)
    fx.sphere('b', (0, 0, 0.9), 0.32, beam, (0.8, 0.8, 0.9))
    plight((0, -0.35, 0.85), (1, 0.85, 0.5), 260)
    finish('sanar')

def paso():
    scene(0.2)
    v = fx.vol_mat('v', (0.6, 0.3, 1.0), 6, 14, scale=3.5, phase=2)
    o = prim('torus', 'vx', (0, 0.1, 0.6), (0.45, 0.45, 0.45), v, minor=0.45, rot=(math.pi / 2, 0, 0), seg=32)
    core = fx.vol_mat('c', (0.85, 0.7, 1.0), 9, 8, scale=5, phase=4)
    fx.sphere('c', (0, 0.1, 0.6), 0.2, core)
    plight((0, -0.2, 0.8), (0.65, 0.4, 1), 140)
    finish('paso')

def sismico():
    scene(0.35)
    lava = emat((1, 0.38, 0.05), 6); r = random.Random(7)
    for k in range(7):
        a = k / 7 * math.tau + r.uniform(-.25, .25); x, y = 0, 0
        for j in range(4):
            l = 0.2; a2 = a + r.uniform(-.4, .4); nx, ny = x + math.cos(a2) * l, y + math.sin(a2) * l
            box('cr', ((x + nx) / 2, (y + ny) / 2 + 0.2, 0.0), (l + 0.02, 0.035, 0.02), lava, rot=(0, 0, a2), bevel=0)
            x, y = nx, ny
    st = bl.stone_mat('st', base=(0.2, 0.18, 0.15), rough=0.9, bump=1.0, scale=9)
    for k in range(9):
        o = box('rk', (r.uniform(-0.5, 0.5), r.uniform(0, 0.4), r.uniform(0.15, 0.8)), (0.12, 0.1, 0.09), st, rot=(r.random() * 3, r.random() * 3, 0), bevel=0.03)
        bl.WEATHER = {'st': 0.04}
    dust = fx.vol_mat('d', (0.5, 0.25, 0.08), 0.6, 3, scale=3, phase=5, smoke=(0.35, 0.3, 0.25))
    fx.sphere('d', (0, 0.25, 0.3), 0.9, dust, (1.2, 1.0, 0.45))
    plight((0, 0.2, 0.2), (1, 0.5, 0.15), 70)
    bl.weather_all(); bl.WEATHER = {}
    finish('sismico')

def lluvia():
    scene(0.6)
    wood = bl.simple_mat('w', (0.25, 0.15, 0.07), rough=0.6, bump=0.3, bscale=80); st = bl.metal_mat('s', (0.6, 0.6, 0.62), rough=0.3)
    fl = bl.simple_mat('f', (0.55, 0.5, 0.42), rough=0.8)
    trail = fx.vol_mat('t', (0.9, 0.95, 0.75), 0.9, 2, scale=4, phase=1, smoke=(0.7, 0.7, 0.6))
    for i, off in enumerate((-0.35, 0, 0.35)):
        g = bpy.data.objects.new('g', None); bpy.context.scene.collection.objects.link(g)
        prim('cyl', 'sh', (0, 0, 0), (0.014, 0.014, 0.55), wood, seg=8).parent = g
        prim('cone', 'hd', (0, 0, 0.6), (0.04, 0.012, 0.09), st, seg=4).parent = g
        for k in range(3):
            o = box('fl', (0, 0, -0.45), (0.11, 0.004, 0.16), fl, bevel=0); o.rotation_euler = (0, 0, k * math.pi / 3); o.parent = g
        g.scale = (1.4, 1.4, 1.4); g.rotation_euler = (0, math.radians(-55), math.radians(8)); g.location = (off * 1.0, off * 0.3, 0.6 + off * 0.4)
        fx.sphere('tr', (off * 1.0 - 0.5, off * 0.3, 0.3 + off * 0.4), 0.14, trail, (3, 0.4, 0.4)).rotation_euler = (0, math.radians(-55), 0)
    plight((0.4, -0.6, 1.5), (1, 0.85, 0.6), 80)
    finish('lluvia')

def veneno():
    scene(0.2)
    bone = bl.simple_mat('b', (0.42, 0.4, 0.3), rough=0.6, bump=0.5, bscale=60, noise_col=0.3)
    sk = prim('sphere', 'sk', (0, 0.15, 0.22), (0.24, 0.27, 0.21), bone, seg=32, rings=20)
    jaw = box('j', (0, 0.0, 0.08), (0.18, 0.12, 0.06), bone, bevel=0.03)
    voidm = bl.simple_mat('v', (0, 0, 0), rough=1)
    for x in (-0.07, 0.07): prim('sphere', 'e', (x, -0.04, 0.24), (0.045, 0.03, 0.04), voidm)
    for x in (-0.07, 0.07): prim('sphere', 'g', (x, -0.06, 0.24), (0.015,) * 3, emat((0.5, 1, 0.2), 30))
    gas = fx.vol_mat('gas', (0.35, 0.85, 0.12), 3, 9, scale=3, phase=1, smoke=(0.2, 0.35, 0.1))
    fx.sphere('gas', (0, 0.3, 0.5), 0.7, gas, (1.2, 0.8, 0.8))
    plight((0, -0.1, 0.6), (0.45, 1, 0.2), 110)
    finish('veneno')

for k, f in (('brasa', brasa), ('cadena', cadena), ('escarcha', escarcha), ('sanar', sanar), ('paso', paso), ('sismico', sismico), ('lluvia', lluvia), ('veneno', veneno)):
    if not ONLY or k in ONLY: f()
print('SPELLS OK')
