# Iconos de objetos fotografiados de las mismas piezas que llevan los personajes (yelmo, coraza, espada, escudo, hacha),
# para que inventario y sprites compartan modelo, materiales y dirección artística.
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chars2 as C, bl, bpy
from mathutils import Euler, Vector, Matrix
from PIL import Image, ImageFilter

ITEMS = [
    ('warrior', 'helm', ['helm', 'hrim', 'crest', 'nasal', 'cheek'], 'front', (math.pi + 0.45, 0.25)),
    ('warrior', 'armor', ['breast', 'paul', 'tabard', 'emblem', 'belt', 'buckle', 'skirt', 'couter'], 'front', (math.pi + 0.35, 0.12)),
    ('warrior', 'blade2', ['grip', 'guard', 'blade', 'fuller', 'tip', 'pom'], 'diag', None),
    ('warrior', 'shield', ['srim', 'sface', 'stripe', 'stripe2', 'boss'], 'front', (math.pi / 2 + 0.3, 0.1)),
]

def lights():
    sc = bpy.context.scene
    for n, rot, e, col in (('key', (50, 0, -35), 4.0, (1, 0.9, 0.78)), ('fill', (70, 0, 60), 1.0, (0.55, 0.6, 0.8)), ('rim', (-40, 0, 160), 3.0, (1, 0.85, 0.65))):
        l = bpy.data.lights.new(n, 'SUN'); l.energy = e; l.color = col; l.angle = math.radians(6)
        o = bpy.data.objects.new(n, l); sc.collection.objects.link(o); o.rotation_euler = Euler([math.radians(a) for a in rot])

def shoot(kind, key, names, mode, rot):
    arm = C.setup(kind)
    keep = []
    for o in list(bpy.context.scene.objects):
        if o.type == 'LIGHT': bpy.data.objects.remove(o); continue
        if o.type != 'MESH': continue
        if any(o.name.split('.')[0] == n for n in names) and not (key == 'helm' and o.location.z < 0 and False):
            for m in list(o.modifiers):
                if m.type == 'ARMATURE': o.modifiers.remove(m)
            o.parent = None; keep.append(o)
        else: bpy.data.objects.remove(o)
    bpy.data.objects.remove(arm)
    lights()
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in keep for c in o.bound_box]
    cen = sum(pts, Vector()) / len(pts)
    piv = bpy.data.objects.new('piv', None); bpy.context.scene.collection.objects.link(piv); piv.location = cen
    for o in keep:
        mw = o.matrix_world.copy(); o.parent = piv; o.matrix_world = mw
    if mode == 'diag':
        import numpy as np
        P = np.array([tuple(p - cen) for p in pts]); u, s_, vt = np.linalg.svd(P - P.mean(0)); d = Vector(vt[0])
        if d.z < 0: d = -d
        tgt = Vector((1, 0, 1)).normalized()
        q = d.rotation_difference(tgt); piv.rotation_euler = q.to_euler()
        piv.rotation_euler.rotate(Euler((0, 0, 0.0)))
    else:
        piv.rotation_euler = Euler((rot[1], 0, rot[0]))
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in keep for c in o.bound_box]
    xs = [p.x for p in pts]; zs = [p.z for p in pts]
    ext = max(max(xs) - min(xs), max(zs) - min(zs))
    sc = bpy.context.scene; sc.render.resolution_x = sc.render.resolution_y = 160
    cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = ext * 1.08
    cam.rotation_euler = Euler((math.radians(90), 0, 0)); cam.location = Vector(((max(xs) + min(xs)) / 2, cen.y - 10, (max(zs) + min(zs)) / 2))
    sc.cycles.samples = 96
    p = os.path.join(bl.OUT, 'ui', f'icon_{key}.png'); sc.render.filepath = p; bpy.ops.render.render(write_still=True)
    im = Image.open(p).convert('RGBA').resize((64, 64), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.0, 70, 2)); im.save(p)
    print('icon', key)

ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for it in ITEMS:
    if not ONLY or it[1] in ONLY: shoot(*it)
